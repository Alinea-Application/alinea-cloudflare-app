# AGENTS.md — Repository Instructions for Antigravity

This repository uses the **Cyber Slate** design system and a **Serverless SPA + Cloudflare Edge** architecture for **Alinea** (collaborative PM/feature triage app).

## Key Rules & Guidelines

1. **Architecture & Components**:
   - **Frontend**: React + Vite + TypeScript.
   - **UI Primitives**: **Shadcn UI / Radix primitives** MUST be used for all interactive components. Do not use native `<button>` or `<input>` elements.
   - **Real-Time Sync**: `y-partyserver` (CRDTs over Cloudflare Durable Objects).
   - **Backend & Database**: Hono on Workers + Cloudflare D1 + Drizzle ORM.
   - **Cloudflare DO**: Must use `new_sqlite_classes` for free tier compatibility.

2. **API & Authentication**:
   - All `fetch()` calls MUST include `credentials: 'include'` for cross-origin cookie sharing.
   - Prefix API routes with `import.meta.env.VITE_API_URL || ''`.

3. **Design System (Cyber Slate)**:
   - Primary Accent: Emerald (`#4edea3` / `#059669`).
   - Surfaces: Slate dark/light surface tokens (`bg-surface`, `text-foreground`, `border-border-subtle`).
   - Typography: Inter (body/headers), JetBrains Mono (`font-mono` for code/telemetry).

4. **Multi-Tenancy**:
   - All workspace entities are scoped by `project_id`.

> Note: Detailed instructions for Architecture, Design, and Workflow are stored in `.agents/rules/` and are automatically loaded to maximize agent efficiency.
