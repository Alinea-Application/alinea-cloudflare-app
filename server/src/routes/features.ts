import { Hono } from "hono";
import { getAuth } from "../auth";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "../db/schema";
import { eq, desc, and, or, like } from "drizzle-orm";
import { safeParse } from "valibot";
import {
  createFeatureSchema,
  updateTriageSchema,
  searchFeaturesSchema,
  generateStorySchema,
  suggestPrioritySchema,
} from "../schemas/features";

export const featuresRouter = new Hono<{ Bindings: { DB: D1Database; AI?: any } }>();

// Tier limits for Sofia daily AI story generation
const TIER_DAILY_AI_LIMITS: Record<string, number> = {
  free: 5,
  pro: 50,
  enterprise: 250,
};

// Tier voting multipliers
const TIER_VOTE_WEIGHTS: Record<string, number> = {
  free: 1,
  pro: 2,
  enterprise: 5,
};

// Auth Middleware: Protect all /api/features routes
featuresRouter.use("*", async (c, next) => {
  const auth = getAuth(c.env);
  const session = await auth.api.getSession({ headers: c.req.raw.headers });

  if (!session) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  c.set("user", session.user);
  await next();
});

// Cosine similarity helper for Cloudflare Workers AI embeddings
function cosineSimilarity(a: number[], b: number[]): number {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

// GET /api/features/search : Hybrid Lexical + Cloudflare Workers AI Semantic Search
// Parameters: projectId, q
featuresRouter.get("/search", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const projectId = c.req.query("projectId");
  const q = c.req.query("q") ?? "";

  const parseResult = safeParse(searchFeaturesSchema, { projectId, q });
  if (!parseResult.success) {
    return c.json({ error: "projectId is required" }, 400);
  }

  const queryTrimmed = q.trim();
  if (queryTrimmed.length < 2) {
    return c.json([]);
  }

  // Parse GitHub-style qualifiers: tags:tag1,tag2 / tag:tag1, status:planned / is:planned, category:ui
  const tagQualifiers: string[] = [];
  let statusQualifier: string = "";
  let categoryQualifier: string = "";
  let votesOperator: string | null = null;
  let votesValue: number | null = null;

  const cleanQuery = queryTrimmed
    .replace(/(?:tags?):([\w,-]+)/gi, (_, val) => {
      tagQualifiers.push(...val.split(",").map((t: string) => t.trim().toLowerCase()).filter(Boolean));
      return "";
    })
    .replace(/(?:status|is):([\w\s-]+)/gi, (_, val) => {
      statusQualifier = val.trim().toLowerCase();
      return "";
    })
    .replace(/category:([\w/-]+)/gi, (_, val) => {
      categoryQualifier = val.trim().toLowerCase();
      return "";
    })
    .replace(/votes:([><]=?|=?)(\d+)/gi, (_, op, val) => {
      votesOperator = op || "=";
      votesValue = parseInt(val, 10);
      return "";
    })
    .trim();

  // 1. Fetch active feature requests scoped by projectId
  let candidateFeatures = await db
    .select({
      id: schema.tasks.id,
      title: schema.tasks.title,
      description: schema.tasks.description,
      votes: schema.tasks.votes,
      status: schema.tasks.status,
      category: schema.tasks.category,
      priority: schema.tasks.priority,
      tags: schema.tasks.tags,
    })
    .from(schema.tasks)
    .where(
      and(
        eq(schema.tasks.projectId, projectId as string),
        eq(schema.tasks.taskType, "feature")
      )
    )
    .orderBy(desc(schema.tasks.votes))
    .limit(100);

  // Apply parsed qualifiers
  if (statusQualifier) {
    const sq = statusQualifier.replace(/[-_]/g, " ");
    candidateFeatures = candidateFeatures.filter(
      (f) => f.status && f.status.toLowerCase().includes(sq)
    );
  }
  if (categoryQualifier) {
    candidateFeatures = candidateFeatures.filter(
      (f) => f.category && f.category.toLowerCase().includes(categoryQualifier)
    );
  }
  if (tagQualifiers.length > 0) {
    candidateFeatures = candidateFeatures.filter((f) => {
      if (!f.tags) return false;
      const fTags = f.tags.toLowerCase().split(",").map((t) => t.trim());
      return tagQualifiers.some((tq) => fTags.some((ft) => ft.includes(tq)));
    });
  }
  if (votesValue !== null) {
    candidateFeatures = candidateFeatures.filter((f) => {
      const v = f.votes || 0;
      if (votesOperator === '>') return v > votesValue!;
      if (votesOperator === '>=') return v >= votesValue!;
      if (votesOperator === '<') return v < votesValue!;
      if (votesOperator === '<=') return v <= votesValue!;
      return v === votesValue;
    });
  }

  if (candidateFeatures.length === 0) {
    return c.json([]);
  }

  // If user only provided qualifiers and no residual text query, return filtered results
  if (cleanQuery.length < 2) {
    return c.json(candidateFeatures.slice(0, 20));
  }

  // 2. Tokenize search words for lexical keyword matching
  const stopWords = new Set(["the", "and", "for", "with", "that", "this", "from", "you", "are"]);
  const tokens = cleanQuery
    .toLowerCase()
    .split(/[\s,._-]+/)
    .filter((t) => t.length >= 2 && !stopWords.has(t));

  // 3. Attempt Cloudflare Workers AI Cross-Encoder Reranker (@cf/baai/bge-reranker-base)
  let aiScores: Map<string, number> | null = null;
  const aiEnv = (c.env as any).AI;
  if (aiEnv && typeof aiEnv.run === "function") {
    try {
      const contexts = candidateFeatures.map((f) => ({
        text: `${f.title}. ${f.description || ""}`.trim(),
      }));

      const rerankRes = await aiEnv.run("@cf/baai/bge-reranker-base", {
        query: cleanQuery,
        contexts,
      });

      // Handle standard Cloudflare Workers AI response shapes:
      const items: Array<{ id: number; score: number }> =
        (rerankRes as any)?.response ||
        (rerankRes as any)?.result?.response ||
        (Array.isArray(rerankRes) ? rerankRes : []);

      if (Array.isArray(items) && items.length > 0) {
        aiScores = new Map();
        for (const item of items) {
          const feature = candidateFeatures[item.id];
          if (feature) {
            aiScores.set(feature.id, item.score);
          }
        }
      }
    } catch (rerankErr) {
      console.warn("[/api/features/search] bge-reranker-base failed, falling back to calibrated embeddings:", rerankErr);
      try {
        const texts = [
          cleanQuery,
          ...candidateFeatures.map((f) => `${f.title}. ${f.description || ""}`.trim())
        ];
        const embeddingRes = await aiEnv.run("@cf/baai/bge-small-en-v1.5", {
          text: texts,
        });
        const vectors: number[][] = (embeddingRes as any)?.data || (embeddingRes as any)?.result?.data;
        if (Array.isArray(vectors) && vectors.length === texts.length) {
          const queryVector = vectors[0];
          aiScores = new Map();
          candidateFeatures.forEach((f, idx) => {
            const rawSim = cosineSimilarity(queryVector, vectors[idx + 1]);
            const calibrated = Math.max(0, (rawSim - 0.58) / 0.42);
            aiScores!.set(f.id, calibrated);
          });
        }
      } catch (embErr) {
        console.warn("[/api/features/search] embedding fallback failed:", embErr);
      }
    }
  }

  // 4. Combine AI semantic scores and keyword matching
  const scored = candidateFeatures.map((f) => {
    const textLower = `${f.title} ${f.description || ""} ${f.category || ""}`.toLowerCase();
    
    let keywordScore = 0;
    if (textLower.includes(queryTrimmed.toLowerCase())) {
      keywordScore += 1.0;
    }
    for (const token of tokens) {
      if (textLower.includes(token)) {
        keywordScore += 0.35;
      }
    }

    const aiScore = aiScores ? (aiScores.get(f.id) ?? 0) : 0;
    const compositeScore = aiScores
      ? (aiScore * 0.7 + Math.min(keywordScore, 1) * 0.3)
      : keywordScore;

    return {
      ...f,
      score: compositeScore,
      aiScore,
      keywordScore,
    };
  });

  // 5. Strict Noise-Rejection Filter
  // Cross-encoder noise is < 0.04; valid semantic matches are >= 0.20.
  // Lexical exact tokens qualify if keywordScore >= 0.35.
  const filtered = scored.filter((item) => {
    if (aiScores) {
      return item.aiScore >= 0.20 || item.keywordScore >= 0.35;
    }
    return item.keywordScore > 0;
  });

  // Sort by composite score descending, taking top 10
  filtered.sort((a, b) => b.score - a.score);
  const topMatches = filtered.slice(0, 10).map(({ score, aiScore, keywordScore, ...rest }) => rest);

  return c.json(topMatches);
});

