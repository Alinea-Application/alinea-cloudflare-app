import { Hono } from "hono";
import { getAuth } from "../auth";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "../db/schema";
import { eq, desc, and, inArray } from "drizzle-orm";
import { safeParse } from "valibot";
import {
  createProductSchema,
  createReleaseSchema,
  updateReleaseSchema,
  createMilestoneSchema,
  updateMilestoneSchema,
  createDependencySchema,
  assignSprintBacklogSchema,
} from "../schemas/roadmap";

export const roadmapRouter = new Hono<{ Bindings: { DB: D1Database } }>();

// Auth Middleware: Protect /api/roadmap routes
roadmapRouter.use("*", async (c, next) => {
  const auth = getAuth(c.env);
  const session = await auth.api.getSession({ headers: c.req.raw.headers });

  if (!session) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  c.set("user", session.user);
  await next();
});

async function verifyProjectMember(db: any, projectId: string, userId: string): Promise<boolean> {
  const member = await db
    .select()
    .from(schema.projectMembers)
    .where(
      and(
        eq(schema.projectMembers.projectId, projectId),
        eq(schema.projectMembers.userId, userId)
      )
    )
    .get();
  return !!member;
}

function isTaskCompleted(status?: string | null): boolean {
  if (!status) return false;
  const s = status.toLowerCase().trim();
  return s === "done" || s === "released";
}

// Cycle detection for dependency DAG
function hasCycle(
  existingDependencies: Array<{ taskId: string; dependsOnTaskId: string }>,
  newTaskId: string,
  newDependsOnTaskId: string
): boolean {
  // Graph mapping: task -> list of tasks it depends on
  const graph = new Map<string, string[]>();
  for (const dep of existingDependencies) {
    if (!graph.has(dep.taskId)) {
      graph.set(dep.taskId, []);
    }
    graph.get(dep.taskId)!.push(dep.dependsOnTaskId);
  }

  // BFS to check if newDependsOnTaskId can reach newTaskId
  const queue = [newDependsOnTaskId];
  const visited = new Set<string>();

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current === newTaskId) {
      return true;
    }
    if (visited.has(current)) continue;
    visited.add(current);

    const neighbors = graph.get(current) || [];
    for (const neighbor of neighbors) {
      if (!visited.has(neighbor)) {
        queue.push(neighbor);
      }
    }
  }

  return false;
}

