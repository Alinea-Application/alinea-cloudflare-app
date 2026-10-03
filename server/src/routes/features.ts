import { Hono } from "hono";
import { getAuth } from "../auth";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "../db/schema";
import { eq, desc, and } from "drizzle-orm";

export const featuresRouter = new Hono<{ Bindings: { DB: D1Database } }>();

// Auth Middleware: Protect /api/features routes
featuresRouter.use("*", async (c, next) => {
  const auth = getAuth(c.env);
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  
  if (!session) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  
  c.set("user", session.user);
  await next();
});

// GET /api/features : List all feature requests (Feedback Board)
featuresRouter.get("/", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const projectId = c.req.query("projectId");

  if (!projectId) {
    return c.json({ error: "projectId is required" }, 400);
  }
  
  // Fetch all tasks where type = 'feature' for the specific project
  const allFeatures = await db
    .select()
    .from(schema.tasks)
    .where(and(eq(schema.tasks.taskType, 'feature'), eq(schema.tasks.projectId, projectId)))
    .orderBy(desc(schema.tasks.votes));
    
  return c.json(allFeatures);
});

// POST /api/features : Create a new feature request
featuresRouter.post("/", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const body = await c.req.json();
  const user = c.get("user");
  
  if (!body.title || typeof body.title !== "string") {
    return c.json({ error: "Title is required" }, 400);
  }

  if (!body.projectId || typeof body.projectId !== "string") {
    return c.json({ error: "projectId is required" }, 400);
  }

  const newId = crypto.randomUUID();
  
  // We need a dummy columnId for now since tasks table requires it by schema.
  // We can fetch or create a default "backlog" column.
  const existingCol = await db.select().from(schema.columns).limit(1).get();
  let columnId = existingCol?.id;
  
  if (!columnId) {
     const boardId = crypto.randomUUID();
     await db.insert(schema.boards).values({ id: boardId, projectId: body.projectId, name: "Default System Board" });
     columnId = crypto.randomUUID();
     await db.insert(schema.columns).values({ id: columnId, boardId, name: "Backlog", order: 0 });
  }

  await db.insert(schema.tasks).values({
    id: newId,
    projectId: body.projectId,
    columnId: columnId,
    title: body.title,
    description: body.description || "",
    taskType: 'feature',
    status: 'Trending', // Default status matching UI tabs
    requesterId: user.id,
    votes: 1, // Self upvote
    order: 0,
  });

  // Log the vote
  await db.insert(schema.taskVotes).values({
    id: crypto.randomUUID(),
    taskId: newId,
    userId: user.id,
  });

  const createdFeature = await db.select().from(schema.tasks).where(eq(schema.tasks.id, newId)).get();
  return c.json(createdFeature, 201);
});

// POST /api/features/:id/vote : Upvote a feature
featuresRouter.post("/:id/vote", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const featureId = c.req.param("id");
  const user = c.get("user");

  // Check if user already voted
  const existingVote = await db.select().from(schema.taskVotes).where(
    and(
      eq(schema.taskVotes.taskId, featureId),
      eq(schema.taskVotes.userId, user.id)
    )
  ).get();

  if (existingVote) {
    return c.json({ error: "Already voted" }, 400);
  }

  // Insert vote
  await db.insert(schema.taskVotes).values({
    id: crypto.randomUUID(),
    taskId: featureId,
    userId: user.id,
  });

  // Increment task votes
  const feature = await db.select().from(schema.tasks).where(eq(schema.tasks.id, featureId)).get();
  if (!feature) {
    return c.json({ error: "Feature not found" }, 404);
  }

  // Simplified vote multiplier (normally we'd check user role)
  const voteWeight = user.role === 'enterprise' ? 5 : 1;

  await db.update(schema.tasks)
    .set({ votes: feature.votes + voteWeight })
    .where(eq(schema.tasks.id, featureId));

  return c.json({ success: true, newVotes: feature.votes + voteWeight });
});

// PATCH /api/features/:id : Update a feature (e.g., approve, change status, assign to board)
featuresRouter.patch("/:id", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const featureId = c.req.param("id");
  const body = await c.req.json();
  const user = c.get("user");

  // In a real app, verify user is admin/pm here.
  // We will assume they are allowed.
  
  const updateData: any = {};
  if (body.status !== undefined) updateData.status = body.status;
  if (body.columnId !== undefined) updateData.columnId = body.columnId;
  if (body.title !== undefined) updateData.title = body.title;
  if (body.description !== undefined) updateData.description = body.description;

  if (Object.keys(updateData).length === 0) {
    return c.json({ error: "No fields to update" }, 400);
  }

  await db.update(schema.tasks)
    .set(updateData)
    .where(eq(schema.tasks.id, featureId));

  const updated = await db.select().from(schema.tasks).where(eq(schema.tasks.id, featureId)).get();
  return c.json(updated);
});
