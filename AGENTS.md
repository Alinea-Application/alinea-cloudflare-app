# AGENTS.md — Repository Instructions for Antigravity

This repository uses the **Cyber Slate** design system and a **Serverless SPA + Cloudflare Edge** architecture for **Alinea** (collaborative PM/feature triage app).

## Key Rules & Guidelines

1. **Architecture & Components**:
   - **Frontend**: React + Vite + TypeScript.
   - **UI Primitives**: **Shadcn UI / Radix primitives** MUST be used for all interactive components. Do not use native `<button>` or `<input>` elements. Use Shadcn `Sheet` for mobile navigation.
   - **State Management**: Zustand for client state, **TanStack Query** (`useQuery`, `useMutation`) for all HTTP data fetching and server state.
   - **Real-Time Sync**: `y-partyserver` (CRDTs over Cloudflare Durable Objects).
   - **Backend & Database**: Hono on Workers + Cloudflare D1 + Drizzle ORM.
   - **Cloudflare DO**: Must use `new_sqlite_classes` for free tier compatibility.

2. **API & Authentication**:
   - All HTTP requests MUST use TanStack Query. Inside the query functions, `fetch()` calls MUST include `credentials: 'include'` for cross-origin cookie sharing.
   - Prefix API routes with `import.meta.env.VITE_API_URL || ''`.
   - Errors and successful mutations should integrate with Sonner toasts (`toast.success`, `toast.error`).

3. **Testing & QA**:
   - **Playwright E2E**: End-to-end tests are written in Playwright.
   - **Git Hooks**: Tests are automatically run via Husky on `pre-push`. Do not bypass hooks unless explicitly requested.

4. **Design System (Cyber Slate)**:
   - Primary Accent: Emerald (`#4edea3` / `#059669`).
   - Surfaces: Slate dark/light surface tokens (`bg-surface`, `text-foreground`, `border-border-subtle`).
   - Layout: Ensure responsive design. Do not hardcode max-widths (`max-w-*`) on main page containers so they can utilize the full width of the screen. Use `flex-wrap` where necessary for mobile robustness.
   - Typography: Inter (body/headers), JetBrains Mono (`font-mono` for code/telemetry).

5. **Multi-Tenancy**:
   - All workspace entities are scoped by `project_id`.

> Note: Detailed instructions for Architecture, Design, and Workflow are stored in `.agents/rules/` and are automatically loaded to maximize agent efficiency.