// GET /api/features : List feature requests (Feedback Board) scoped by projectId
featuresRouter.get("/", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const projectId = c.req.query("projectId");
  const status = c.req.query("status");
  const category = c.req.query("category");

  if (!projectId) {
    return c.json({ error: "projectId is required" }, 400);
  }

  const conditions = [
    eq(schema.tasks.taskType, "feature"),
    eq(schema.tasks.projectId, projectId),
  ];

  if (status) {
    conditions.push(eq(schema.tasks.status, status));
  }

  if (category && category !== "All") {
    conditions.push(eq(schema.tasks.category, category));
  }

  const allFeatures = await db
    .select({
      id: schema.tasks.id,
      projectId: schema.tasks.projectId,
      columnId: schema.tasks.columnId,
      sprintId: schema.tasks.sprintId,
      title: schema.tasks.title,
      description: schema.tasks.description,
      taskType: schema.tasks.taskType,
      status: schema.tasks.status,
      category: schema.tasks.category,
      priority: schema.tasks.priority,
      impact: schema.tasks.impact,
      effort: schema.tasks.effort,
      votes: schema.tasks.votes,
      acceptanceCriteria: schema.tasks.acceptanceCriteria,
      userStory: schema.tasks.userStory,
      tags: schema.tasks.tags,
      order: schema.tasks.order,
      requesterId: schema.tasks.requesterId,
      assigneeId: schema.tasks.assigneeId,
      productId: schema.tasks.productId,
      releaseId: schema.tasks.releaseId,
      milestoneId: schema.tasks.milestoneId,
      aiPriorityReason: schema.tasks.aiPriorityReason,
      requesterName: schema.user.name,
      requesterEmail: schema.user.email,
      createdAt: schema.tasks.createdAt,
      updatedAt: schema.tasks.updatedAt,
    })
    .from(schema.tasks)
    .leftJoin(schema.user, eq(schema.tasks.requesterId, schema.user.id))
    .where(and(...conditions))
    .orderBy(desc(schema.tasks.votes));

  return c.json(allFeatures);
});

