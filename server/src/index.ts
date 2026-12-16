import { Hono } from "hono";
import { getAuth } from "./auth";

declare module "hono" {
  interface ContextVariableMap {
    user: any;
  }
}

import { cors } from "hono/cors";

// A basic Hono app for standard HTTP routing
const app = new Hono<{ Bindings: { DB: D1Database } }>();

app.use("/api/*", cors({
  origin: (origin) => {
    if (!origin) return "*";
    return origin;
  },
  credentials: true,
  allowHeaders: ["Content-Type", "Authorization"],
  allowMethods: ["POST", "GET", "OPTIONS", "PUT", "DELETE", "PATCH"],
}));

app.get("/", (c) => c.text("Hello from the Edge Backend API!"));

app.get("/api/auth-providers", (c) => {
  return c.json({
    github: !!(c.env as any).GITHUB_CLIENT_ID,
    google: !!(c.env as any).GOOGLE_CLIENT_ID,
  });
});

app.all("/api/auth/*", (c) => {
  const auth = getAuth(c.env);
  return auth.handler(c.req.raw);
});

import { featuresRouter } from "./routes/features";
import { sprintsRouter } from "./routes/sprints";
import { settingsRouter } from "./routes/settings";
import { projectsRouter } from "./routes/projects";
import { teamRouter } from "./routes/team";
import { boardsRouter } from "./routes/boards";
import { analyticsRouter } from "./routes/analytics";
import { billingRouter } from "./routes/billing";
import { roadmapRouter } from "./routes/roadmap";
import { traceabilityRouter } from "./routes/traceability";
import { notificationsRouter } from "./routes/notifications";
import { seedRouter } from "./routes/seed";

app.route("/api/features", featuresRouter);
app.route("/api/sprints", sprintsRouter);
app.route("/api/settings", settingsRouter);
app.route("/api/billing", billingRouter);
app.route("/api/team", teamRouter);
app.route("/api/projects/team", teamRouter);
app.route("/api/projects/boards", boardsRouter);
app.route("/api/projects", projectsRouter);
app.route("/api/analytics", analyticsRouter);
app.route("/api/roadmap", roadmapRouter);
app.route("/api/traceability", traceabilityRouter);
app.route("/api/seed", seedRouter);
app.route("/api/notifications", notificationsRouter);

app.onError((err, c) => {
  console.error("[Hono Edge Error]:", err);
  return c.json({ error: err.message || "Internal Server Error" }, 500);
});

app.notFound((c) => {
  return c.json({ error: "Endpoint not found" }, 404);
});


import { routePartykitRequest } from "partyserver";
import { YjsDocument } from "y-partyserver";
import { applyUpdate, encodeStateAsUpdate } from "yjs";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./db/schema";
import { eq, asc } from "drizzle-orm";


// Our real-time BoardServer for CRDT state
export class BoardServer extends YjsDocument<any> {
  async onLoad() {
    // Load the document state from the Durable Object's built-in storage.
    // Note: this.name cannot be accessed in onLoad because it runs in the constructor
    // before routePartykitRequest calls setName.
    const state = await this.ctx.storage.get("yjs_state");
    if (state instanceof Uint8Array) {
      applyUpdate(this.document, state);
    }
  }

  async onConnect(conn: any, ctx: any) {
    try {
      const yCols = this.document.getArray('columns');
      const rawCols = yCols.toJSON() as any[];
      const validCols = rawCols.filter(c => c && c.id && typeof c.name === 'string');

      // If yCols is empty or has corrupted entries (missing id or name), seed from D1
      if (validCols.length === 0 || rawCols.length !== validCols.length) {
        const boardId = this.name.replace('board-', '');
        const db = drizzle(this.env.DB, { schema });
        let cols = await db.select().from(schema.columns).where(eq(schema.columns.boardId, boardId)).orderBy(asc(schema.columns.order));
        
        if (cols.length === 0) {
          // If DB also has no columns, seed default columns
          cols = [
            { id: crypto.randomUUID(), boardId, name: 'Planned', order: 0, color: 'text-foreground bg-surface border-border' },
            { id: crypto.randomUUID(), boardId, name: 'In Progress', order: 1, color: 'text-primary bg-primary/10 border-primary/20' },
            { id: crypto.randomUUID(), boardId, name: 'In Review', order: 2, color: 'text-purple-600 bg-purple-500/10 border-purple-500/20' },
            { id: crypto.randomUUID(), boardId, name: 'Done', order: 3, color: 'text-emerald-600 bg-emerald-500/10 border-emerald-500/20' }
          ];
          await db.insert(schema.columns).values(cols);
        }

        this.document.transact(() => {
          if (yCols.length > 0) {
            yCols.delete(0, yCols.length);
          }
          yCols.insert(0, cols);
        });
        const newState = encodeStateAsUpdate(this.document);
        await this.ctx.storage.put("yjs_state", newState);
      }
    } catch (err) {
      console.error("Error seeding columns in onConnect:", err);
    }

    return super.onConnect(conn, ctx);
  }

  async onSave() {
    try {
      // Save the document state to the Durable Object's built-in storage
      const state = encodeStateAsUpdate(this.document);
      await this.ctx.storage.put("yjs_state", state);
      
      const boardId = this.name.replace('board-', '');
      const db = drizzle(this.env.DB, { schema });
      const rawCols = this.document.getArray('columns').toJSON() as any[];
      const yCols = rawCols.filter(c => c && c.id && typeof c.name === 'string');
      
      // Sync valid columns to D1 database
      for (const col of yCols) {
        const existing = await db.select().from(schema.columns).where(eq(schema.columns.id, col.id)).get();
        if (existing) {
          await db.update(schema.columns).set({
            name: col.name,
            order: col.order,
            color: col.color || 'text-foreground bg-surface border-border'
          }).where(eq(schema.columns.id, col.id));
        } else {
          await db.insert(schema.columns).values({
            id: col.id,
            boardId: boardId,
            name: col.name,
            order: col.order,
            color: col.color || 'text-foreground bg-surface border-border'
          });
        }
      }
      
      // Delete any columns in DB that are no longer in Yjs (only if yCols is non-empty)
      if (yCols.length > 0) {
        const dbCols = await db.select().from(schema.columns).where(eq(schema.columns.boardId, boardId));
        for (const dbCol of dbCols) {
          if (!yCols.find((c: any) => c.id === dbCol.id)) {
            await db.delete(schema.columns).where(eq(schema.columns.id, dbCol.id));
          }
        }
      }
    } catch (err) {
      console.error("Error in onSave:", err);
    }
  }
}

export default {
  async fetch(request: Request, env: any, ctx: ExecutionContext) {
    // 1. Intercept partyserver WebSocket requests (e.g. /parties/board/:id)
    // Filter out primitive env vars (like strings) to prevent routePartykitRequest from crashing
    // when checking 'idFromName' in them.
    const filteredEnv = Object.fromEntries(
      Object.entries(env).filter(([_, v]) => typeof v === 'object' && v !== null)
    );
    const partyRes = await routePartykitRequest(request, filteredEnv);
    if (partyRes) {
      return partyRes;
    }
    
    // 2. Fallback to standard Hono REST API routing
    return app.fetch(request, env, ctx);
  }
};
