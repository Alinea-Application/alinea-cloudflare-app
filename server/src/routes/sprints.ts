import { Hono } from "hono";
import { getAuth } from "../auth";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "../db/schema";
import { eq, desc, and } from "drizzle-orm";

export const sprintsRouter = new Hono<{ Bindings: { DB: D1Database } }>();

// Auth Middleware: Protect /api/sprints routes
sprintsRouter.use("*", async (c, next) => {
  const auth = getAuth(c.env);
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  
  if (!session) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  
  c.set("user", session.user);
  await next();
});

async function verifyProjectMember(db: any, projectId: string, userId: string): Promise<boolean> {
  const member = await db.select().from(schema.projectMembers)
    .where(and(eq(schema.projectMembers.projectId, projectId), eq(schema.projectMembers.userId, userId)))
    .get();
  return !!member;
}

// GET /api/sprints : List all sprints (Roadmap View)
sprintsRouter.get("/", async (c) => {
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

  // Fetch sprints strictly scoped by projectId
  const allSprints = await db
    .select()
    .from(schema.sprints)
    .where(eq(schema.sprints.projectId, projectId))
    .orderBy(desc(schema.sprints.createdAt));
    
  // Fetch tasks assigned to sprints strictly scoped by projectId
  const assignedTasks = await db
    .select()
    .from(schema.tasks)
    .where(and(
      eq(schema.tasks.projectId, projectId),
      eq(schema.tasks.taskType, 'feature')
    ));

  // Nest tasks inside sprints
  const result = allSprints.map(sprint => ({
    ...sprint,
    features: assignedTasks.filter(t => t.sprintId === sprint.id)
  }));
    
  return c.json(result);
});

// GET /api/sprints/:id : Get single sprint
sprintsRouter.get("/:id", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const sprintId = c.req.param("id");
  const projectId = c.req.query("projectId");

  if (!projectId) {
    return c.json({ error: "projectId is required" }, 400);
  }

  const user = c.get("user") as { id: string };
  const isMember = await verifyProjectMember(db, projectId, user.id);
  if (!isMember) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const sprint = await db
    .select()
    .from(schema.sprints)
    .where(and(eq(schema.sprints.id, sprintId), eq(schema.sprints.projectId, projectId)))
    .get();

  if (!sprint) {
    return c.json({ error: "Sprint not found" }, 404);
  }

  return c.json(sprint);
});

// POST /api/sprints : Create a new sprint
sprintsRouter.post("/", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const body = await c.req.json();
  
  if (!body.name || typeof body.name !== "string") {
    return c.json({ error: "Sprint name is required" }, 400);
  }

  const projectId = body.projectId || c.req.query("projectId");
  if (!projectId || typeof projectId !== "string") {
    return c.json({ error: "projectId is required" }, 400);
  }

  const user = c.get("user") as { id: string };
  const isMember = await verifyProjectMember(db, projectId, user.id);
  if (!isMember) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const newId = crypto.randomUUID();

  await db.insert(schema.sprints).values({
    id: newId,
    projectId,
    name: body.name,
    startDate: body.startDate ? new Date(body.startDate) : new Date(),
    endDate: body.endDate ? new Date(body.endDate) : new Date(Date.now() + 14 * 24 * 60 * 60 * 1000), // + 2 weeks default
  });

  const createdSprint = await db
    .select()
    .from(schema.sprints)
    .where(and(eq(schema.sprints.id, newId), eq(schema.sprints.projectId, projectId)))
    .get();

  return c.json(createdSprint, 201);
});

// PATCH /api/sprints/:id : Update a sprint
sprintsRouter.patch("/:id", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const sprintId = c.req.param("id");
  const body = await c.req.json();
  const projectId = body.projectId || c.req.query("projectId");

  if (!projectId) {
    return c.json({ error: "projectId is required" }, 400);
  }

  const user = c.get("user") as { id: string };
  const isMember = await verifyProjectMember(db, projectId, user.id);
  if (!isMember) {
    return c.json({ error: "Forbidden" }, 403);
  }

  const updateData: any = {};
  if (body.name !== undefined) updateData.name = body.name;
  if (body.startDate !== undefined) updateData.startDate = new Date(body.startDate);
  if (body.endDate !== undefined) updateData.endDate = new Date(body.endDate);

  if (Object.keys(updateData).length > 0) {
    await db.update(schema.sprints).set(updateData).where(
      and(eq(schema.sprints.id, sprintId), eq(schema.sprints.projectId, projectId))
    );
  }

  const updatedSprint = await db
    .select()
    .from(schema.sprints)
    .where(and(eq(schema.sprints.id, sprintId), eq(schema.sprints.projectId, projectId)))
    .get();

  return c.json(updatedSprint);
});

// DELETE /api/sprints/:id : Delete a sprint
sprintsRouter.delete("/:id", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const sprintId = c.req.param("id");
  const projectId = c.req.query("projectId");

  if (!projectId) {
    return c.json({ error: "projectId is required" }, 400);
  }

  const user = c.get("user") as { id: string };
  const isMember = await verifyProjectMember(db, projectId, user.id);
  if (!isMember) {
    return c.json({ error: "Forbidden" }, 403);
  }

  await db.delete(schema.sprints).where(
    and(eq(schema.sprints.id, sprintId), eq(schema.sprints.projectId, projectId))
  );

  return c.json({ success: true });
});