// Helper to sanitize acceptance criteria before D1 persistence
function sanitizeGeneratedCriteria(rawText: string): string {
  if (!rawText) return "";
  const lines = rawText.split('\n');
  const validLines: string[] = [];
  for (const rawLine of lines) {
    let line = rawLine.trim();
    if (!line) continue;
    const checkboxMatch = line.match(/^[-*•]?\s*\[([ xX])\]\s*(.*)$/);
    if (checkboxMatch) {
      line = checkboxMatch[2] || '';
    }
    line = line.replace(/^(\d+\.|[-*•+])\s*/, '');
    line = line.replace(/^[-*•:\s]+/, '').trim();
    if (!line || line.length <= 1 || line === '*' || line === '-' || line === '•') {
      continue;
    }
    validLines.push(`- [ ] ${line}`);
  }
  return validLines.join('\n');
}

// POST /api/features : Create a new feature request
featuresRouter.post("/", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const rawBody = await c.req.json();
  const user = c.get("user");

  const parseResult = safeParse(createFeatureSchema, rawBody);
  if (!parseResult.success) {
    return c.json({ error: "Invalid feature request payload", issues: parseResult.issues }, 400);
  }

  const {
    id: inputId,
    title,
    description,
    projectId,
    columnId: inputColumnId,
    status: inputStatus,
    taskType: inputTaskType,
    category,
    priority: inputPriority,
    impact: inputImpact,
    effort: inputEffort,
    userStory: inputUserStory,
    acceptanceCriteria: inputAcceptanceCriteria,
    tags,
    assigneeId: inputAssigneeId,
    productId: inputProductId,
    releaseId: inputReleaseId,
    milestoneId: inputMilestoneId,
    sprintId: inputSprintId,
    aiPriorityReason: inputAiPriorityReason,
    changeSummary: inputChangeSummary,
  } = parseResult.output;

  // Format tags as comma-separated string if passed as array
  let formattedTags = "";
  if (Array.isArray(tags)) {
    formattedTags = tags.join(", ");
  } else if (typeof tags === "string") {
    formattedTags = tags;
  }

  const newId = inputId || crypto.randomUUID();

  // Find or create default column
  let columnId = inputColumnId;
  if (!columnId) {
    const existingCol = await db
      .select()
      .from(schema.columns)
      .where(
        eq(
          schema.columns.boardId,
          db
            .select({ id: schema.boards.id })
            .from(schema.boards)
            .where(eq(schema.boards.projectId, projectId))
            .limit(1)
        )
      )
      .limit(1)
      .get();

    columnId = existingCol?.id;

    if (!columnId) {
      // Check if project has a board
      const existingBoard = await db
        .select()
        .from(schema.boards)
        .where(eq(schema.boards.projectId, projectId))
        .limit(1)
        .get();

      let boardId = existingBoard?.id;
      if (!boardId) {
        boardId = crypto.randomUUID();
        await db.insert(schema.boards).values({
          id: boardId,
          projectId,
          name: "Product Roadmap Board",
        });
      }

      columnId = crypto.randomUUID();
      await db.insert(schema.columns).values({
        id: columnId,
        boardId,
        name: "Planned",
        order: 0,
      });
    }
  }

  await db.insert(schema.tasks).values({
    id: newId,
    projectId,
    columnId,
    sprintId: inputSprintId ?? null,
    productId: inputProductId ?? null,
    releaseId: inputReleaseId ?? null,
    milestoneId: inputMilestoneId ?? null,
    title,
    description: description || "",
    taskType: inputTaskType || "feature",
    status: inputStatus || "Under Review", // Default status matching UI tabs
    category: category || "UI/UX",
    priority: inputPriority || "Medium",
    impact: inputImpact ?? 3,
    effort: inputEffort ?? 3,
    userStory: inputUserStory || "",
    acceptanceCriteria: inputAcceptanceCriteria || "",
    tags: formattedTags,
    requesterId: user.id,
    assigneeId: inputAssigneeId ?? null,
    aiPriorityReason: inputAiPriorityReason ?? null,
    votes: 1, // Self upvote
    order: 0,
    updatedAt: new Date(),
  });

  // Log the self vote
  await db.insert(schema.taskVotes).values({
    id: crypto.randomUUID(),
    taskId: newId,
    userId: user.id,
  });

  const createdFeature = await db
    .select({
      id: schema.tasks.id,
      projectId: schema.tasks.projectId,
      columnId: schema.tasks.columnId,
      sprintId: schema.tasks.sprintId,
      title: schema.tasks.title,
      description: schema.tasks.description,
      taskType: schema.tasks.taskType,
      status: schema.tasks.status,
      category: schema.tasks.category,
      priority: schema.tasks.priority,
      impact: schema.tasks.impact,
      effort: schema.tasks.effort,
      votes: schema.tasks.votes,
      acceptanceCriteria: schema.tasks.acceptanceCriteria,
      userStory: schema.tasks.userStory,
      tags: schema.tasks.tags,
      order: schema.tasks.order,
      requesterId: schema.tasks.requesterId,
      assigneeId: schema.tasks.assigneeId,
      productId: schema.tasks.productId,
      releaseId: schema.tasks.releaseId,
      milestoneId: schema.tasks.milestoneId,
      aiPriorityReason: schema.tasks.aiPriorityReason,
      requesterName: schema.user.name,
      requesterEmail: schema.user.email,
      createdAt: schema.tasks.createdAt,
      updatedAt: schema.tasks.updatedAt,
    })
    .from(schema.tasks)
    .leftJoin(schema.user, eq(schema.tasks.requesterId, schema.user.id))
    .where(and(eq(schema.tasks.id, newId), eq(schema.tasks.projectId, projectId)))
    .get();

  // Insert initial version snapshot (versionNumber: 1, RF03, RNF27)
  await db.insert(schema.taskVersions).values({
    id: crypto.randomUUID(),
    projectId,
    taskId: newId,
    versionNumber: 1,
    changedBy: user.id,
    changeSummary: inputChangeSummary || "Initial feature request created",
    snapshot: JSON.stringify(createdFeature),
    createdAt: new Date(),
  });

  return c.json(createdFeature, 201);
});