// GET /api/roadmap : Return unified roadmap state (RF16, RF21, RF23, RF24, RF25, RF26)
roadmapRouter.get("/", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const projectId = c.req.query("projectId");

  if (!projectId) {
    return c.json({ error: "projectId is required" }, 400);
  }

  const user = c.get("user") as { id: string };
  const isMember = await verifyProjectMember(db, projectId, user.id);
  if (!isMember) {
    return c.json({ error: "Forbidden" }, 403);
  }

  // Fetch all entities scoped strictly by projectId
  const [
    allProducts,
    allReleases,
    allMilestones,
    allSprints,
    allDependencies,
    allTasks,
  ] = await Promise.all([
    db
      .select()
      .from(schema.products)
      .where(eq(schema.products.projectId, projectId))
      .orderBy(desc(schema.products.createdAt)),
    db
      .select()
      .from(schema.productReleases)
      .where(eq(schema.productReleases.projectId, projectId))
      .orderBy(desc(schema.productReleases.createdAt)),
    db
      .select()
      .from(schema.milestones)
      .where(eq(schema.milestones.projectId, projectId))
      .orderBy(schema.milestones.targetDate),
    db
      .select()
      .from(schema.sprints)
      .where(eq(schema.sprints.projectId, projectId))
      .orderBy(desc(schema.sprints.createdAt)),
    db
      .select()
      .from(schema.taskDependencies)
      .where(eq(schema.taskDependencies.projectId, projectId))
      .orderBy(desc(schema.taskDependencies.createdAt)),
    db
      .select()
      .from(schema.tasks)
      .where(eq(schema.tasks.projectId, projectId))
      .orderBy(desc(schema.tasks.createdAt)),
  ]);

  // Map task lookup for easy dependency resolution
  const taskMap = new Map(allTasks.map((t) => [t.id, t]));

  // Compute per-release metrics
  const productReleases = allReleases.map((release) => {
    const features = allTasks.filter((t) => t.releaseId === release.id);
    const completed = features.filter((t) => isTaskCompleted(t.status)).length;
    const total = features.length;
    return {
      ...release,
      features,
      progress: {
        total,
        completed,
        percentage: total > 0 ? Math.round((completed / total) * 100) : 0,
      },
    };
  });

  // Compute per-milestone metrics
  const milestones = allMilestones.map((milestone) => {
    const features = allTasks.filter((t) => t.milestoneId === milestone.id);
    const completed = features.filter((t) => isTaskCompleted(t.status)).length;
    const total = features.length;
    return {
      ...milestone,
      features,
      progress: {
        total,
        completed,
        percentage: total > 0 ? Math.round((completed / total) * 100) : 0,
      },
    };
  });

  // Compute per-sprint metrics
  const sprints = allSprints.map((sprint) => {
    const features = allTasks.filter((t) => t.sprintId === sprint.id);
    const completed = features.filter((t) => isTaskCompleted(t.status)).length;
    const total = features.length;
    return {
      ...sprint,
      features,
      progress: {
        total,
        completed,
        percentage: total > 0 ? Math.round((completed / total) * 100) : 0,
      },
    };
  });

  // Compute per-product metrics
  const products = allProducts.map((product) => {
    const features = allTasks.filter((t) => t.productId === product.id);
    const productRelList = productReleases.filter((r) => r.productId === product.id);
    const completed = features.filter((t) => isTaskCompleted(t.status)).length;
    const total = features.length;
    return {
      ...product,
      releases: productRelList,
      features,
      progress: {
        total,
        completed,
        percentage: total > 0 ? Math.round((completed / total) * 100) : 0,
      },
    };
  });

  // Enrich dependencies with task details
  const dependencies = allDependencies.map((dep) => ({
    ...dep,
    task: taskMap.get(dep.taskId) || null,
    dependsOnTask: taskMap.get(dep.dependsOnTaskId) || null,
  }));

  // Overall workspace live completion progress (RF26)
  const totalTasks = allTasks.length;
  const completedTasks = allTasks.filter((t) => isTaskCompleted(t.status)).length;
  const overallPercentage = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return c.json({
    products,
    productReleases,
    milestones,
    sprints,
    dependencies,
    features: allTasks,
    progress: {
      total: totalTasks,
      completed: completedTasks,
      percentage: overallPercentage,
    },
  });
});

// POST /api/roadmap/products : Create a product
roadmapRouter.post("/products", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const rawBody = await c.req.json().catch(() => ({}));
  const parseResult = safeParse(createProductSchema, rawBody);

  if (!parseResult.success) {
    return c.json(
      { error: "Validation failed", issues: parseResult.issues.map((i) => i.message) },
      400
    );
  }

  const { projectId, name, key, description } = parseResult.output;
  const user = c.get("user") as { id: string };
  const isMember = await verifyProjectMember(db, projectId, user.id);
  if (!isMember) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const newId = crypto.randomUUID();
  await db.insert(schema.products).values({
    id: newId,
    projectId,
    name,
    key: key.toUpperCase().trim(),
    description: description || "",
  });

  const created = await db
    .select()
    .from(schema.products)
    .where(and(eq(schema.products.id, newId), eq(schema.products.projectId, projectId)))
    .get();

  return c.json(created, 201);
});

// DELETE /api/roadmap/products/:id : Delete a product
roadmapRouter.delete("/products/:id", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const productId = c.req.param("id");
  const projectId = c.req.query("projectId");

  if (!projectId) {
    return c.json({ error: "projectId is required" }, 400);
  }

  const user = c.get("user") as { id: string };
  const isMember = await verifyProjectMember(db, projectId, user.id);
  if (!isMember) {
    return c.json({ error: "Forbidden" }, 403);
  }

  await db
    .delete(schema.products)
    .where(and(eq(schema.products.id, productId), eq(schema.products.projectId, projectId)));

  return c.json({ success: true });
});

