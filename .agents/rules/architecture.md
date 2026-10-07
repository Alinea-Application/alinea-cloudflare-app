---
trigger: always_on
description: Architectural guidelines, tech stack constraints, and multi-tenancy rules for Alinea
---

# Architecture Rules

1. **Tech Stack & Component Constraints**:
   - **Frontend**: React (SPA) + Vite + TypeScript + Tailwind CSS.
   - **UI Components**: **Shadcn UI / Radix primitives MUST be used** for all interactive elements. Never use raw HTML `<button>` elements; always import and use `<Button>` from `client/src/components/ui/button.tsx`. Use `Sheet` for mobile navigation elements.
   - **State & Data**: Zustand for client state, TanStack Query for server data fetching/caching and mutations.
   - **Drag & Drop**: `@hello-pangea/dnd`.
   - **Real-Time Collaboration**: `y-partyserver` (Yjs over Cloudflare Durable Objects) for live CRDT synchronization.
   - **Backend**: Hono on Cloudflare Workers with `partyserver`.
   - **Database**: Cloudflare D1 with Drizzle ORM.
   - **Testing**: Playwright for E2E testing, triggered locally via Husky pre-push git hooks.

2. **Cloudflare Deployment & Free Plan Compatibility**:
   - Cloudflare Durable Object migrations in `wrangler.toml` MUST use `new_sqlite_classes` (not `new_classes`) to maintain compatibility with Cloudflare's free plan.

3. **Cross-Origin & Authentication**:
   - Client (`alinea.pt`) communicates with API (`api.alinea.pt`).
   - ALL `fetch()` calls to the API MUST include `credentials: 'include'` and prefix endpoints with `import.meta.env.VITE_API_URL || ''`.
   - **Better Auth Social Sign-In**: Because the frontend and backend are on different domains, calling `authClient.signIn.social` or `authClient.linkSocial` MUST explicitly include a `callbackURL` (e.g., `callbackURL: window.location.href`). Otherwise, Better Auth will default to redirecting the user to the API's root URL after a successful Google/GitHub authentication.

4. **Multi-Tenancy**:
   - All workspace entities (boards, tasks, features) must be scoped by `project_id`.
   - One user account supports multiple projects/workspaces.
   - Billing/subscription state is managed at the project/workspace level.
