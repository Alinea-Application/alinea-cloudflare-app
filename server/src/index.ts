import { Server } from "partyserver";
import { Hono } from "hono";
import { getAuth } from "./auth";

// A basic Hono app for standard HTTP routing
const app = new Hono<{ Bindings: { DB: D1Database } }>();

app.get("/", (c) => c.text("Hello from the Edge Backend API!"));

app.all("/api/auth/*", (c) => {
  const auth = getAuth(c.env);
  return auth.handler(c.req.raw);
});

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
