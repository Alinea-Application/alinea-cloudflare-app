# AGENTS.md — Alinea Workspace Index

**Alinea** is a collaborative PM & feature triage platform built on **Cloudflare Edge (Workers, D1, Durable Objects / `y-partyserver`) + React SPA (Cyber Slate WCAG AAA)**.

## Core Invariants (Always Active)
- **Multi-Tenancy**: Every workspace entity and Drizzle query MUST scope by `projectId` (`project_id`).
- **UI Primitives**: **NEVER** use raw HTML `<button>`, `<input>`, or `<select>`. Always import from `@/components/ui/*` (`Button`, `Input`, `Select`, `Dialog`, `Sheet`).
- **Design Tokens**: Never hardcode Tailwind palette colors (`bg-slate-*`, `text-gray-*`). Use semantic tokens (`bg-surface`, `text-foreground`, `text-secondary-foreground`, `text-muted-foreground`). No `max-w-*` caps on main page containers.
- **API & Auth**: Fetch via TanStack Query with `credentials: "include"` and prefix `${import.meta.env.VITE_API_URL || ""}`. Better Auth social sign-in must pass `callbackURL: window.location.href`.
- **Edge Validation**: Use `valibot` (already installed in `server`) for schema validation—do **not** install or import `zod`.

> Detailed specifications in `.agents/rules/architecture.md` (always on), `.agents/rules/design.md` (UI/styling), and `.agents/rules/workflow.md` (implementation & QA).