// POST /api/roadmap/releases : Create a product release
roadmapRouter.post("/releases", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const rawBody = await c.req.json().catch(() => ({}));
  const parseResult = safeParse(createReleaseSchema, rawBody);

  if (!parseResult.success) {
    return c.json(
      { error: "Validation failed", issues: parseResult.issues.map((i) => i.message) },
      400
    );
  }

  const { projectId, productId, version, name, status, releaseDate, notes } = parseResult.output;
  const user = c.get("user") as { id: string };
  const isMember = await verifyProjectMember(db, projectId, user.id);
  if (!isMember) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const newId = crypto.randomUUID();
  const parsedDate = releaseDate ? new Date(releaseDate) : null;

  await db.insert(schema.productReleases).values({
    id: newId,
    projectId,
    productId,
    version,
    name,
    status: status || "planned",
    releaseDate: parsedDate,
    notes: notes || "",
  });

  // Handle task associations if provided in body
  if (Array.isArray(rawBody.taskIds) && rawBody.taskIds.length > 0) {
    await db
      .update(schema.tasks)
      .set({ releaseId: newId, productId })
      .where(
        and(
          eq(schema.tasks.projectId, projectId),
          inArray(schema.tasks.id, rawBody.taskIds)
        )
      );
  }

  const created = await db
    .select()
    .from(schema.productReleases)
    .where(and(eq(schema.productReleases.id, newId), eq(schema.productReleases.projectId, projectId)))
    .get();

  return c.json(created, 201);
});

// PATCH /api/roadmap/releases/:id : Update a product release
roadmapRouter.patch("/releases/:id", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const releaseId = c.req.param("id");
  const rawBody = await c.req.json().catch(() => ({}));
  const parseResult = safeParse(updateReleaseSchema, rawBody);

  if (!parseResult.success) {
    return c.json(
      { error: "Validation failed", issues: parseResult.issues.map((i) => i.message) },
      400
    );
  }

  const { projectId, version, name, status, releaseDate, notes, taskIds } = parseResult.output;
  const user = c.get("user") as { id: string };
  const isMember = await verifyProjectMember(db, projectId, user.id);
  if (!isMember) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const updateData: any = {};
  if (version !== undefined) updateData.version = version;
  if (name !== undefined) updateData.name = name;
  if (status !== undefined) updateData.status = status;
  if (releaseDate !== undefined) {
    updateData.releaseDate = releaseDate ? new Date(releaseDate) : null;
  }
  if (notes !== undefined) updateData.notes = notes;

  if (Object.keys(updateData).length > 0) {
    await db
      .update(schema.productReleases)
      .set(updateData)
      .where(
        and(
          eq(schema.productReleases.id, releaseId),
          eq(schema.productReleases.projectId, projectId)
        )
      );
  }

  // Associate tasks with this release
  if (taskIds && taskIds.length > 0) {
    await db
      .update(schema.tasks)
      .set({ releaseId })
      .where(
        and(
          eq(schema.tasks.projectId, projectId),
          inArray(schema.tasks.id, taskIds)
        )
      );
  }

  const updated = await db
    .select()
    .from(schema.productReleases)
    .where(
      and(
        eq(schema.productReleases.id, releaseId),
        eq(schema.productReleases.projectId, projectId)
      )
    )
    .get();

  return c.json(updated);
});

// DELETE /api/roadmap/releases/:id : Delete a release
roadmapRouter.delete("/releases/:id", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const releaseId = c.req.param("id");
  const projectId = c.req.query("projectId");

  if (!projectId) {
    return c.json({ error: "projectId is required" }, 400);
  }

  const user = c.get("user") as { id: string };
  const isMember = await verifyProjectMember(db, projectId, user.id);
  if (!isMember) {
    return c.json({ error: "Forbidden" }, 403);
  }

  await db
    .delete(schema.productReleases)
    .where(
      and(
        eq(schema.productReleases.id, releaseId),
        eq(schema.productReleases.projectId, projectId)
      )
    );

  return c.json({ success: true });
});