// POST /api/features/:id/generate-story : Sofia Metered Story Generation with D1 Caching
featuresRouter.post("/:id/generate-story", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const featureId = c.req.param("id");
  let reqProjectId: string | undefined = c.req.query("projectId");

  let forceGen = false;
  try {
    const rawBody = await c.req.json();
    const parseResult = safeParse(generateStorySchema, rawBody);
    if (parseResult.success) {
      if (parseResult.output.projectId) reqProjectId = parseResult.output.projectId;
      if (parseResult.output.force) forceGen = true;
    }
  } catch {
    // optional body
  }

  // Fetch the task and verify ownership
  const taskQuery = reqProjectId
    ? and(eq(schema.tasks.id, featureId), eq(schema.tasks.projectId, reqProjectId))
    : eq(schema.tasks.id, featureId);

  const task = await db.select().from(schema.tasks).where(taskQuery).get();
  if (!task) {
    return c.json({ error: "Feature not found or does not belong to specified project" }, 404);
  }

  const projectId = task.projectId;

  // 1. D1 Cache Check: If userStory and acceptanceCriteria already exist, return cached (0 quota consumed)
  if (!forceGen && task.userStory && task.acceptanceCriteria && task.userStory.trim().length > 0) {
    return c.json({
      userStory: task.userStory,
      acceptanceCriteria: task.acceptanceCriteria,
      cached: true,
      quotaConsumed: 0,
    });
  }

  // 2. Fetch project tier and check daily quota
  const project = await db
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.id, projectId))
    .get();

  const tier = (project?.tier || "free").toLowerCase();
  const limit = TIER_DAILY_AI_LIMITS[tier] ?? 5;
  const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  const usageId = `${projectId}:${today}`;

  const currentUsageRecord = await db
    .select()
    .from(schema.workspaceAiUsage)
    .where(eq(schema.workspaceAiUsage.id, usageId))
    .get();

  const currentUsageCount = currentUsageRecord?.count ?? 0;

  if (currentUsageCount >= limit) {
    return c.json(
      {
        error: "Daily AI quota exceeded for this tier",
        limit,
        usage: currentUsageCount,
      },
      429
    );
  }

  // 3. Query recently completed features for project domain context (up to 5)
  const completedFeatures = await db
    .select({
      title: schema.tasks.title,
      category: schema.tasks.category,
    })
    .from(schema.tasks)
    .where(
      and(
        eq(schema.tasks.projectId, projectId),
        or(eq(schema.tasks.status, "Released"), eq(schema.tasks.status, "done"))
      )
    )
    .limit(5);

  const contextSnippet =
    completedFeatures.length > 0
      ? `Recently delivered project features for reference:\n${completedFeatures.map((f) => `- [${f.category || "Feature"}] ${f.title}`).join("\n")}\n\n`
      : "";

  let generatedStory = "";
  let generatedCriteria = "";
  let aiSucceeded = false;

  // Attempt Cloudflare Workers AI with Llama 3.1 8B Instruct
  const aiEnv = (c.env as any).AI;
  if (aiEnv && typeof aiEnv.run === "function") {
    try {
      const prompt = `You are an expert technical Product Manager.
${contextSnippet}Generate a structured agile User Story and Acceptance Criteria for the following feature request:
Title: ${task.title}
Description: ${task.description || "N/A"}
Category: ${task.category || "UI/UX"}

Guidelines:
- Write a clear, realistic User Story and 4-5 testable Acceptance Criteria.
- Do NOT mention or invent internal technical frameworks, database names (like D1, SQLite), Cloudflare services, or compliance acronyms (like WCAG 2.2 AAA, Cyber Slate) unless explicitly requested in the title/description. Focus purely on user capabilities and functional acceptance behavior.

Format your response exactly as:
USER STORY:
As a [user persona], I want [feature goal] so that [business value].

ACCEPTANCE CRITERIA:
- [ ] Criterion 1
- [ ] Criterion 2
- [ ] Criterion 3
- [ ] Criterion 4`;

      let aiRes: any = null;
      try {
        aiRes = await aiEnv.run("@cf/meta/llama-3.1-8b-instruct-fast", {
          messages: [
            { role: "system", content: "You are a technical Product Manager writing crisp agile stories. Never include internal technical buzzwords." },
            { role: "user", content: prompt },
          ],
        });
      } catch (fastErr) {
        console.warn("[/api/features/generate-story] llama-3.1-8b-instruct-fast failed, trying llama-3.2-3b-instruct:", fastErr);
        aiRes = await aiEnv.run("@cf/meta/llama-3.2-3b-instruct", {
          messages: [
            { role: "system", content: "You are a technical Product Manager writing crisp agile stories. Never include internal technical buzzwords." },
            { role: "user", content: prompt },
          ],
        });
      }

      const responseText = typeof aiRes?.response === "string" ? aiRes.response : "";
      if (responseText.includes("USER STORY:") && responseText.includes("ACCEPTANCE CRITERIA:")) {
        const parts = responseText.split("ACCEPTANCE CRITERIA:");
        generatedStory = parts[0].replace("USER STORY:", "").trim();
        const rawCriteria = parts[1].trim();
        generatedCriteria = sanitizeGeneratedCriteria(rawCriteria);
        if (generatedStory.length > 0 && generatedCriteria.length > 0) {
          aiSucceeded = true;
        }
      }
    } catch (aiErr) {
      console.warn("[/api/features/generate-story] Workers AI failed:", aiErr);
      aiSucceeded = false;
    }
  }

  // If AI generation is unavailable or failed, do NOT generate fake placeholder text.
  // Return a clear 503 error per user requirement so the UI can notify the user.
  if (!aiSucceeded || !generatedStory || !generatedCriteria) {
    return c.json(
      {
        error: "AI specification service is currently unavailable. Please enter story details manually or try again later.",
      },
      503
    );
  }

  // Sanitize once more before persisting to D1
  generatedCriteria = sanitizeGeneratedCriteria(generatedCriteria);

  // 4. Increment workspaceAiUsage for today (upsert deterministic ID)
  if (currentUsageRecord) {
    await db
      .update(schema.workspaceAiUsage)
      .set({ count: currentUsageRecord.count + 1 })
      .where(eq(schema.workspaceAiUsage.id, usageId));
  } else {
    await db.insert(schema.workspaceAiUsage).values({
      id: usageId,
      projectId,
      date: today,
      count: 1,
    });
  }

  // 5. Persist generated story and criteria into tasks table in D1
  await db
    .update(schema.tasks)
    .set({
      userStory: generatedStory,
      acceptanceCriteria: generatedCriteria,
      updatedAt: new Date(),
    })
    .where(and(eq(schema.tasks.id, featureId), eq(schema.tasks.projectId, projectId)));

  return c.json({
    userStory: generatedStory,
    acceptanceCriteria: generatedCriteria,
    cached: false,
    quotaConsumed: 1,
  });
});

