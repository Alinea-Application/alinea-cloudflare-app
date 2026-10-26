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

  // 1. Fetch active feature requests scoped by projectId
  const candidateFeatures = await db
    .select({
      id: schema.tasks.id,
      title: schema.tasks.title,
      description: schema.tasks.description,
      votes: schema.tasks.votes,
      status: schema.tasks.status,
      category: schema.tasks.category,
      priority: schema.tasks.priority,
    })
    .from(schema.tasks)
    .where(
      and(
        eq(schema.tasks.projectId, projectId as string),
        eq(schema.tasks.taskType, "feature")
      )
    )
    .orderBy(desc(schema.tasks.votes))
    .limit(50);

  if (candidateFeatures.length === 0) {
    return c.json([]);
  }

  // 2. Tokenize search words for lexical keyword matching
  const stopWords = new Set(["the", "and", "for", "with", "that", "this", "from", "you", "are"]);
  const tokens = queryTrimmed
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
        query: queryTrimmed,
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
          queryTrimmed,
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
            // Calibrate noise floor: subtract baseline noise (~0.58) and scale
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

// POST /api/features : Create a new feature request
featuresRouter.post("/", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const rawBody = await c.req.json();
  const user = c.get("user");

  const parseResult = safeParse(createFeatureSchema, rawBody);
  if (!parseResult.success) {
    return c.json({ error: "Invalid feature request payload", issues: parseResult.issues }, 400);
  }

  const { title, description, projectId, category, tags } = parseResult.output;

  // Format tags as comma-separated string if passed as array
  let formattedTags = "";
  if (Array.isArray(tags)) {
    formattedTags = tags.join(", ");
  } else if (typeof tags === "string") {
    formattedTags = tags;
  }

  const newId = crypto.randomUUID();

  // Find or create default column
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

  let columnId = existingCol?.id;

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
      name: "Backlog",
      order: 0,
    });
  }

  await db.insert(schema.tasks).values({
    id: newId,
    projectId,
    columnId,
    title,
    description: description || "",
    taskType: "feature",
    status: "Trending", // Default status matching UI tabs
    category: category || "UI/UX",
    priority: "Medium",
    impact: 3,
    effort: 3,
    tags: formattedTags,
    requesterId: user.id,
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
      requesterName: schema.user.name,
      requesterEmail: schema.user.email,
      createdAt: schema.tasks.createdAt,
      updatedAt: schema.tasks.updatedAt,
    })
    .from(schema.tasks)
    .leftJoin(schema.user, eq(schema.tasks.requesterId, schema.user.id))
    .where(and(eq(schema.tasks.id, newId), eq(schema.tasks.projectId, projectId)))
    .get();

  return c.json(createdFeature, 201);
});

// POST /api/features/:id/generate-story : Sofia Metered Story Generation with D1 Caching
featuresRouter.post("/:id/generate-story", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const featureId = c.req.param("id");
  let reqProjectId: string | undefined = c.req.query("projectId");

  try {
    const rawBody = await c.req.json();
    const parseResult = safeParse(generateStorySchema, rawBody);
    if (parseResult.success && parseResult.output.projectId) {
      reqProjectId = parseResult.output.projectId;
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
  if (task.userStory && task.acceptanceCriteria && task.userStory.trim().length > 0) {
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

  // 3. Generate User Story & Acceptance Criteria
  let generatedStory = "";
  let generatedCriteria = "";

  // Attempt Cloudflare Workers AI if binding available
  let aiSucceeded = false;
  if ((c.env as any).AI && typeof (c.env as any).AI.run === "function") {
    try {
      const prompt = `You are Sofia, an expert technical Product Manager.
Generate a structured agile User Story and Acceptance Criteria for the following feature request:
Title: ${task.title}
Description: ${task.description || "N/A"}
Category: ${task.category || "UI/UX"}

Format your response exactly as:
USER STORY:
As a [user persona], I want [feature goal] so that [business value].

ACCEPTANCE CRITERIA:
- [ ] Criterion 1
- [ ] Criterion 2
- [ ] Criterion 3
- [ ] Criterion 4`;

      const aiRes: any = await (c.env as any).AI.run("@cf/meta/llama-3-8b-instruct", {
        messages: [
          { role: "system", content: "You are Sofia, a technical Product Manager writing crisp agile stories." },
          { role: "user", content: prompt },
        ],
      });

      const responseText = aiRes?.response || "";
      if (responseText.includes("USER STORY:") && responseText.includes("ACCEPTANCE CRITERIA:")) {
        const parts = responseText.split("ACCEPTANCE CRITERIA:");
        generatedStory = parts[0].replace("USER STORY:", "").trim();
        generatedCriteria = parts[1].trim();
        aiSucceeded = true;
      }
    } catch {
      aiSucceeded = false;
    }
  }

  // Intelligent Structured Rule Engine fallback if Workers AI is absent or failed
  if (!aiSucceeded || !generatedStory || !generatedCriteria) {
    const category = task.category || "UI/UX";
    let persona = "user";
    let benefit = "I can accomplish my goals efficiently and intuitively";

    switch (category) {
      case "UI/UX":
        persona = "visual and accessibility-conscious user";
        benefit = "I experience a clean, modern, and WCAG 2.2 AAA compliant interface";
        break;
      case "Integration":
        persona = "systems engineer / workflow developer";
        benefit = "external tools can exchange real-time webhooks and payloads without manual intervention";
        break;
      case "Reporting":
        persona = "product manager and data analyst";
        benefit = "I have immediate visibility into core velocity metrics and delivery progress";
        break;
      case "Security":
        persona = "security administrator";
        benefit = "project data and role-based permissions remain strictly governed and audit-compliant";
        break;
      case "Performance":
        persona = "power user with high concurrency needs";
        benefit = "actions respond with sub-second latency and zero UI blocking";
        break;
      case "Mobile":
        persona = "mobile field user";
        benefit = "I can triage and monitor tickets seamlessly on handheld viewports";
        break;
      default:
        persona = "end-user";
        benefit = "my team achieves smooth workflow execution";
    }

    const featureGoal = task.title.replace(/^(as a|i want|feature:)\s*/i, "").trim();

    generatedStory = `As a ${persona},\nI want ${featureGoal}\nSo that ${benefit}.`;

    generatedCriteria = [
      `- [ ] The user can configure and utilize "${featureGoal}" from the primary workspace view`,
      `- [ ] Given valid inputs, changes persist reliably to D1 and synchronize across active sessions`,
      `- [ ] Given invalid inputs or network failure, an informative AAA-compliant error toast is displayed`,
      `- [ ] Fully verified for keyboard accessibility and responsive Cyber Slate dark/light contrast`,
    ].join("\n");
  }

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

  return c.json(updated);
});
