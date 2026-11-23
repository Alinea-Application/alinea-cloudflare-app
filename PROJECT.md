# Project: Alinea Confluence RF & RNF Compliance Platform

## Architecture
- **Frontend**: React 19 + Vite + TypeScript + Tailwind CSS v4 + Shadcn/Radix UI (`@/components/ui/*`).
- **Edge & Real-Time**: Hono on Cloudflare Workers + `partyserver` / `y-partyserver` (Yjs CRDTs over Durable Objects).
- **Database & Validation**: Cloudflare D1 + Drizzle ORM (`server/src/db/schema.ts`) + `valibot` for payload validation (never Zod).
- **Styling**: Cyber Slate WCAG 2.2 AAA semantic tokens (`bg-surface-canvas`, `bg-surface`, `text-foreground`, `text-secondary-foreground`, `text-muted-foreground`). Zero raw HTML `<button>`, `<input>`, or `<select>`. No `max-w-*` on main page containers.
- **AI Engine**: Cloudflare Workers AI with fallback heuristics for transparent AI Priority Suggestion (`RF14`, `RNF30`, `RNF31`, `RNF32`).

## Code Layout & File Ownership Matrix

| Agent / Track | Milestone | Exclusive Backend Files | Exclusive Frontend Files |
| :--- | :--- | :--- | :--- |
| **Foundation Lead** | **M0 (Wave 0)** | `server/src/db/schema.ts`, `server/src/index.ts`, `server/drizzle/*` | `client/src/App.tsx`, `client/src/components/layout/AppShell.tsx` |
| **Track A Worker** | **M1-A (Wave 1)** | `server/src/routes/team.ts`, `server/src/schemas/team.ts` | `client/src/pages/Team.tsx`, `client/src/components/board/TaskAssigneesPicker.tsx` |
| **Track B Worker** | **M1-B (Wave 1)** | `server/src/routes/roadmap.ts`, `server/src/routes/sprints.ts`, `server/src/schemas/roadmap.ts` | `client/src/pages/Roadmap.tsx` |
| **Track C Worker** | **M1-C (Wave 1)** | `server/src/routes/traceability.ts`, `server/src/schemas/traceability.ts` | `client/src/components/board/TaskTraceabilityTabs.tsx`, `client/src/pages/Board.tsx` |
| **Track D Worker** | **M1-D (Wave 1)** | `server/src/routes/features.ts`, `server/src/schemas/features.ts` | `client/src/pages/Triage.tsx`, `client/src/pages/Features.tsx` |
| **Wave 2 Worker** | **M2 (Wave 2)** | `server/src/routes/seed.ts`, `server/scripts/seed-faker.ts` | `e2e/rnf_compliance.spec.ts`, `e2e/persona_scenarios.spec.ts` |

## Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Wave 0 Schema & Route Foundation | Add `workTeams`, `workTeamMembers`, `taskUserAssignees`, `taskTeamAssignees`, `products`, `productReleases`, `milestones`, `taskDependencies`, `taskVersions`, `taskComments`. Drop `assigneeId`, add `productId`, `releaseId`, `milestoneId`, `aiPriorityReason` to `tasks`. Apply local D1 migration. Mount routes in `server/src/index.ts`. Register `/:slug/roadmap` in `App.tsx` and `AppShell.tsx`. | M0 | ORIGINAL_REQUEST § Wave 0 |
| 2 | Work Teams & Multi-Assignees | Create/manage named Work Teams (squads) with workspace members. Assign feature/task to single person, multiple people, work team, multiple work teams, or both simultaneously via `task_user_assignees` and `task_team_assignees`. | M1-A | ORIGINAL_REQUEST § R1 (RF18, RF37) |
| 3 | Multi-Product Releases & Milestones | Support multiple Products per workspace, each with versioned Product Releases (`v1.0.0`, etc.) and Milestones. Associate features to specific product versions. | M1-B | ORIGINAL_REQUEST § R2 (RF23, RF24) |
| 4 | Chronological Roadmap & Live Progress | Visualize chronological product roadmap timeline with live completion progress bars across sprints, releases, and milestones. | M1-B | ORIGINAL_REQUEST § R2 (RF21, RF26) |
| 5 | Sprint Backlog Planning | Assign/unassign features from Product Backlog into Sprint Backlogs on the Roadmap page. | M1-B | ORIGINAL_REQUEST § R2 (RF16) |
| 6 | Feature Dependencies (Blocks / Blocked By) | Define, visualize, and validate `blocks` / `blocked_by` dependencies between features with cycle detection. | M1-B | ORIGINAL_REQUEST § R2 (RF25) |
| 7 | Feature Version History & Restoration | Immutable version history snapshots (`task_versions`) on feature create/update. Inspect version diffs and restore previous revisions in UI. | M1-C | ORIGINAL_REQUEST § R3 (RF03, RNF10, RNF27) |
| 8 | End-to-End Traceability Matrix | Unified view linking Requester -> Feature Request -> AI User Story & Acceptance Criteria -> Product Release -> Sprint -> Assignees -> Dependencies. | M1-C | ORIGINAL_REQUEST § R3 (RF32, RNF26) |
| 9 | Threaded Comments & @Mentions | Feature comments with nested replies (`parentId` hierarchy) and `@user` mention parsing/highlighting. | M1-C | ORIGINAL_REQUEST § R3 (RF33, RF34, RF35) |
| 10| AI Priority Suggestion with Human Review | `POST /api/features/:id/suggest-priority` recommending Priority, Impact, Effort, and rationale. Clear AI badge (`RNF30`), explicit human confirmation before persisting (`RNF31`), and graceful offline fallback (`RNF32`). | M1-D | ORIGINAL_REQUEST § R4 (RF14, RNF30-32) |
| 11| Realistic @faker-js/faker Data Seeder | Deterministic seed endpoint (`/api/seed/realistic`) and script populating multi-user, multi-team, multi-product, releases, milestones, dependencies, and high-volume features in D1 SQLite. | M2 | ORIGINAL_REQUEST § R5 (RNF01-05) |
| 12| Categorized Playwright E2E Suite | Playwright E2E suite (`e2e/rnf_compliance.spec.ts`) categorized by Desempenho (RNF01-05), Segurança (RNF06-11), Usabilidade/Acessibilidade (RNF12-15), IA (RNF30-32), and Integridade/Rastreabilidade (RNF26-29 + RFs). | M2 | ORIGINAL_REQUEST § R5 |
| 13| Full Build, Typecheck, Lint & E2E Acceptance | `npm run build --workspace client`, `npm run check --workspace server`, `npx oxlint`, and passing Playwright suites (`persona_scenarios.spec.ts`, `rnf_compliance.spec.ts`). Zero raw HTML buttons/inputs/selects. | M3 | ORIGINAL_REQUEST § Acceptance Criteria |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M0 | Wave 0: Foundation Schema & Route Spine | `schema.ts`, local D1 migrations, `index.ts`, `App.tsx`, `AppShell.tsx`, `playwright.config.ts` | none | DONE |
| M1-A | Wave 1: Track A (Work Teams & Multi-Assignees) | `schemas/team.ts`, `routes/team.ts`, `Team.tsx`, `TaskAssigneesPicker.tsx` | M0 | DONE |
| M1-B | Wave 1: Track B (Roadmap, Releases, Dependencies) | `schemas/roadmap.ts`, `routes/roadmap.ts`, `routes/sprints.ts`, `Roadmap.tsx` | M0 | DONE |
| M1-C | Wave 1: Track C (Versions, Traceability, Comments) | `schemas/traceability.ts`, `routes/traceability.ts`, `TaskTraceabilityTabs.tsx`, `Board.tsx` | M0 | DONE |
| M1-D | Wave 1: Track D (AI Priority Suggester & Triage) | `schemas/features.ts`, `routes/features.ts`, `Triage.tsx`, `Features.tsx` | M0 | DONE |
| M2 | Wave 2: Seeder & Categorized E2E Suite | `routes/seed.ts`, `scripts/seed-faker.ts`, `e2e/rnf_compliance.spec.ts` | M1-A, M1-B, M1-C, M1-D | DONE |
| M3 | Final Verification & Audit Gate | Client build, server typecheck, oxlint, full Playwright E2E pass, Forensic Audit | M2 | DONE |

