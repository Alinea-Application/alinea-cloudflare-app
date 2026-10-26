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

const CANONICAL_COLUMNS = [
  { name: 'Planned', order: 0, color: 'text-foreground bg-surface border-border' },
  { name: 'In Progress', order: 1, color: 'text-primary bg-primary/10 border-primary/20' },
  { name: 'In Review', order: 2, color: 'text-purple-600 bg-purple-500/10 border-purple-500/20' },
  { name: 'Done', order: 3, color: 'text-emerald-600 bg-emerald-500/10 border-emerald-500/20' }
];

async function verifyProjectMember(db: any, projectId: string, userId: string) {
  const member = await db.select().from(schema.projectMembers)
    .where(and(eq(schema.projectMembers.projectId, projectId), eq(schema.projectMembers.userId, userId)))
    .get();
  return !!member;
}

// Get all boards and their columns for a project (ensures single canonical board with 4 columns)
boardsRouter.get('/', async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const projectId = c.req.query('projectId');
  
  if (!projectId) return c.json({ error: 'projectId is required' }, 400);

  const user = c.get("user") as { id: string };
  const isMember = await verifyProjectMember(db, projectId, user.id);
  if (!isMember) return c.json({ error: "Forbidden" }, 403);

  let allBoards = await db.select().from(schema.boards).where(eq(schema.boards.projectId, projectId));
  
  // If no board exists for this project, auto-create the canonical Product Board
  if (allBoards.length === 0) {
    const canonicalBoardId = crypto.randomUUID();
    await db.insert(schema.boards).values({
      id: canonicalBoardId,
      projectId,
      name: 'Product Board'
    });
    
    const initialCols = CANONICAL_COLUMNS.map(col => ({
      id: crypto.randomUUID(),
      boardId: canonicalBoardId,
      name: col.name,
      order: col.order,
      color: col.color,
    }));
    await db.insert(schema.columns).values(initialCols);

    const createdBoard = await db.select().from(schema.boards).where(eq(schema.boards.id, canonicalBoardId)).get();
    return c.json([{ ...createdBoard, columns: initialCols }]);
  }

  const boardIds = allBoards.map(b => b.id);
  let allColumns = await db.select().from(schema.columns).orderBy(asc(schema.columns.order));
  allColumns = allColumns.filter(c => boardIds.includes(c.boardId));

  const result = [];
  for (const b of allBoards) {
    let boardCols = allColumns.filter(c => c.boardId === b.id).sort((x, y) => x.order - y.order);
    if (boardCols.length === 0) {
      const defaultCols = CANONICAL_COLUMNS.map(col => ({
        id: crypto.randomUUID(),
        boardId: b.id,
        name: col.name,
        order: col.order,
        color: col.color,
      }));
      await db.insert(schema.columns).values(defaultCols);
      boardCols = defaultCols;
    } else {
      // Normalize any older "To Do" or "Backlog" column to "Planned"
      const todoCol = boardCols.find(col => col.name === 'To Do' || col.name === 'Backlog');
      if (todoCol) {
        await db.update(schema.columns).set({ name: 'Planned' }).where(eq(schema.columns.id, todoCol.id));
        todoCol.name = 'Planned';
      }
      // Ensure In Review column exists
      const hasReview = boardCols.some(col => col.name === 'In Review');
      if (!hasReview) {
        const reviewCol = {
          id: crypto.randomUUID(),
          boardId: b.id,
          name: 'In Review',
          order: 2,
          color: 'text-purple-600 bg-purple-500/10 border-purple-500/20'
        };
        await db.insert(schema.columns).values(reviewCol);
        boardCols.push(reviewCol);
        boardCols.sort((x, y) => x.order - y.order);
      }
    }
    result.push({
      ...b,
      columns: boardCols
    });
  }

  return c.json(result);
});

// Create a board (or return existing canonical board)
boardsRouter.post('/', async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const { projectId, name } = await c.req.json();
  if (!projectId) return c.json({ error: 'projectId is required' }, 400);

  const user = c.get("user") as { id: string };
  const isMember = await verifyProjectMember(db, projectId, user.id);
  if (!isMember) return c.json({ error: "Forbidden" }, 403);

  // Return existing canonical board if already created
  const existingBoard = await db.select().from(schema.boards).where(eq(schema.boards.projectId, projectId)).limit(1).get();
  if (existingBoard) {
    const existingCols = await db.select().from(schema.columns).where(eq(schema.columns.boardId, existingBoard.id)).orderBy(asc(schema.columns.order));
    return c.json({ ...existingBoard, columns: existingCols }, 200);
  }

  const boardId = crypto.randomUUID();
  await db.insert(schema.boards).values({
    id: boardId,
    projectId,
    name: name || 'Product Board'
  });

  // Create default 4 canonical columns
  const initialCols = CANONICAL_COLUMNS.map(col => ({
    id: crypto.randomUUID(),
    boardId,
    name: col.name,
    order: col.order,
    color: col.color,
  }));
  await db.insert(schema.columns).values(initialCols);

  const newBoard = await db.select().from(schema.boards).where(eq(schema.boards.id, boardId)).get();
  return c.json({ ...newBoard, columns: initialCols }, 201);
});

