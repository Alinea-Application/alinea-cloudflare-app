---
trigger: model_decision
description: End-to-end feature implementation sequence and verification commands for Alinea. Load when implementing features or running QA verification.
---

# Feature Implementation Workflow

```text
[1. Scout & Plan] ➔ [2. D1 Schema] ➔ [3. Hono Route] ➔ [4. React + Shadcn UI] ➔ [5. Verifier QA]
```

## 1. Execution Sequence
1. **Database & Schema**: Update `server/src/db/schema.ts` (include `projectId`). Run `npm run db:generate --workspace server` if schema changed.
2. **Backend API**: Add route handlers on modular Hono routers in `server/src/routes/*.ts` (e.g. `featuresRouter.get(...)`). Validate payloads using `valibot` or typed JSON parsing and return structured errors (`c.json({ error: "..." }, status)`).
3. **Frontend UI**: Build components in `client/src/` using `@/components/ui/*` primitives, TanStack Query (`credentials: "include"`), and `sonner` toasts.

## 2. Verification Commands
Run sequentially (via `verifier` subagent or directly for small changes):

```bash
npm run build --workspace client
npm run check --workspace server
npx oxlint
npx playwright test
```

> Husky runs `npx playwright test` automatically on `git push`.
