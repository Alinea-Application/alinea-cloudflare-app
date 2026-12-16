import { Hono } from "hono";
import { getAuth } from "../auth";
import { drizzle } from "drizzle-orm/d1";
import { and, eq, desc, isNull, count } from "drizzle-orm";
import * as schema from "../db/schema";

export const notificationsRouter = new Hono<{ Bindings: { DB: D1Database }; Variables: { notificationProjectId: string; notificationUserId: string } }>();
notificationsRouter.use("*", async (c, next) => {
  const session = await getAuth(c.env).api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: "Unauthorized" }, 401);
  const projectId = c.req.query("projectId");
  if (!projectId) return c.json({ error: "projectId required" }, 400);
  const db = drizzle(c.env.DB);
  const [member] = await db.select({ id: schema.projectMembers.id }).from(schema.projectMembers)
    .where(and(eq(schema.projectMembers.projectId, projectId), eq(schema.projectMembers.userId, session.user.id)));
  if (!member) return c.json({ error: "Project not found" }, 404);
  c.set("notificationProjectId", projectId);
  c.set("notificationUserId", session.user.id);
  await next();
});

notificationsRouter.get("/", async (c) => {
  const db = drizzle(c.env.DB);
  const n = schema.featureNotifications;
  const scope = and(eq(n.projectId, c.get("notificationProjectId")), eq(n.userId, c.get("notificationUserId")));
  const notifications = await db.select({ id: n.id, taskId: n.taskId, kind: n.kind, message: n.message,
    createdAt: n.createdAt, readAt: n.readAt, title: schema.tasks.title })
    .from(n).innerJoin(schema.tasks, and(eq(schema.tasks.id, n.taskId), eq(schema.tasks.projectId, n.projectId)))
    .where(scope).orderBy(desc(n.createdAt), desc(n.id)).limit(100);
  const [unread] = await db.select({ total: count() }).from(n).where(and(scope, isNull(n.readAt)));
  return c.json({ notifications, unread: unread.total });
});

notificationsRouter.patch("/:id/read", async (c) => {
  const db = drizzle(c.env.DB);
  const n = schema.featureNotifications;
  const [row] = await db.update(n).set({ readAt: new Date() })
    .where(and(eq(n.id, c.req.param("id")), eq(n.projectId, c.get("notificationProjectId")), eq(n.userId, c.get("notificationUserId"))))
    .returning({ id: n.id });
  if (!row) return c.json({ error: "Notification not found" }, 404);
  return c.json({ success: true });
});

notificationsRouter.patch("/read-all", async (c) => {
  const db = drizzle(c.env.DB);
  const n = schema.featureNotifications;
  await db.update(n).set({ readAt: new Date() })
    .where(and(eq(n.projectId, c.get("notificationProjectId")), eq(n.userId, c.get("notificationUserId")), isNull(n.readAt)));
  return c.json({ success: true });
});

notificationsRouter.get("/following", async (c) => {
  const db = drizzle(c.env.DB);
  const f = schema.taskFollowers;
  const following = await db.select({ taskId: f.taskId }).from(f)
    .where(and(eq(f.projectId, c.get("notificationProjectId")), eq(f.userId, c.get("notificationUserId"))));
  return c.json({ following: following.map(row => row.taskId) });
});

notificationsRouter.put("/following/:taskId", async (c) => {
  const db = drizzle(c.env.DB);
  const projectId = c.get("notificationProjectId");
  const userId = c.get("notificationUserId");
  const taskId = c.req.param("taskId");
  const [task] = await db.select({ id: schema.tasks.id }).from(schema.tasks)
    .where(and(eq(schema.tasks.projectId, projectId), eq(schema.tasks.id, taskId), eq(schema.tasks.taskType, "feature")));
  if (!task) return c.json({ error: "Feature not found" }, 404);
  await db.insert(schema.taskFollowers).values({ id: crypto.randomUUID(), projectId, taskId, userId }).onConflictDoNothing();
  return c.json({ following: true });
});

notificationsRouter.delete("/following/:taskId", async (c) => {
  const db = drizzle(c.env.DB);
  const f = schema.taskFollowers;
  await db.delete(f).where(and(eq(f.projectId, c.get("notificationProjectId")), eq(f.userId, c.get("notificationUserId")), eq(f.taskId, c.req.param("taskId"))));
  return c.json({ following: false });
});
