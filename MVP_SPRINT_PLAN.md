# MVP Sprint Plan & Alignment: Alinea

**Status**: Sprint 3 & Personas Delivered (All 32 User Stories & 4 Personas Fully Aligned)  
**Verification**: 11/11 Playwright Tests Passed, Oxlint Clean, Cloudflare Workers Validated.

---

## 1. Persona Scenarios & Capabilities Delivered

| Persona | Role & Journey | Implemented Capabilities |
| :--- | :--- | :--- |
| **Lucas** | Customer / Requester (Feedback Funnel) | Submit categorized feature requests (`UI/UX`, `Integration`, `Reporting`, `Security`, `Performance`, `Mobile`), real-time **0-neuron D1 lexical duplicate check** (SQLite `LIKE` matching), category filtering pills, and tier-weighted voting. |
| **Sofia** | Product Manager (Triage & AI Story Engine) | Backlog prioritization with Impact (1–5), Effort (1–5), and Priority controls. Metered **Cloudflare Workers AI User Story + Acceptance Criteria generation** (`@cf/meta/llama-3-8b-instruct`) with D1 persistent caching (0 neurons on repeat) and Rule Engine fallback. |
| **Tiago** | Developer / Builder (Kanban & Traceability) | Interactive Kanban Board with dual persistence (instant Yjs CRDT + direct D1 SQLite API). **Task Detail & Traceability Dialog** displaying formatted User Story, interactive Acceptance Criteria checklist, priority badges, and requester link. |
| **Inês** | Scrum Master / Facilitator (Analytics & Delivery) | Live **Software Engineering Analytics Dashboard** (`GET /api/analytics/metrics`) featuring feature counts, approval ratios, lead/cycle times, team workload distribution, and roadmap delivery percentage. |

---

## 2. Foundational & Zero-Waste Architecture

1. **4-Pillar Zero-Waste Workers AI Quota Engine**:
   - **0-Neuron Lexical Search**: Duplicate matching queries SQLite D1 directly (`GET /api/features/search`) without burning Free Tier neurons on keystrokes.
   - **On-Demand Generation**: AI runs exclusively when Sofia clicks "Approve & Generate User Story" in Triage.
   - **Persistent D1 Caching**: Generated stories and criteria are stored in `tasks.user_story` and `tasks.acceptance_criteria`.
   - **Per-Workspace Quota Tracker**: Metered via `workspace_ai_usage` (`free`: 5/day, `pro`: 50/day, `enterprise`: 250/day) with automatic fallback to deterministic Rule Engine when quota is reached or offline.
2. **Team Invitations & Public Acceptance**:
   - Secure UUID tokens with 7-day expiration stored in `project_invites`.
   - Public preview and one-click acceptance route at `/invite/:token` ([InviteAccept.tsx](client/src/pages/InviteAccept.tsx)).
   - Native Cloudflare Email Service binding (`env.EMAIL.send(...)`) with local fallback and 1-click clipboard copy on [Team.tsx](client/src/pages/Team.tsx).
3. **Workspace Tier Management**:
   - Live AI quota meter and plan switcher (`Free`, `Pro`, `Enterprise`) in [Settings.tsx](client/src/pages/Settings.tsx).
4. **Architectural Guardrails & Compliance**:
   - **Multi-Tenancy**: All Drizzle queries across boards, columns, sprints, tasks, and invites strictly filter by `projectId`.
   - **Validation**: Schema validation enforced via `valibot` (`server/src/schemas/features.ts`) with zero Zod imports.
   - **Design Tokens**: Cyber Slate WCAG 2.2 AAA tokens (`bg-surface-canvas`, `bg-surface`, `text-foreground`, `text-primary`); all raw `<button>`, `<input>`, `<select>` replaced with `@/components/ui/*`; removed all `max-w-*` container caps.

---

## 3. Test & Verification Suite

| Suite | Command | Result |
| :--- | :--- | :--- |
| **Playwright E2E** | `npx playwright test` | **11/11 PASS** (e2e/persona_scenarios.spec.ts, board.spec.ts, dashboard.spec.ts, auth.spec.ts, features.spec.ts) |
| **Server Typecheck** | `npm run check --workspace server` | **PASS** (0 errors, `server/tsconfig.json`) |
| **Client Bundler** | `npm run build --workspace client` | **PASS** (2,145 modules built, 0 errors) |
| **Linter** | `npx oxlint` | **PASS** (0 errors across 56 files) |
| **Edge Deployment** | `npx wrangler deploy --dry-run -c server/wrangler.toml` | **PASS** (Durable Objects, D1, Email, and Workers AI verified) |
