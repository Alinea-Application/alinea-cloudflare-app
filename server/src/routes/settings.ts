import { Hono } from "hono";
import { getAuth } from "../auth";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "../db/schema";
import { eq, and } from "drizzle-orm";
import * as v from "valibot";

export const settingsRouter = new Hono<{ Bindings: { DB: D1Database } }>();

const TIER_LIMITS: Record<string, number> = {
  free: 5,
  pro: 50,
  enterprise: 250,
};

const updateWorkspaceSchema = v.object({
  projectId: v.string([v.minLength(1, "projectId is required")]),
  tier: v.optional(v.picklist(["free", "pro", "enterprise"])),
  dodPreset: v.optional(v.string()),
});

settingsRouter.use("*", async (c, next) => {
  const auth = getAuth(c.env);
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: "Unauthorized" }, 401);
  c.set("user", session.user);
  await next();
});

settingsRouter.get("/", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const user = c.get("user");
  
  let settings = await db.select().from(schema.userSettings).where(eq(schema.userSettings.userId, user.id)).get();
  
  if (!settings) {
    const newId = crypto.randomUUID();
    await db.insert(schema.userSettings).values({
      id: newId,
      userId: user.id,
      theme: "system",
    });
    settings = await db.select().from(schema.userSettings).where(eq(schema.userSettings.id, newId)).get();
  }
  
  return c.json(settings);
});

settingsRouter.post("/", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const user = c.get("user");
  const body = await c.req.json();
  
  const existing = await db.select().from(schema.userSettings).where(eq(schema.userSettings.userId, user.id)).get();
  
  if (existing) {
    await db.update(schema.userSettings).set({ theme: body.theme }).where(eq(schema.userSettings.userId, user.id));
  } else {
    await db.insert(schema.userSettings).values({
      id: crypto.randomUUID(),
      userId: user.id,
      theme: body.theme,
    });
  }
  
  return c.json({ success: true, theme: body.theme });
});

settingsRouter.post("/password", async (c) => {
  const auth = getAuth(c.env);
  const { password } = await c.req.json();
  
  if (!password || password.length < 8) {
    return c.json({ error: "Password must be at least 8 characters" }, 400);
  }

  try {
    await auth.api.setPassword({
      body: { newPassword: password },
      headers: c.req.raw.headers
    });
    return c.json({ success: true, message: "Password set successfully" });
  } catch (error: any) {
    return c.json({ error: error.message || "Failed to set password" }, 400);
  }
});

// GET /api/settings/workspace
settingsRouter.get("/workspace", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  const projectId = c.req.query("projectId");

  if (!projectId) {
    return c.json({ error: "projectId is required" }, 400);
  }

  const project = await db
    .select({
      id: schema.projects.id,
      tier: schema.projects.tier,
      dodPreset: schema.projects.dodPreset,
    })
    .from(schema.projects)
    .where(eq(schema.projects.id, projectId))
    .get();

  if (!project) {
    return c.json({ error: "Project not found" }, 404);
  }

  const today = new Date().toISOString().slice(0, 10);
  const usage = await db
    .select()
    .from(schema.workspaceAiUsage)
    .where(
      and(
        eq(schema.workspaceAiUsage.projectId, projectId),
        eq(schema.workspaceAiUsage.date, today)
      )
    )
    .get();

  const tier = (project.tier as "free" | "pro" | "enterprise") || "free";

  const effectiveTier = (tier || project.tier || "free") as "free" | "pro" | "enterprise";
  const limitForTier = TIER_LIMITS[effectiveTier] ?? 5;

  return c.json({
    tier,
    dodPreset: project.dodPreset || "",
    usageToday: usage?.count || 0,
    limit: limitForTier,
    resetTime: "Midnight UTC",
  });
});

// PATCH /api/settings/workspace
settingsRouter.patch("/workspace", async (c) => {
  const db = drizzle(c.env.DB, { schema });
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON body" }, 400);
  }

  const parsed = v.safeParse(updateWorkspaceSchema, body);
  if (!parsed.success) {
    return c.json(
      {
        error: "Validation error",
        issues: parsed.issues.map((i) => i.message),
      },
      400
    );
  }

  const { projectId, tier, dodPreset } = parsed.output;

  const project = await db
    .select({
      id: schema.projects.id,
      tier: schema.projects.tier,
      dodPreset: schema.projects.dodPreset,
    })
    .from(schema.projects)
    .where(eq(schema.projects.id, projectId))
    .get();

  if (!project) {
    return c.json({ error: "Project not found" }, 404);
  }

  await db
    .update(schema.projects)
    .set({
      ...(tier !== undefined ? { tier } : {}),
      ...(dodPreset !== undefined ? { dodPreset } : {}),
    })
    .where(eq(schema.projects.id, projectId));


  const effectiveTier = (tier || project.tier || "free") as "free" | "pro" | "enterprise";
  const limitForTier = TIER_LIMITS[effectiveTier] ?? 5;

  return c.json({
    success: true,
    tier,
    dodPreset: project.dodPreset || "",
    limit: limitForTier,
  });
});
