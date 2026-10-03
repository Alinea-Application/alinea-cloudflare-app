---
trigger: always_on
description: Standard workflow and development steps for Alinea
---

# Feature Implementation Workflow

To ensure efficiency and consistency, always follow this workflow when implementing new features or making significant changes:

1. **Understand & Plan**:
   - Review the feature request against the rules in `architecture.md` and `design.md`.
   - Identify necessary changes across the stack: Database (D1), Backend (Hono), and Frontend (React/Vite).

2. **Database & Backend First**:
   - Update the Drizzle ORM schema (`server/src/db/schema.ts` or similar) if data models change.
   - Remember that `project_id` is mandatory for all workspace entities (Multi-tenancy).
   - Implement the Hono API routes. Ensure responses are properly formatted and errors are handled gracefully.

3. **Frontend Integration**:
   - Create or update React components.
   - **Crucial**: Use Shadcn UI / Radix primitives for all interactive elements (e.g., `<Button>`, `<Input>`, `<Dialog>`). Do not use raw HTML equivalents.
   - Use Tailwind CSS with the **Cyber Slate** design tokens (`bg-surface`, `text-foreground`, `border-border-subtle`, `#4edea3`).

4. **API Communication & State**:
   - Use TanStack Query for server state and Zustand for local client state.
   - Ensure all `fetch()` calls to the API include `credentials: 'include'` and use the `VITE_API_URL` prefix.

5. **Real-time & Edge**:
   - If the feature involves real-time collaboration, integrate with `y-partyserver` (CRDTs).
   - Ensure Cloudflare Durable Object migrations use `new_sqlite_classes` for free tier compatibility.

6. **Verify & Build**:
   - **CRITICAL PRE-PUSH CHECK**: Before committing and pushing code, you MUST always run `npm run build --workspace client` (or equivalent build scripts) to catch TypeScript errors, unused variables, and build regressions. Do not skip this step, to avoid wasting CI/CD compute and time.
