---
trigger: always_on
description: Standard workflow, terminal gates, and verification steps for Alinea
---

# Feature Implementation Workflow

When building or modifying features in `agy cli`, follow this sequence in order:

```text
[1. Plan & Scope] ➔ [2. DB & Schema] ➔ [3. Hono API] ➔ [4. Frontend & UI] ➔ [5. Self-Audit Checklist] ➔ [6. Build & Test]
```

---

## Step 1: Understand & Plan
- Inspect requirements against `architecture.md` (multi-tenancy, credentials, Better Auth) and `design.md` (WCAG 2.2 AAA tokens, Shadcn primitives).
- Plan the touchpoints: Schema -> Backend Route -> React Query Hook -> UI Component.

## Step 2: Database & Schema (D1 + Drizzle)
- Update `server/src/db/schema.ts` when new tables or fields are introduced.
- **Rule**: Every workspace-scoped table MUST include `projectId: text("project_id").notNull()`.
- Generate migrations:
  ```bash
  npm run db:generate --workspace server
  ```

## Step 3: Backend API (Hono)
- Implement endpoints in `server/src/routes/`.
- Validate all incoming payloads with Zod.
- Ensure all responses return appropriate status codes and errors are handled with structured JSON:
  ```ts
  return c.json({ error: "Unauthorized access" }, 401);
  ```

## Step 4: Frontend Integration (React + Shadcn UI)
- Build or update components in `client/src/`.
- **Component Check**: Verify that **NO raw `<button>` elements** are used. All interactive buttons MUST use:
  ```tsx
  import { Button } from "@/components/ui/button";
  ```
- Use TanStack Query (`useQuery`, `useMutation`) for all server interactions.
- Ensure all queries/mutations include `credentials: "include"` and `import.meta.env.VITE_API_URL`.
- Trigger toast notifications on success/failure using `sonner`.

---

## Step 5: Autonomous Self-Audit Checklist
Before declaring the task complete or creating git commits, `agy` must verify:

1. [ ] **No Raw Buttons**: Are all buttons imported from `@/components/ui/button`?
2. [ ] **Multi-Tenancy**: Does every query/mutation respect `project_id`?
3. [ ] **Authentication**: Do social auth calls include `callbackURL: window.location.href`?
4. [ ] **API Calls**: Does every `fetch()` contain `credentials: 'include'`?
5. [ ] **Color Contrast**: Are color classes using design tokens (`bg-surface`, `text-foreground`, `text-secondary-foreground`), avoiding hardcoded Tailwind shades?
6. [ ] **Responsiveness**: Are high-level containers free of restrictive `max-w-*` caps, with `flex-wrap` applied on toolbars?

---

## Step 6: Automated Verification & Husky Pre-Push

Run the verification commands sequentially:

```bash
# 1. Type check and build client
npm run build --workspace client

# 2. Type check server
npm run check --workspace server

# 3. Run Playwright E2E suite
npx playwright test
```

### Git Push Notice:
Husky intercepts `git push` and executes the Playwright test suite automatically. If tests fail, the push will abort to protect production Cloudflare deployments.