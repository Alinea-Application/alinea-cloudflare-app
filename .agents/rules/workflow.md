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
   - Use **TanStack Query** (`useQuery`, `useMutation`) for all server state and API interactions, integrated with Sonner for toast notifications on success/error.
   - Use Zustand for local client state.
   - Ensure all `fetch()` calls within queries include `credentials: 'include'` and use the `VITE_API_URL` prefix.

5. **Real-time & Edge**:
   - If the feature involves real-time collaboration, integrate with `y-partyserver` (CRDTs). Ensure client connections merge duplicate state gracefully.
   - Ensure Cloudflare Durable Object migrations use `new_sqlite_classes` for free tier compatibility.

6. **E2E Testing (Playwright)**:
   - For critical workflows, write Playwright E2E tests in the `e2e/` folder.
   - Run tests locally with `npx playwright test` to verify behavior against the local Cloudflare stack.

7. **Verify, Migrate & Push (Husky Hooks)**:
   - Run `npm run build --workspace client` to verify there are no TypeScript or build errors.
   - **Production Migrations**: We DO NOT automate D1 migrations in CI. If you modified the database schema, you must run `npx wrangler d1 migrations apply alinea_db --remote -c server/wrangler.toml` manually to apply changes to production before pushing.
   - When you `git push`, **Husky** will automatically intercept the push and run the Playwright E2E suite locally. The push will only succeed if the tests pass, preventing broken code from hitting Cloudflare and consuming cloud resources.
