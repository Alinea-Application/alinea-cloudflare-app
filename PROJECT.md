# Project: Alinea End-to-End Personas & AI Quota Platform

## Architecture
- **Frontend**: React 19 + Vite + TypeScript + Tailwind CSS v4 + Shadcn/Radix UI (`@/components/ui/*`).
- **Edge & Real-Time**: Hono on Cloudflare Workers + `partyserver` / `y-partyserver` (Yjs CRDTs over Durable Objects).
- **Database & Validation**: Cloudflare D1 + Drizzle ORM (`server/src/db/schema.ts`) + `valibot` for payload validation (no Zod).
- **Styling**: Cyber Slate WCAG 2.2 AAA semantic tokens (`bg-surface-canvas`, `bg-surface`, `text-foreground`, `text-primary`). No hardcoded colors; no `max-w-*` on main page containers.
- **AI Engine**: Cloudflare Workers AI (`@cf/meta/llama-3-8b-instruct`) with D1 caching and zero-waste tier-based quota metering.

## Code Layout & File Ownership Matrix
- **Wave 0 (Foundation)**:
  - `server/src/db/schema.ts`
  - `server/src/index.ts`
  - `client/src/App.tsx`
  - `server/package.json`
  - `server/tsconfig.json`
- **Wave 1 - Stream 1 (Team & Invites)**:
  - `server/src/lib/email.ts`
  - `server/src/routes/team.ts`
  - `client/src/pages/InviteAccept.tsx`
  - `client/src/pages/Team.tsx`
- **Wave 1 - Stream 2 (Paid Status & AI Quotas)**:
  - `server/src/routes/settings.ts`
  - `client/src/pages/Settings.tsx`
- **Wave 1 - Stream 3 (Feedback & Sofia AI)**:
  - `server/src/schemas/features.ts`
  - `server/src/routes/features.ts`
  - `client/src/components/features/FeatureRequestModal.tsx`
  - `client/src/components/features/FeatureCard.tsx`
  - `client/src/pages/Features.tsx`
  - `client/src/pages/Triage.tsx`
- **Wave 1 - Stream 4 (Sprints & Kanban Traceability)**:
  - `server/src/routes/sprints.ts`
  - `client/src/pages/Board.tsx`
- **Wave 1 - Stream 5 (Analytics & Design Cleanup)**:
  - `server/src/routes/analytics.ts`
  - `client/src/pages/Dashboard.tsx`
  - `client/src/pages/Profile.tsx`
  - `client/src/pages/Login.tsx`

## Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Schema additions & local D1 migration | `token` and `expiresAt` on `projectInvites`; `workspaceAiUsage` table; `tasks` columns (`category`, `priority`, `impact`, `effort`, `userStory`, `tags`, `updatedAt`). Run `db:generate` and local migration apply. | M0 | ORIGINAL_REQUEST § Wave 0 |
| 2 | Server TypeScript configuration | Create `server/tsconfig.json` and add `"check": "tsc --noEmit"` in `server/package.json`. | M0 | ORIGINAL_REQUEST § Wave 0 |
| 3 | Analytics route mount & Invite client route | Mount placeholder `/api/analytics` in `server/src/index.ts`, register `/invite/:token` in `client/src/App.tsx`. | M0 | ORIGINAL_REQUEST § Wave 0 |
| 4 | Team & Invites Flow | Email utility with fallback, UUID token generation with 7-day expiry, token verification and accept endpoints, `InviteAccept.tsx` preview, copy link in `Team.tsx`. | M1-Stream1 | ORIGINAL_REQUEST § Stream 1 |
| 5 | Workspace Plan & AI Quotas | `GET /api/settings/workspace` and `PATCH /api/settings/workspace` for tier switching and daily usage/limit; UI card with tier badges and usage meter in `Settings.tsx`. | M1-Stream2 | ORIGINAL_REQUEST § Stream 2 |
| 6 | 0-Neuron Lexical Duplicate Check & Feature Tagging | Category select (`UI/UX`, `Integration`, `Reporting`, `Security`, `Performance`, `Mobile`), tags, SQLite `LIKE` search in `GET /api/features/search`, live search in `FeatureRequestModal.tsx`. | M1-Stream3 | ORIGINAL_REQUEST § Stream 3 |
| 7 | Sofia AI Story Generation & Triage Flow | Valibot schemas, metered `POST /api/features/:id/generate-story` (free=5, pro=50, enterprise=250/day) with D1 cache & rule engine fallback, Impact/Effort/Priority controls in `Triage.tsx`, tiered vote weighting. | M1-Stream3 | ORIGINAL_REQUEST § Stream 3 |
| 8 | Sprint Scoping & Kanban Traceability Modal | Strict `projectId` scoping on sprints, `Board.tsx` task detail modal with formatted User Story, interactive Acceptance Criteria checklist, badges, and origin requester link. | M1-Stream4 | ORIGINAL_REQUEST § Stream 4 |
| 9 | Analytics Metrics & Design Token Cleanup | `GET /api/analytics/metrics` (US-27 to US-32), live KPI summary/category/status/delivery cards in `Dashboard.tsx`, remove hardcoded colors and `max-w-*` in `Dashboard.tsx`, `Profile.tsx`, `Login.tsx`. | M1-Stream5 | ORIGINAL_REQUEST § Stream 5 |
| 10| Full Verification & Acceptance | Client build, server check, oxlint, playwright tests, wrangler deploy dry-run, end-to-end persona verification. | M2-Final | ORIGINAL_REQUEST § Acceptance |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M0 | Wave 0: Shared Foundation Setup | `schema.ts`, `server/tsconfig.json`, `package.json`, `index.ts`, `App.tsx`, migrations | none | DONE |
| M1-A | Wave 1 - Stream 1 (Team & Invites) | `email.ts`, `routes/team.ts`, `InviteAccept.tsx`, `Team.tsx` | M0 | DONE |
| M1-B | Wave 1 - Stream 2 (Paid Status & AI Quotas) | `routes/settings.ts`, `Settings.tsx` | M0 | DONE |
| M1-C | Wave 1 - Stream 3 (Feedback & Sofia AI) | `schemas/features.ts`, `routes/features.ts`, `FeatureRequestModal.tsx`, `FeatureCard.tsx`, `Features.tsx`, `Triage.tsx` | M0 | DONE |
| M1-D | Wave 1 - Stream 4 (Sprints & Kanban) | `routes/sprints.ts`, `Board.tsx` | M0 | DONE |
| M1-E | Wave 1 - Stream 5 (Analytics & Cleanup) | `routes/analytics.ts`, `Dashboard.tsx`, `Profile.tsx`, `Login.tsx` | M0 | DONE |
| M2 | Wave 2: Final Verification | Automated build, lint, typecheck, playwright, wrangler dry-run | M1-A, M1-B, M1-C, M1-D, M1-E | DONE |

## Interface Contracts
### D1 Database Schema Additions
- `projectInvites`:
  - `token`: `text("token").default('')`
  - `expiresAt`: `integer("expires_at")`
- `workspaceAiUsage`:
  - `id`: `text("id").primaryKey()`
  - `projectId`: `text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" })`
  - `date`: `text("date").notNull()` (format: `YYYY-MM-DD`)
  - `count`: `integer("count").notNull().default(0)`
- `tasks`:
  - `category`: `text("category").default('UI/UX')`
  - `priority`: `text("priority").default('Medium')`
  - `impact`: `integer("impact").default(3)`
  - `effort`: `integer("effort").default(3)`
  - `userStory`: `text("user_story")`
  - `tags`: `text("tags")`
  - `updatedAt`: `integer("updated_at")`

### Routing & Endpoints
- `/invite/:token` in `client/src/App.tsx` -> renders `InviteAccept.tsx`
- `/api/analytics` mounted in `server/src/index.ts` -> routes handled in `server/src/routes/analytics.ts`
- `/api/settings/workspace` -> GET (tier & AI usage), PATCH (update tier)
- `/api/features/search` -> GET (lexical LIKE query against tasks)
- `/api/features/:id/generate-story` -> POST (Workers AI with D1 cache & quota)
- `/api/analytics/metrics` -> GET (feature counts, approval ratios, lead/cycle time, workload, roadmap %)
