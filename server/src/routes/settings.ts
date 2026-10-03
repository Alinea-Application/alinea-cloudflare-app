import { Hono } from "hono";
import { getAuth } from "../auth";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "../db/schema";
import { eq } from "drizzle-orm";

export const settingsRouter = new Hono<{ Bindings: { DB: D1Database } }>();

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