// Create a new column (Deprecated: canonical 4 columns are standard)
boardsRouter.post('/:boardId/columns', async (c) => {
  return c.json({ error: "Adding custom columns is deprecated. Use the canonical 4-stage workflow (Backlog, In Progress, In Review, Done)." }, 400);
});

// Update a column
boardsRouter.put('/columns/:columnId', async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const columnId = c.req.param('columnId');
  const { name, color, order } = await c.req.json();

  const column = await db.select().from(schema.columns).where(eq(schema.columns.id, columnId)).get();
  if (!column) return c.json({ error: "Column not found" }, 404);

  const board = await db.select().from(schema.boards).where(eq(schema.boards.id, column.boardId)).get();
  if (!board) return c.json({ error: "Board not found" }, 404);

  const user = c.get("user") as { id: string };
  const isMember = await verifyProjectMember(db, board.projectId, user.id);
  if (!isMember) return c.json({ error: "Forbidden" }, 403);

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
  const boardId = c.req.param('boardId');
  // body is array of { id: string, order: number }
  const updates = await c.req.json();
  
  if (!Array.isArray(updates)) return c.json({ error: 'Invalid payload' }, 400);

  const board = await db.select().from(schema.boards).where(eq(schema.boards.id, boardId)).get();
  if (!board) return c.json({ error: "Board not found" }, 404);

  const user = c.get("user") as { id: string };
  const isMember = await verifyProjectMember(db, board.projectId, user.id);
  if (!isMember) return c.json({ error: "Forbidden" }, 403);

  for (const update of updates) {
    await db.update(schema.columns)
      .set({ order: update.order })
      .where(and(eq(schema.columns.id, update.id), eq(schema.columns.boardId, boardId)));
  }

  return c.json({ success: true });
});

// Delete a column (Blocked: canonical columns are permanent)
boardsRouter.delete('/columns/:columnId', async (c) => {
  return c.json({ error: "Standard workflow columns cannot be deleted." }, 403);
});

// Delete a board (Blocked: canonical board is permanent)
boardsRouter.delete('/:boardId', async (c) => {
  return c.json({ error: "The canonical Product Board is permanent and cannot be deleted." }, 403);
});

// Move a task to a column and sync lifecycle status
boardsRouter.patch('/tasks/:taskId/move', async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const taskId = c.req.param('taskId');
  const { columnId, order, projectId } = await c.req.json();

  if (!projectId) return c.json({ error: 'projectId is required' }, 400);

  const user = c.get("user") as { id: string };
  const isMember = await verifyProjectMember(db, projectId, user.id);
  if (!isMember) return c.json({ error: "Forbidden" }, 403);

  const task = await db.select().from(schema.tasks)
    .where(and(eq(schema.tasks.id, taskId), eq(schema.tasks.projectId, projectId)))
    .get();

  if (task) {
    let nextStatus = task.status;
    if (columnId) {
      const col = await db.select().from(schema.columns).where(eq(schema.columns.id, columnId)).get();
      if (col) {
        const colName = col.name.toLowerCase();
        if (colName.includes('done') || colName.includes('released')) {
          nextStatus = 'Released';
        } else if (colName.includes('under review')) {
          nextStatus = 'Under Review';
        } else if (colName.includes('in review') || colName.includes('review')) {
          nextStatus = 'In Review';
        } else if (colName.includes('progress')) {
          nextStatus = 'In Progress';
        } else if (
          colName.includes('unprocessed') ||
          colName.includes('todo') ||
          colName.includes('to do') ||
          colName.includes('backlog') ||
          colName.includes('planned')
        ) {
          nextStatus = 'Planned';
        }
      }
    }

    await db.update(schema.tasks)
      .set({
        columnId: columnId || null,
        order: typeof order === 'number' ? order : 0,
        status: nextStatus,
        updatedAt: new Date(),
      })
      .where(and(eq(schema.tasks.id, taskId), eq(schema.tasks.projectId, projectId)));
  }

  return c.json({ success: true });
});
