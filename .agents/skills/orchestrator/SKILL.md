---
name: orchestrator
description: High-efficiency multi-agent orchestration that dispatches specialized subagents (scout, coder, verifier) with targeted MCP tools and escalates to an architect only for complex design or multi-file bugs.
---

# Triage & Multi-Agent Orchestration Protocol

The **Lead Agent** acts as the primary coordinator, dispatching lightweight subagents for routine work to preserve context and speed, and escalating to deep-reasoning subagents only when architectural complexity demands it.

> **Subagent MCP Rule**: Whenever defining a subagent at runtime via `define_subagent`, always set `EnableMCPTools: true` so it can call `code-graph`, `atlassian`, `playwright`, `shadcn`, and `cloudflare-docs`.

```mermaid
flowchart TD
    User([Task / Sprint Request]) --> Triage{Task Complexity?}
    
    %% Routine Path (80%)
    Triage -->|Routine / Standard 80%| S1[1. Spawn Scout: Jira/Confluence + code-graph]
    S1 -->|Ticket Spec + AST line refs| C1[2. Lead or Coder]
    C1 -->|surgical edits| V1[3. Spawn Verifier]
    V1 -->|PASS| Sync([4. Update Jira/Confluence if requested])
    V1 -->|FAIL <= 1| C1
    
    %% Escalation Path (20%)
    Triage -->|Complex / Structural 20%| S2[1. Spawn Scout]
    V1 -->|FAIL >= 2| Arch[Escalate to Architect]
    S2 --> Arch
    Arch -->|Blueprint + Schema Diffs| C2[Coder Implementation]
    C2 --> V2[Verifier Validation]
    V2 -->|PASS| Sync
```

---

## 1. Subagent Dispatch Matrix & MCP Tool Routing

Subagents are assigned dedicated roles and MCP tools to prevent context bloat:

| Subagent | Role & Profile | Dedicated Tools & MCPs | Token-Efficiency Contract |
| :--- | :--- | :--- | :--- |
| **`scout`** | Fast / Lightweight (`flash_lite` / `flash`) | `code-graph` (`project_map`, `semantic_code_search`, `get_call_graph`), `atlassian` (`searchJiraIssuesUsingJql`, `getJiraIssue`, `searchConfluence`, `getConfluenceContent`), `cloudflare-docs`, `better-auth`, `read_file` | Queries Jira sprints, Confluence specs, and AST symbol graphs. Never reads whole files. Returns `< 45` lines of acceptance criteria, file/line pointers, and type signatures. |
| **`coder`** | Focused Implementation (`inherit` / `flash`) | `edit_file`, `write_file`, `shadcn`, `cloudflare-docs`, `read_file` | Applies surgical text replacements. Uses `shadcn` MCP for UI components. Never rewrites untouched lines. |
| **`verifier`** | Fast QA Validation (`flash_lite` / `flash`) | `run_command`, `playwright`, `read_file` | Runs sequential checks (`build` -> `check` -> `lint` -> `playwright`). Halts on first error. Returns structured 4-line diagnostic. |
| **`architect`** | Deep Reasoning Escalation (`pro`) | `code-graph`, `atlassian`, `cloudflare-docs`, `cloudflare-api`, `better-auth`, `read_file` | **Invoked only on escalation**. Aligns Confluence/Jira specs with D1/DO architecture. Returns declarative diff specifications. |

---

## 2. Execution Phases

### Phase 1: Sprint, Spec & Code Discovery (`scout`)
- When a task references Jira tickets, active sprints, Confluence docs, or codebase symbols, spawn `scout`.
- **Atlassian Lookup**: `scout` calls `getAccessibleAtlassianResources` -> `searchJiraIssuesUsingJql` / `getJiraIssue` and `searchConfluence` / `getConfluenceContent` to extract requirements without dumping raw JSON into the main conversation.
- **AST Lookup**: `scout` queries `code-graph` (`semantic_code_search`, `get_ast_node`, `get_call_graph`) to map affected files and line numbers.

### Phase 2: Implementation (`coder` or Lead)
- For single-file updates, the Lead applies the change directly with `edit_file`.
- For multi-file changes (e.g. backend Hono route + frontend React UI), dispatch `coder` subagents in parallel with the `scout` summary.
- **Rule Enforcement**:
  - **No raw `<button>`**: Strictly import `@/components/ui/button`.
  - **Multi-Tenancy**: Every D1/Drizzle query must filter by `projectId`.
  - **API Discipline**: Every fetch must include `credentials: "include"` and prefix `import.meta.env.VITE_API_URL`.
  - **Shadcn UI**: Use `shadcn` MCP to inspect component props before modifying UI code.

### Phase 3: QA Verification (`verifier`)
- Spawn `verifier` to validate changes against acceptance criteria:
  1. `npm run build --workspace client`
  2. `npm run check --workspace server`
  3. `npx oxlint`
  4. `npx playwright test` (or `@playwright/mcp` for browser snapshots and accessibility triage).

### Phase 4: Jira / Confluence Sync (Lead Agent)
- When asked to update ticket status or documentation after verification passes, use `atlassian` MCP tools (`transitionJiraIssue`, `addOrEditJiraIssueComment`, `updateConfluenceContent`).

---

## 3. Escalation Protocol: When to Call `architect`

Invoke `architect` (`pro`) **ONLY** under these conditions:
1. **New Schema or Storage Architecture**: Designing new Cloudflare D1 tables, foreign key cascades, or Drizzle relations from Confluence specs.
2. **Concurrency & Real-Time Sync**: Designing or debugging `y-partyserver`, WebSocket hibernation, or Durable Object transactional state.
3. **Cross-Cutting Bugs**: Any issue spanning 3+ files with unclear root causes.
4. **Retry Threshold**: When `verifier` fails twice on the same logic or type error.

### Escalation Context Hand-Off
When escalating, do NOT forward entire conversation logs. Pass **only**:
1. The user's original requirement (and concise Jira/Confluence acceptance criteria).
2. The `scout` symbol summary.
3. The exact diagnostic failure from `verifier`.
