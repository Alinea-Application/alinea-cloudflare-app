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
  allowMethods: ["POST", "GET", "OPTIONS", "PUT", "DELETE"],
}));

app.get("/", (c) => c.text("Hello from the Edge Backend API!"));
app.all("/api/auth/*", (c) => {
  const auth = getAuth(c.env);
  return auth.handler(c.req.raw);
});

import { featuresRouter } from "./routes/features";
import { sprintsRouter } from "./routes/sprints";
import { settingsRouter } from "./routes/settings";

app.route("/api/features", featuresRouter);
app.route("/api/sprints", sprintsRouter);
app.route("/api/settings", settingsRouter);

export class MyServer extends Server {
  onConnect(connection: any) {
    console.log("Client connected:", connection.id);
  }
  
  onMessage(connection: any, message: string) {
    // Broadcast the message to all clients
    this.broadcast(message);
  }
}

export default {
  async fetch(request: Request, env: any, ctx: ExecutionContext) {
    return app.fetch(request, env, ctx);
  }
};