// POST /api/features/:id/vote : Weighted Voting based on projects.tier
featuresRouter.post("/:id/vote", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const featureId = c.req.param("id");
  const user = c.get("user");

  // Check if feature exists
  const feature = await db
    .select()
    .from(schema.tasks)
    .where(eq(schema.tasks.id, featureId))
    .get();

  if (!feature) {
    return c.json({ error: "Feature not found" }, 404);
  }

  // Check if user already voted
  const existingVote = await db
    .select()
    .from(schema.taskVotes)
    .where(
      and(
        eq(schema.taskVotes.taskId, featureId),
        eq(schema.taskVotes.userId, user.id)
      )
    )
    .get();

  if (existingVote) {
    return c.json({ error: "Already voted on this feature" }, 400);
  }

  // Query project tier for weighted multiplier (free=1, pro=2, enterprise=5)
  const project = await db
    .select()
    .from(schema.projects)
    .where(eq(schema.projects.id, feature.projectId))
    .get();

  const tier = (project?.tier || "free").toLowerCase();
  const voteWeight = TIER_VOTE_WEIGHTS[tier] ?? 1;

  // Insert vote record
  await db.insert(schema.taskVotes).values({
    id: crypto.randomUUID(),
    taskId: featureId,
    userId: user.id,
  });

  const newVotes = feature.votes + voteWeight;

  // Increment task votes, strictly scoped by task ID and projectId
  await db
    .update(schema.tasks)
    .set({
      votes: newVotes,
      updatedAt: new Date(),
    })
    .where(and(eq(schema.tasks.id, featureId), eq(schema.tasks.projectId, feature.projectId)));

  return c.json({ success: true, newVotes, weight: voteWeight });
});

