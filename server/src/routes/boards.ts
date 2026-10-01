import { Hono } from "hono";
import { getAuth } from "../auth";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "../db/schema";
import { eq, desc } from "drizzle-orm";

export const boardsRouter = new Hono<{ Bindings: { DB: D1Database, BETTER_AUTH_URL?: string } }>();

// Auth Middleware: Protect all /api/boards routes
boardsRouter.use("*", async (c, next) => {
  const auth = getAuth(c.env);
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  
  if (!session) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  
  c.set("user", session.user);
  await next();
});

// GET /api/boards : List all boards
boardsRouter.get("/", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const allBoards = await db.select().from(schema.boards).orderBy(desc(schema.boards.createdAt));
  return c.json(allBoards);
});

// POST /api/boards : Create a new board
boardsRouter.post("/", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const body = await c.req.json();
  
  if (!body.name || typeof body.name !== "string") {
    return c.json({ error: "Board name is required" }, 400);
  }

  const newId = crypto.randomUUID();
  
  await db.insert(schema.boards).values({
    id: newId,
    name: body.name,
  });

  // Optionally create default columns (Todo, In Progress, Done)
  await db.insert(schema.columns).values([
    { id: crypto.randomUUID(), boardId: newId, name: "To Do", order: 0 },
    { id: crypto.randomUUID(), boardId: newId, name: "In Progress", order: 1 },
    { id: crypto.randomUUID(), boardId: newId, name: "Done", order: 2 },
  ]);

  const createdBoard = await db.select().from(schema.boards).where(eq(schema.boards.id, newId)).get();
  return c.json(createdBoard, 201);
});

// GET /api/boards/:id : Get a single board with columns and tasks
boardsRouter.get("/:id", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const boardId = c.req.param("id");

  const board = await db.select().from(schema.boards).where(eq(schema.boards.id, boardId)).get();
  if (!board) {
    return c.json({ error: "Board not found" }, 404);
  }

  // In a real app we'd use relational queries or JOINs, but for SQLite Edge computing,
  // making a few small parallel queries is extremely fast.
  const boardColumns = await db.select().from(schema.columns).where(eq(schema.columns.boardId, boardId));
  
  // Fetch tasks for these columns
  const columnIds = boardColumns.map(col => col.id);
  let allTasks: any[] = [];
  
  if (columnIds.length > 0) {
    // SQLite doesn't natively support easy arrays in IN clause without some helper, 
    // but Drizzle handles `inArray`. For simplicity here, we can just fetch all and filter,
    // or run a simple query.
    allTasks = await db.select().from(schema.tasks);
    allTasks = allTasks.filter(t => columnIds.includes(t.columnId));
  }

  // Assemble nested structure
  const result = {
    ...board,
    columns: boardColumns.map(col => ({
      ...col,
      tasks: allTasks.filter(t => t.columnId === col.id).sort((a, b) => a.order - b.order)
    })).sort((a, b) => a.order - b.order)
  };

  return c.json(result);
});

// DELETE /api/boards/:id
boardsRouter.delete("/:id", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const boardId = c.req.param("id");

  await db.delete(schema.boards).where(eq(schema.boards.id, boardId));
  return c.json({ success: true });
});