// POST /api/roadmap/milestones : Create a milestone
roadmapRouter.post("/milestones", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const rawBody = await c.req.json().catch(() => ({}));
  const parseResult = safeParse(createMilestoneSchema, rawBody);

  if (!parseResult.success) {
    return c.json(
      { error: "Validation failed", issues: parseResult.issues.map((i) => i.message) },
      400
    );
  }

  const { projectId, productId, title, description, targetDate, status } = parseResult.output;
  const user = c.get("user") as { id: string };
  const isMember = await verifyProjectMember(db, projectId, user.id);
  if (!isMember) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const newId = crypto.randomUUID();
  const parsedDate = new Date(targetDate);

  await db.insert(schema.milestones).values({
    id: newId,
    projectId,
    productId: productId || null,
    title,
    description: description || "",
    targetDate: parsedDate,
    status: status || "upcoming",
  });

  // Handle task associations if provided in body
  if (Array.isArray(rawBody.taskIds) && rawBody.taskIds.length > 0) {
    await db
      .update(schema.tasks)
      .set({ milestoneId: newId })
      .where(
        and(
          eq(schema.tasks.projectId, projectId),
          inArray(schema.tasks.id, rawBody.taskIds)
        )
      );
  }

  const created = await db
    .select()
    .from(schema.milestones)
    .where(and(eq(schema.milestones.id, newId), eq(schema.milestones.projectId, projectId)))
    .get();

  return c.json(created, 201);
});

// PATCH /api/roadmap/milestones/:id : Update a milestone
roadmapRouter.patch("/milestones/:id", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const milestoneId = c.req.param("id");
  const rawBody = await c.req.json().catch(() => ({}));
  const parseResult = safeParse(updateMilestoneSchema, rawBody);

  if (!parseResult.success) {
    return c.json(
      { error: "Validation failed", issues: parseResult.issues.map((i) => i.message) },
      400
    );
  }

  const { projectId, title, description, targetDate, status, taskIds } = parseResult.output;
  const user = c.get("user") as { id: string };
  const isMember = await verifyProjectMember(db, projectId, user.id);
  if (!isMember) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const updateData: any = {};
  if (title !== undefined) updateData.title = title;
  if (description !== undefined) updateData.description = description;
  if (targetDate !== undefined) updateData.targetDate = new Date(targetDate);
  if (status !== undefined) updateData.status = status;

  if (Object.keys(updateData).length > 0) {
    await db
      .update(schema.milestones)
      .set(updateData)
      .where(
        and(
          eq(schema.milestones.id, milestoneId),
          eq(schema.milestones.projectId, projectId)
        )
      );
  }

  // Associate tasks with this milestone
  if (taskIds && taskIds.length > 0) {
    await db
      .update(schema.tasks)
      .set({ milestoneId })
      .where(
        and(
          eq(schema.tasks.projectId, projectId),
          inArray(schema.tasks.id, taskIds)
        )
      );
  }

  const updated = await db
    .select()
    .from(schema.milestones)
    .where(
      and(
        eq(schema.milestones.id, milestoneId),
        eq(schema.milestones.projectId, projectId)
      )
    )
    .get();

  return c.json(updated);
});

// DELETE /api/roadmap/milestones/:id : Delete a milestone
roadmapRouter.delete("/milestones/:id", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const milestoneId = c.req.param("id");
  const projectId = c.req.query("projectId");

  if (!projectId) {
    return c.json({ error: "projectId is required" }, 400);
  }

  const user = c.get("user") as { id: string };
  const isMember = await verifyProjectMember(db, projectId, user.id);
  if (!isMember) {
    return c.json({ error: "Forbidden" }, 403);
  }

  await db
    .delete(schema.milestones)
    .where(
      and(
        eq(schema.milestones.id, milestoneId),
        eq(schema.milestones.projectId, projectId)
      )
    );

  return c.json({ success: true });
});

