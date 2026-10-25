---
trigger: always_on
description: Architectural guidelines, tech stack constraints, and multi-tenancy rules for Alinea
---

# Architecture Rules

## 1. Tech Stack & Component Constraints

- **Frontend Core**: React 18+ (SPA) + Vite + TypeScript + Tailwind CSS (v4).
- **UI Components (Strict)**: 
  - **NEVER** write raw HTML `<button>` elements anywhere in feature code. **ALWAYS** import:
    ```tsx
    import { Button } from "@/components/ui/button";
    ```
  - **Inputs & Controls**: Use `@/components/ui/input`, `@/components/ui/select`, and `@/components/ui/textarea`.
  - **Modals & Overlays**: Use Radix/Shadcn primitives (`Dialog`, `Sheet`, `DropdownMenu`, `Popover`). Mobile navigation MUST use `Sheet`.
- **State & Data**:
  - **Server State**: TanStack Query (`useQuery`, `useMutation`).
  - **Client State**: Zustand stores only for ephemeral UI state (e.g., sidebar collapse, active filters).
- **Drag & Drop**: `@hello-pangea/dnd`.
- **Real-Time Synchronization**: `y-partyserver` (Yjs over Cloudflare Durable Objects).
- **Backend & Edge**: Hono running on Cloudflare Workers with `partyserver`.
- **Database & ORM**: Cloudflare D1 with Drizzle ORM.
- **Testing**: Playwright for E2E testing triggered via local Husky pre-push hooks.

---

## 2. Cloudflare Edge & D1 Rules

- **Durable Object Migrations**: In `server/wrangler.toml`, migrations MUST use `new_sqlite_classes` (NEVER `new_classes`) to maintain compatibility with Cloudflare's free tier.
- **D1 Schema Constraints**:
  - Do NOT automate D1 migrations in CI/CD. Apply manually:
    ```bash
    npx wrangler d1 migrations apply alinea_db --remote -c server/wrangler.toml
    ```

---

## 3. Cross-Origin API & Authentication

- **Origin Topology**: Client runs at `alinea.pt` (or `localhost:5173`), API runs at `api.alinea.pt` (or `localhost:8787`).
- **Fetch Discipline**:
  - Every API call MUST pass `credentials: "include"`.
  - Every API call MUST prefix the route with `import.meta.env.VITE_API_URL || ""`.
  - Pattern:
    ```ts
    const res = await fetch(`${import.meta.env.VITE_API_URL}/api/v1/workspaces`, {
      method: "GET",
      credentials: "include",
      headers: { "Content-Type": "application/json" }
    });
    ```
- **Better Auth Social Sign-In**:
  - Because frontend and backend are hosted on separate subdomains, **ALL** social sign-in calls (`authClient.signIn.social` or `authClient.linkSocial`) **MUST explicitly pass `callbackURL`**:
    ```ts
    await authClient.signIn.social({
      provider: "google",
      callbackURL: window.location.href, // MANDATORY: prevents fallback to API root URL
    });
    ```

---

## 4. Multi-Tenancy Scoping (Non-Negotiable)

- **Database Entities**: Every workspace entity (boards, tasks, features, tags, comments) in `server/src/db/schema.ts` **MUST** include a non-nullable `projectId` foreign key:
  ```ts
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" })
  ```
- **Query Scoping**: Every SQL query and Drizzle filter must filter by `projectId`. Cross-tenant data leakage is a critical architectural violation.
- **Subscriptions & Billing**: Managed strictly at the `projectId` (workspace) level, not the individual user level.