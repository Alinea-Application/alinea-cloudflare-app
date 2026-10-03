import { Server } from "partyserver";
import { Hono } from "hono";
import { getAuth } from "./auth";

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

app.route("/api/features", featuresRouter);
app.route("/api/sprints", sprintsRouter);
app.route("/api/settings", settingsRouter);
app.route("/api/projects", projectsRouter);
app.route("/api/projects/team", teamRouter);
app.route("/api/projects/boards", boardsRouter);

import { routePartykitRequest } from "partyserver";
import { YjsDocument } from "y-partyserver";
import { applyUpdate, encodeStateAsUpdate } from "yjs";

// Our new real-time BoardServer for CRDT state
export class BoardServer extends YjsDocument<any> {
  async onLoad() {
    // Load the document state from the Durable Object's built-in storage
    const state = await this.ctx.storage.get("yjs_state");
    if (state instanceof Uint8Array) {
      applyUpdate(this.document, state);
    }
  }

  async onSave() {
    // Save the document state to the Durable Object's built-in storage
    const state = encodeStateAsUpdate(this.document);
    await this.ctx.storage.put("yjs_state", state);
  }

  async onConnect(conn: any, ctx: any) {
    // We can add auth checks here in the future
    return super.onConnect(conn, ctx);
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
