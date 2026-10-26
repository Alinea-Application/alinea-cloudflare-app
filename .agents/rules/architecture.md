---
trigger: always_on
description: Core architectural constraints, cross-origin auth, and multi-tenancy patterns for Alinea
---

# Architecture Rules

## 1. Stack & State
- **Frontend**: React 19 + Vite + TypeScript + Tailwind CSS v4 + Shadcn/Radix UI (`@/components/ui/*`).
- **State**: TanStack Query (`useQuery`, `useMutation`) for server state; Zustand only for ephemeral local UI state.
- **Real-Time & Edge**: Hono on Cloudflare Workers + `partyserver` / `y-partyserver` (Yjs CRDTs over Durable Objects).
- **Database & Validation**: Cloudflare D1 + Drizzle ORM (`server/src/db/schema.ts`) + `valibot` for payload validation.

## 2. Cloudflare Edge & D1 Constraints
- **Durable Object Migrations**: `server/wrangler.toml` MUST use `new_sqlite_classes` (never `new_classes`) for Cloudflare free-tier compatibility.
- **D1 Migrations**: Generate with `npm run db:generate --workspace server`. Apply manually via `npx wrangler d1 migrations apply alinea_db --remote -c server/wrangler.toml` (never in CI/CD).

## 3. Cross-Origin API & Better Auth Patterns
Client (`alinea.pt` / `localhost:5173`) and API (`api.alinea.pt` / `localhost:8787`) run on separate origins:

```ts
// Mandatory fetch pattern inside TanStack Query hooks
const res = await fetch(`${import.meta.env.VITE_API_URL || ""}/api/v1/workspaces`, {
  method: "GET",
  credentials: "include",
  headers: { "Content-Type": "application/json" },
});

// Mandatory social sign-in callbackURL
await authClient.signIn.social({
  provider: "google",
  callbackURL: window.location.href,
});
```

## 4. Multi-Tenancy Scoping (Non-Negotiable)
- Every workspace table in `server/src/db/schema.ts` must include:
  ```ts
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" })
  ```
- Every Drizzle query (`select`, `update`, `delete`) must filter by `eq(table.projectId, projectId)`.
- Subscriptions and billing are scoped strictly to `projectId`.