// PATCH /api/features/:id : Update a feature (triage update: status, columnId, priority, impact, effort, story, etc.)
featuresRouter.patch("/:id", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const featureId = c.req.param("id");
  const rawBody = await c.req.json();
  const user = c.get("user");

  const parseResult = safeParse(updateTriageSchema, rawBody);
  if (!parseResult.success) {
    return c.json({ error: "Invalid triage update payload", issues: parseResult.issues }, 400);
  }

  // Fetch current task to ensure projectId scoping
  const existingFeature = await db
    .select()
    .from(schema.tasks)
    .where(eq(schema.tasks.id, featureId))
    .get();

  if (!existingFeature) {
    return c.json({ error: "Feature not found" }, 404);
  }

  const body = parseResult.output;
  const updateData: Partial<typeof schema.tasks.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (body.status !== undefined) updateData.status = body.status;
  if (body.columnId !== undefined) updateData.columnId = body.columnId;
  if (body.priority !== undefined) updateData.priority = body.priority;
  if (body.impact !== undefined) updateData.impact = body.impact;
  if (body.effort !== undefined) updateData.effort = body.effort;
  if (body.userStory !== undefined) updateData.userStory = body.userStory;
  if (body.acceptanceCriteria !== undefined) updateData.acceptanceCriteria = body.acceptanceCriteria;
  if (body.title !== undefined) updateData.title = body.title;
  if (body.description !== undefined) updateData.description = body.description;
  if (body.category !== undefined) updateData.category = body.category;
  if (body.tags !== undefined) {
    updateData.tags = Array.isArray(body.tags) ? body.tags.join(", ") : body.tags;
  }
  if (body.assigneeId !== undefined) {
    updateData.assigneeId = body.assigneeId;
  }
  if (body.productId !== undefined) updateData.productId = body.productId;
  if (body.releaseId !== undefined) updateData.releaseId = body.releaseId;
  if (body.milestoneId !== undefined) updateData.milestoneId = body.milestoneId;
  if (body.sprintId !== undefined) updateData.sprintId = body.sprintId;
  if (body.aiPriorityReason !== undefined) updateData.aiPriorityReason = body.aiPriorityReason;

  await db
    .update(schema.tasks)
    .set(updateData)
    .where(
      and(
        eq(schema.tasks.id, featureId),
        eq(schema.tasks.projectId, existingFeature.projectId)
      )
    );

  const updated = await db
    .select({
      id: schema.tasks.id,
      projectId: schema.tasks.projectId,
      columnId: schema.tasks.columnId,
      sprintId: schema.tasks.sprintId,
      title: schema.tasks.title,
      description: schema.tasks.description,
      taskType: schema.tasks.taskType,
      status: schema.tasks.status,
      category: schema.tasks.category,
      priority: schema.tasks.priority,
      impact: schema.tasks.impact,
      effort: schema.tasks.effort,
      votes: schema.tasks.votes,
      acceptanceCriteria: schema.tasks.acceptanceCriteria,
      userStory: schema.tasks.userStory,
      tags: schema.tasks.tags,
      order: schema.tasks.order,
      requesterId: schema.tasks.requesterId,
      assigneeId: schema.tasks.assigneeId,
      productId: schema.tasks.productId,
      releaseId: schema.tasks.releaseId,
      milestoneId: schema.tasks.milestoneId,
      aiPriorityReason: schema.tasks.aiPriorityReason,
      requesterName: schema.user.name,
      requesterEmail: schema.user.email,
      createdAt: schema.tasks.createdAt,
      updatedAt: schema.tasks.updatedAt,
    })
    .from(schema.tasks)
    .leftJoin(schema.user, eq(schema.tasks.requesterId, schema.user.id))
    .where(
      and(
        eq(schema.tasks.id, featureId),
        eq(schema.tasks.projectId, existingFeature.projectId)
      )
    )
    .get();

  // Automatically insert a new immutable snapshot row into schema.taskVersions (RF03, RNF27)
  const latestVersion = await db
    .select({ versionNumber: schema.taskVersions.versionNumber })
    .from(schema.taskVersions)
    .where(
      and(
        eq(schema.taskVersions.taskId, featureId),
        eq(schema.taskVersions.projectId, existingFeature.projectId)
      )
    )
    .orderBy(desc(schema.taskVersions.versionNumber))
    .limit(1)
    .get();

  const nextVersion = (latestVersion?.versionNumber ?? 0) + 1;

  await db.insert(schema.taskVersions).values({
    id: crypto.randomUUID(),
    projectId: existingFeature.projectId,
    taskId: featureId,
    versionNumber: nextVersion,
    changedBy: user?.id ?? null,
    changeSummary: body.changeSummary || "Updated feature specification",
    snapshot: JSON.stringify(updated),
    createdAt: new Date(),
  });

  return c.json(updated);
});

