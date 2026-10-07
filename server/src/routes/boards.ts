import { Hono } from "hono";
import { getAuth } from "../auth";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "../db/schema";
import { eq, and, asc } from "drizzle-orm";

export const boardsRouter = new Hono<{ Bindings: { DB: D1Database } }>();

boardsRouter.use("*", async (c, next) => {
  const auth = getAuth(c.env);
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: "Unauthorized" }, 401);
  c.set("user", session.user);
  await next();
});

// Get all boards and their columns for a project
boardsRouter.get('/', async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const projectId = c.req.query('projectId');
  
  if (!projectId) return c.json({ error: 'projectId is required' }, 400);

  const allBoards = await db.select().from(schema.boards).where(eq(schema.boards.projectId, projectId));
  const boardIds = allBoards.map(b => b.id);
  
  let allColumns: any[] = [];
  if (boardIds.length > 0) {
    allColumns = await db.select().from(schema.columns).orderBy(asc(schema.columns.order));
    allColumns = allColumns.filter(c => boardIds.includes(c.boardId));
  }

  const result = [];
  for (const b of allBoards) {
    let boardCols = allColumns.filter(c => c.boardId === b.id).sort((x, y) => x.order - y.order);
    if (boardCols.length === 0) {
      const defaultCols = [
        { id: crypto.randomUUID(), boardId: b.id, name: 'To Do', order: 0, color: 'text-foreground bg-surface border-border' },
        { id: crypto.randomUUID(), boardId, name: 'In Progress', order: 1, color: 'text-primary bg-primary/10 border-primary/20' },
        { id: crypto.randomUUID(), boardId, name: 'Done', order: 2, color: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20' }
      ];
      await db.insert(schema.columns).values(defaultCols);
      boardCols = defaultCols;
    }
    result.push({
      ...b,
      columns: boardCols
    });
  }

  return c.json(result);
});

// Create a new board
boardsRouter.post('/', async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const { projectId, name } = await c.req.json();
  if (!projectId || !name) return c.json({ error: 'projectId and name are required' }, 400);

  const boardId = crypto.randomUUID();
  await db.insert(schema.boards).values({
    id: boardId,
    projectId,
    name
  });

  // Create default columns
  await db.insert(schema.columns).values([
    { id: crypto.randomUUID(), boardId, name: 'To Do', order: 0, color: 'text-foreground bg-surface border-border' },
    { id: crypto.randomUUID(), boardId, name: 'In Progress', order: 1, color: 'text-primary bg-primary/10 border-primary/20' },
    { id: crypto.randomUUID(), boardId, name: 'Done', order: 2, color: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20' }
  ]);

  const newBoard = await db.select().from(schema.boards).where(eq(schema.boards.id, boardId)).get();
  const newCols = await db.select().from(schema.columns).where(eq(schema.columns.boardId, boardId)).orderBy(asc(schema.columns.order));

  return c.json({ ...newBoard, columns: newCols }, 201);
});

// Create a new column
boardsRouter.post('/:boardId/columns', async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const boardId = c.req.param('boardId');
  const { name, color } = await c.req.json();

  if (!name) return c.json({ error: 'name is required' }, 400);

  const existingCols = await db.select().from(schema.columns).where(eq(schema.columns.boardId, boardId));
  const newOrder = existingCols.length > 0 ? Math.max(...existingCols.map(col => col.order)) + 1 : 0;

  const columnId = crypto.randomUUID();
  await db.insert(schema.columns).values({
    id: columnId,
    boardId,
    name,
    order: newOrder,
    color: color || 'text-foreground bg-surface border-border'
  });

  const newColumn = await db.select().from(schema.columns).where(eq(schema.columns.id, columnId)).get();
  return c.json(newColumn, 201);
});

// Update a column
boardsRouter.put('/columns/:columnId', async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const columnId = c.req.param('columnId');
  const { name, color, order } = await c.req.json();

  const updateData: any = {};
  if (name !== undefined) updateData.name = name;
  if (color !== undefined) updateData.color = color;
  if (order !== undefined) updateData.order = order;

  if (Object.keys(updateData).length > 0) {
    await db.update(schema.columns).set(updateData).where(eq(schema.columns.id, columnId));
  }

  const updatedColumn = await db.select().from(schema.columns).where(eq(schema.columns.id, columnId)).get();
  return c.json(updatedColumn);
});

// Bulk reorder columns
boardsRouter.post('/:boardId/columns/reorder', async (c) => {
  const db = drizzle(c.env.DB, { schema });
  // body is array of { id: string, order: number }
  const updates = await c.req.json();
  
  if (!Array.isArray(updates)) return c.json({ error: 'Invalid payload' }, 400);

  // In D1 we can run batch updates but drizzle makes it slightly tricky, 
  // so we just await in a loop or use a transaction.
  for (const update of updates) {
    await db.update(schema.columns).set({ order: update.order }).where(eq(schema.columns.id, update.id));
  }

  return c.json({ success: true });
});

// Delete a column
boardsRouter.delete('/columns/:columnId', async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const columnId = c.req.param('columnId');

  await db.delete(schema.columns).where(eq(schema.columns.id, columnId));
  return c.json({ success: true });
});

// Delete a board
boardsRouter.delete('/:boardId', async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const boardId = c.req.param('boardId');

  // Thanks to { onDelete: 'cascade' } in schema, this will also delete columns and tasks for this board if properly configured
  // Note: tasks reference columns and sprints, not board directly, but columns are cascading!
  // Wait, tasks reference projectId and columnId. If column is deleted, task columnId is set to null (schema: { onDelete: 'set null' }).
  // If we delete a board, its columns are deleted, and its tasks become orphaned in the project backlog. This is standard behavior.
  await db.delete(schema.boards).where(eq(schema.boards.id, boardId));
  return c.json({ success: true });
});