// POST /api/roadmap/dependencies : Link feature dependency (RF25)
roadmapRouter.post("/dependencies", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const rawBody = await c.req.json().catch(() => ({}));
  const parseResult = safeParse(createDependencySchema, rawBody);

  if (!parseResult.success) {
    return c.json(
      { error: "Validation failed", issues: parseResult.issues.map((i) => i.message) },
      400
    );
  }

  const { projectId, taskId, dependsOnTaskId, dependencyType } = parseResult.output;

  // Validate self-dependency
  if (taskId === dependsOnTaskId) {
    return c.json({ error: "A feature cannot depend on itself" }, 400);
  }

  const user = c.get("user") as { id: string };
  const isMember = await verifyProjectMember(db, projectId, user.id);
  if (!isMember) {
    return c.json({ error: "Forbidden" }, 403);
  }

  // Fetch existing dependencies for cycle detection
  const existingDeps = await db
    .select({
      taskId: schema.taskDependencies.taskId,
      dependsOnTaskId: schema.taskDependencies.dependsOnTaskId,
    })
    .from(schema.taskDependencies)
    .where(eq(schema.taskDependencies.projectId, projectId));

  // Check if this dependency already exists
  const alreadyExists = existingDeps.some(
    (dep) => dep.taskId === taskId && dep.dependsOnTaskId === dependsOnTaskId
  );
  if (alreadyExists) {
    return c.json({ error: "This dependency already exists" }, 409);
  }

  // Perform cycle detection across DAG
  if (hasCycle(existingDeps, taskId, dependsOnTaskId)) {
    return c.json({ error: "Circular dependency detected" }, 400);
  }

  const newId = crypto.randomUUID();
  await db.insert(schema.taskDependencies).values({
    id: newId,
    projectId,
    taskId,
    dependsOnTaskId,
    dependencyType: dependencyType || "blocks",
  });

  const created = await db
    .select()
    .from(schema.taskDependencies)
    .where(
      and(
        eq(schema.taskDependencies.id, newId),
        eq(schema.taskDependencies.projectId, projectId)
      )
    )
    .get();

  return c.json(created, 201);
});

// DELETE /api/roadmap/dependencies/:id : Delete a feature dependency
roadmapRouter.delete("/dependencies/:id", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const depId = c.req.param("id");
  const projectId = c.req.query("projectId");

  if (!projectId) {
    return c.json({ error: "projectId is required" }, 400);
  }

  const user = c.get("user") as { id: string };
  const isMember = await verifyProjectMember(db, projectId, user.id);
  if (!isMember) {
    return c.json({ error: "Forbidden" }, 403);
  }

  await db
    .delete(schema.taskDependencies)
    .where(
      and(
        eq(schema.taskDependencies.id, depId),
        eq(schema.taskDependencies.projectId, projectId)
      )
    );

  return c.json({ success: true });
});

// POST /api/roadmap/sprint-backlog : Assign task to sprint/backlog/milestone/product/release
roadmapRouter.post("/sprint-backlog", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const rawBody = await c.req.json().catch(() => ({}));
  const parseResult = safeParse(assignSprintBacklogSchema, rawBody);

  if (!parseResult.success) {
    return c.json(
      { error: "Validation failed", issues: parseResult.issues.map((i) => i.message) },
      400
    );
  }

  const { projectId, taskId, sprintId, productId, releaseId, milestoneId } =
    parseResult.output;

  const user = c.get("user") as { id: string };
  const isMember = await verifyProjectMember(db, projectId, user.id);
  if (!isMember) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const updateFields: any = {
    sprintId: sprintId, // can be null to move back to Product Backlog
    updatedAt: new Date(),
  };

  if (productId !== undefined) updateFields.productId = productId;
  if (releaseId !== undefined) updateFields.releaseId = releaseId;
  if (milestoneId !== undefined) updateFields.milestoneId = milestoneId;

  await db
    .update(schema.tasks)
    .set(updateFields)
    .where(and(eq(schema.tasks.id, taskId), eq(schema.tasks.projectId, projectId)));

  const updatedTask = await db
    .select()
    .from(schema.tasks)
    .where(and(eq(schema.tasks.id, taskId), eq(schema.tasks.projectId, projectId)))
    .get();

  return c.json(updatedTask);
});