## Interface Contracts
### D1 Database Schema Additions
- `workTeams`: `id`, `projectId` (FK projects, cascade), `name`, `description`, `color`, `createdAt`
- `workTeamMembers`: `id`, `projectId`, `teamId` (FK workTeams, cascade), `userId` (FK user, cascade), `createdAt`
- `taskUserAssignees`: `id`, `projectId`, `taskId` (FK tasks, cascade), `userId` (FK user, cascade), `assignedAt`
- `taskTeamAssignees`: `id`, `projectId`, `taskId` (FK tasks, cascade), `teamId` (FK workTeams, cascade), `assignedAt`
- `products`: `id`, `projectId`, `name`, `key`, `description`, `createdAt`
- `productReleases`: `id`, `projectId`, `productId` (FK products, cascade), `version`, `name`, `status`, `releaseDate`, `notes`, `createdAt`
- `milestones`: `id`, `projectId`, `productId` (FK products, set null), `title`, `description`, `targetDate`, `status`, `createdAt`
- `taskDependencies`: `id`, `projectId`, `taskId` (FK tasks, cascade), `dependsOnTaskId` (FK tasks, cascade), `dependencyType`, `createdAt`
- `taskVersions`: `id`, `projectId`, `taskId` (FK tasks, cascade), `versionNumber`, `changedBy` (FK user, set null), `changeSummary`, `snapshot`, `createdAt`
- `taskComments`: `id`, `projectId`, `taskId` (FK tasks, cascade), `userId` (FK user, cascade), `parentId` (self-ref), `content`, `mentions`, `createdAt`, `updatedAt`
- `tasks` column additions: `productId`, `releaseId`, `milestoneId`, `aiPriorityReason`

### API Endpoints
- Team:
  - `GET /api/projects/team/:projectId/groups`
  - `POST /api/projects/team/:projectId/groups`
  - `DELETE /api/projects/team/:projectId/groups/:teamId`
  - `POST /api/projects/team/:projectId/groups/:teamId/members`
  - `PUT /api/projects/team/:projectId/tasks/:taskId/assignees`
- Roadmap:
  - `GET /api/roadmap?projectId=...`
  - `POST /api/roadmap/products` & `DELETE /api/roadmap/products/:id`
  - `POST /api/roadmap/releases` & `PATCH /api/roadmap/releases/:id`
  - `POST /api/roadmap/milestones` & `PATCH /api/roadmap/milestones/:id`
  - `POST /api/roadmap/dependencies` & `DELETE /api/roadmap/dependencies/:id`
  - `POST /api/roadmap/sprint-backlog`
- Traceability:
  - `GET /api/traceability/:taskId?projectId=...`
  - `POST /api/traceability/:taskId/versions`
  - `POST /api/traceability/:taskId/comments`
  - `DELETE /api/traceability/:taskId/comments/:commentId`
- AI Priority Suggestion:
  - `POST /api/features/:id/suggest-priority`
- Realistic Seeder:
  - `POST /api/seed/realistic`
