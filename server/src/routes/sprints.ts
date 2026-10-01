import { Hono } from "hono";
import { getAuth } from "../auth";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "../db/schema";
import { eq, desc } from "drizzle-orm";

export const sprintsRouter = new Hono<{ Bindings: { DB: D1Database } }>();

// Auth Middleware: Protect /api/sprints routes
sprintsRouter.use("*", async (c, next) => {
  const auth = getAuth(c.env);
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  
  if (!session) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  
  await next();
});

// GET /api/sprints : List all sprints (Roadmap View)
sprintsRouter.get("/", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  
  // Fetch sprints
  const allSprints = await db
    .select()
    .from(schema.sprints)
    .orderBy(desc(schema.sprints.createdAt));
    
  // Fetch tasks assigned to sprints
  const assignedTasks = await db
    .select()
    .from(schema.tasks)
    .where(eq(schema.tasks.taskType, 'feature'));

  // Nest tasks inside sprints
  const result = allSprints.map(sprint => ({
    ...sprint,
    features: assignedTasks.filter(t => t.sprintId === sprint.id)
  }));
    
  return c.json(result);
});

// POST /api/sprints : Create a new sprint
sprintsRouter.post("/", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const body = await c.req.json();
  
  if (!body.name) {
    return c.json({ error: "Sprint name is required" }, 400);
  }

  const newId = crypto.randomUUID();

  await db.insert(schema.sprints).values({
    id: newId,
    name: body.name,
    startDate: body.startDate ? new Date(body.startDate) : new Date(),
    endDate: body.endDate ? new Date(body.endDate) : new Date(Date.now() + 14 * 24 * 60 * 60 * 1000), // + 2 weeks default
  });

  const createdSprint = await db.select().from(schema.sprints).where(eq(schema.sprints.id, newId)).get();
  return c.json(createdSprint, 201);
});
