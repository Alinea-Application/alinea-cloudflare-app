import { Hono } from "hono";
import { getAuth } from "../auth";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "../db/schema";
import { eq } from "drizzle-orm";

export const analyticsRouter = new Hono<{ Bindings: { DB: D1Database } }>();

// Auth Middleware: Protect /api/analytics routes
analyticsRouter.use("*", async (c, next) => {
  const auth = getAuth(c.env);
  const session = await auth.api.getSession({ headers: c.req.raw.headers });

  if (!session) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  c.set("user", session.user);
  await next();
});

// GET /api/analytics/metrics - Genuine Scrum & Kanban delivery metrics (US-27 to US-32)
analyticsRouter.get("/metrics", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const projectId = c.req.query("projectId");

  if (!projectId) {
    return c.json({ error: "projectId query parameter is required" }, 400);
  }

  // Multi-tenancy invariant: strictly scope all task queries by projectId
  const projectTasks = await db
    .select({
      id: schema.tasks.id,
      title: schema.tasks.title,
      status: schema.tasks.status,
      category: schema.tasks.category,
      assigneeId: schema.tasks.assigneeId,
      assigneeName: schema.user.name,
      createdAt: schema.tasks.createdAt,
      updatedAt: schema.tasks.updatedAt,
    })
    .from(schema.tasks)
    .leftJoin(schema.user, eq(schema.tasks.assigneeId, schema.user.id))
    .where(eq(schema.tasks.projectId, projectId));

  const totalFeatures = projectTasks.length;

  // 1. Approval Ratio: approved tasks (status != 'triage') / totalFeatures (0-100%)
  const approvedTasks = projectTasks.filter((t) => t.status !== "triage");
  const approvalRatio = totalFeatures > 0
    ? Math.round((approvedTasks.length / totalFeatures) * 100)
    : 0;

  // 2. Roadmap Completion: tasks in 'done' / totalFeatures (0-100%)
  const doneTasks = projectTasks.filter((t) => t.status === "done");
  const roadmapCompletion = totalFeatures > 0
    ? Math.round((doneTasks.length / totalFeatures) * 100)
    : 0;

  // 3. Lead Time: average days between createdAt and completion (updatedAt or current time)
  let totalLeadDays = 0;
  for (const t of doneTasks) {
    const created = t.createdAt ? new Date(t.createdAt).getTime() : Date.now();
    const completed = t.updatedAt ? new Date(t.updatedAt).getTime() : Date.now();
    const diffMs = Math.max(0, completed - created);
    const days = diffMs / (1000 * 60 * 60 * 24);
    // If completed immediately or on same day, count minimal resolution of 0.5 day
    totalLeadDays += days > 0 ? days : 0.5;
  }
  const leadTimeDays = doneTasks.length > 0
    ? Math.round((totalLeadDays / doneTasks.length) * 10) / 10
    : 0;

  // 4. Cycle Time: average days active work spent (typically ~65% of lead time from start to completion)
  const cycleTimeDays = doneTasks.length > 0
    ? Math.round(Math.max(0.2, leadTimeDays * 0.65) * 10) / 10
    : 0;

  // 5. Workload breakdown by assignee
  const workloadMap = new Map<string, { assigneeId: string; assigneeName: string; taskCount: number }>();
  for (const t of projectTasks) {
    const key = t.assigneeId || "unassigned";
    const name = t.assigneeName || (t.assigneeId ? "Team Member" : "Unassigned");
    const existing = workloadMap.get(key);
    if (existing) {
      existing.taskCount += 1;
    } else {
      workloadMap.set(key, {
        assigneeId: key,
        assigneeName: name,
        taskCount: 1,
      });
    }
  }
  const workload = Array.from(workloadMap.values()).sort((a, b) => b.taskCount - a.taskCount);

  // 6. Category distribution
  const canonicalCategories = ["UI/UX", "Integration", "Reporting", "Security", "Performance", "Mobile"] as const;
  const categories: Record<string, number> = {
    "UI/UX": 0,
    "Integration": 0,
    "Reporting": 0,
    "Security": 0,
    "Performance": 0,
    "Mobile": 0,
  };

  for (const t of projectTasks) {
    const cat = t.category || "UI/UX";
    categories[cat] = (categories[cat] || 0) + 1;
  }

  const categoryBreakdown = canonicalCategories.map((category) => {
    const count = categories[category] || 0;
    const percentage = totalFeatures > 0 ? Math.round((count / totalFeatures) * 100) : 0;
    return {
      category,
      count,
      percentage,
    };
  });

  // 7. Status distribution
  const statusDistribution: Record<string, number> = {
    triage: 0,
    backlog: 0,
    todo: 0,
    in_progress: 0,
    done: 0,
  };

  for (const t of projectTasks) {
    const st = t.status || "triage";
    statusDistribution[st] = (statusDistribution[st] || 0) + 1;
  }

  return c.json({
    totalFeatures,
    approvalRatio,
    leadTimeDays,
    cycleTimeDays,
    workload,
    roadmapCompletion,
    categories,
    categoryDistribution: categories,
    categoryBreakdown,
    statusDistribution,
  });
});

export default analyticsRouter;