// POST /api/features/:id/suggest-priority : AI Priority Suggestion with Graceful Fallback (RF14, RNF30, RNF31, RNF32)
featuresRouter.post("/:id/suggest-priority", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const featureId = c.req.param("id");

  let body: any = {};
  try {
    body = await c.req.json();
  } catch {
    // optional body
  }

  const parseResult = safeParse(suggestPrioritySchema, body);
  const simulateOffline = parseResult.success ? parseResult.output.simulateOffline : false;
  const reqProjectId =
    parseResult.success && parseResult.output.projectId
      ? parseResult.output.projectId
      : c.req.query("projectId");

  // Fetch the task and verify scoping (404 if not found)
  const conditions = [eq(schema.tasks.id, featureId)];
  if (reqProjectId) {
    conditions.push(eq(schema.tasks.projectId, reqProjectId));
  }

  const task = await db
    .select()
    .from(schema.tasks)
    .where(and(...conditions))
    .get();

  if (!task) {
    return c.json({ error: "Feature not found" }, 404);
  }

  // Deterministic, transparent heuristic recommendation (RNF32 Graceful Fallback)
  const computeHeuristicFallback = () => {
    const text = `${task.title} ${task.description || ""}`.toLowerCase();
    const votes = task.votes || 0;
    const category = task.category || "UI/UX";

    let score = 0;
    let impact = 3;
    let effort = 3;

    // Votes factor
    if (votes >= 20) {
      score += 4;
      impact = Math.min(5, impact + 2);
    } else if (votes >= 10) {
      score += 3;
      impact = Math.min(5, impact + 1);
    } else if (votes >= 5) {
      score += 2;
    } else if (votes <= 1) {
      score -= 1;
    }

    // Category factor
    if (category === "Security") {
      score += 4;
      impact = 5;
      effort = 3;
    } else if (category === "Performance") {
      score += 3;
      impact = Math.max(impact, 4);
      effort = 3;
    } else if (category === "Integration") {
      score += 2;
      impact = Math.max(impact, 3);
      effort = 4;
    } else if (category === "Mobile") {
      score += 1;
      effort = 3;
    }

    // Keyword checks
    const criticalKeywords = ["security", "cve", "vulnerability", "data loss", "exploit", "outage", "broken", "crash", "compliance", "gdpr", "urgent", "blocker"];
    const highKeywords = ["slow", "latency", "revenue", "billing", "payment", "scale", "auth", "login"];
    const quickKeywords = ["quick", "typo", "button", "color", "text", "label", "icon", "style"];
    const heavyKeywords = ["architecture", "migration", "refactor", "database", "infrastructure", "pipeline"];

    if (criticalKeywords.some((kw) => text.includes(kw))) {
      score += 4;
      impact = 5;
    }
    if (highKeywords.some((kw) => text.includes(kw))) {
      score += 2;
      impact = Math.max(impact, 4);
    }
    if (quickKeywords.some((kw) => text.includes(kw))) {
      effort = Math.max(1, effort - 1);
    }
    if (heavyKeywords.some((kw) => text.includes(kw))) {
      effort = Math.min(5, effort + 1);
    }

    let suggestedPriority: "Critical" | "High" | "Medium" | "Low" = "Medium";
    if (score >= 6 || impact >= 5) {
      suggestedPriority = "Critical";
    } else if (score >= 3 || impact >= 4) {
      suggestedPriority = "High";
    } else if (score <= -1 && votes <= 1) {
      suggestedPriority = "Low";
    } else {
      suggestedPriority = "Medium";
    }

    return {
      suggestedPriority,
      suggestedImpact: Math.max(1, Math.min(5, impact)),
      suggestedEffort: Math.max(1, Math.min(5, effort)),
      rationale: "AI Heuristic Fallback: Evaluated community demand (votes) and category criticality while cloud LLM is offline.",
      isAiGenerated: true,
      source: "heuristic-fallback" as const,
      requiresHumanConfirmation: true as const,
    };
  };

  // If simulateOffline is true, immediately return heuristic fallback (RNF32 test hook)
  if (simulateOffline) {
    return c.json(computeHeuristicFallback());
  }

  // Attempt Cloudflare Workers AI
  const aiEnv = (c.env as any).AI;
  if (aiEnv && typeof aiEnv.run === "function") {
    try {
      const prompt = `You are an expert agile Product Management AI.
Evaluate this feature request and recommend prioritization:
Title: ${task.title}
Description: ${task.description || "N/A"}
Category: ${task.category || "UI/UX"}
Community Votes: ${task.votes}

Respond with ONLY a JSON object in this exact schema:
{
  "suggestedPriority": "Critical" | "High" | "Medium" | "Low",
  "suggestedImpact": <number 1-5>,
  "suggestedEffort": <number 1-5>,
  "rationale": "<1-2 sentence rationale>"
}`;

      let aiRes: any = null;
      try {
        aiRes = await aiEnv.run("@cf/meta/llama-3.1-8b-instruct-fast", {
          messages: [
            {
              role: "system",
              content:
                "You are an agile Product Management AI assistant. You only output valid JSON with keys suggestedPriority, suggestedImpact, suggestedEffort, and rationale.",
            },
            { role: "user", content: prompt },
          ],
        });
      } catch (fastErr) {
        console.warn(
          "[/api/features/suggest-priority] llama-3.1-8b-instruct-fast failed, trying llama-3.2-3b-instruct:",
          fastErr
        );
        aiRes = await aiEnv.run("@cf/meta/llama-3.2-3b-instruct", {
          messages: [
            {
              role: "system",
              content:
                "You are an agile Product Management AI assistant. You only output valid JSON with keys suggestedPriority, suggestedImpact, suggestedEffort, and rationale.",
            },
            { role: "user", content: prompt },
          ],
        });
      }

      let parsed: any = null;
      if (aiRes?.response && typeof aiRes.response === "object") {
        parsed = aiRes.response;
      } else {
        const responseText = typeof aiRes?.response === "string" ? aiRes.response : "";
        const jsonMatch = responseText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          parsed = JSON.parse(jsonMatch[0]);
        }
      }
      if (parsed) {
        const validPriorities = ["Critical", "High", "Medium", "Low"];
        const suggestedPriority = validPriorities.includes(parsed.suggestedPriority)
          ? parsed.suggestedPriority
          : "Medium";
        const suggestedImpact = Math.max(1, Math.min(5, Math.round(Number(parsed.suggestedImpact)) || 3));
        const suggestedEffort = Math.max(1, Math.min(5, Math.round(Number(parsed.suggestedEffort)) || 3));
        const rationale =
          typeof parsed.rationale === "string" && parsed.rationale.trim().length > 0
            ? parsed.rationale.trim()
            : `AI prioritized as ${suggestedPriority} based on community votes and product impact.`;

        return c.json({
          suggestedPriority,
          suggestedImpact,
          suggestedEffort,
          rationale,
          isAiGenerated: true,
          source: "workers-ai",
          requiresHumanConfirmation: true,
        });
      }
    } catch (aiErr) {
      console.warn(
        "[/api/features/suggest-priority] Workers AI call failed, falling back to heuristic:",
        aiErr
      );
    }
  }

  // Graceful heuristic fallback if AI is offline, unavailable or threw error (RNF32)
  return c.json(computeHeuristicFallback());
});
