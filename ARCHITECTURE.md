# System Architecture & Tech Stack

## 1. Architectural Style & Justification
**Style:** Serverless Single-Page Application (SPA) with Real-Time Edge Synchronization.

**Justification:** 
Traditional client-server architectures struggle with latency and concurrent state management during collaborative sessions. By adopting a Serverless SPA deployed at the edge, we achieve 0ms cold starts and horizontal scalability without managing dedicated infrastructure. The decoupling of the frontend SPA from the backend API ensures modularity. Integrating a Conflict-free Replicated Data Type (CRDT) engine via edge-native WebSockets handles the complex race conditions inherent in multi-user environments.

## 2. Frontend (Client Layer)
*   **Framework:** React (Single Page Application).
*   **Build Tool:** Vite (for rapid HMR and optimized production bundling).
*   **Language:** TypeScript (ensures strict type-safety across the entire stack).
*   **Styling:** Tailwind CSS.
*   **UI Components:** Shadcn UI / Radix primitives.
*   **State Management:** Zustand (global state) and TanStack Query (API caching).
*   **Interactivity:** `@hello-pangea/dnd` for drag-and-drop feature prioritization.

## 3. Real-Time & HTTP API Layer (The Edge Backend)
This system unifies real-time WebSockets and standard HTTP routing into a single Cloudflare Worker using the official `partykit` ecosystem.
*   **Core Infrastructure:** `partyserver` (built on Cloudflare Durable Objects to provide stateful, room-based edge instances).
*   **CRDT Synchronization:** `y-partyserver` wraps Yjs to automatically merge concurrent edits. This powers live cursors, real-time Kanban board updates, and dynamic vote counters without database locking.
*   **HTTP Routing:** `hono-party` integrates Hono directly into the PartyServer instance. This acts as middleware to handle standard RESTful requests (e.g., fetching a user profile or submitting a static form) using the exact same edge infrastructure. 
*   **Data Validation:** Valibot (minimal-footprint schema validation for incoming feature requests).

## 4. Database & Persistent Storage
*   **Database:** Cloudflare D1 (Serverless SQLite at the edge).
*   **ORM:** Drizzle ORM.
*   **Justification:** Drizzle provides 100% type-safe SQL queries that share types directly with the React frontend, preventing mismatch errors between the database schema and UI components.

## 5. Scheduling & Background Tasks
*   **Infrastructure:** `partywhen` (from the PartyKit monorepo).
*   **Mechanism:** Abstracted Cloudflare Durable Object Alarms that trigger precise, distributed cron-like events natively within the room state.
*   **Use Cases:** Automatically calculating and compiling software engineering metrics (lead time, cycle time, team workload) for project managers at the end of a sprint boundary, or automatically locking a voting session on a feature request.

## 6. Artificial Intelligence Integration
*   **Provider:** Cloudflare Workers AI.
*   **Features:** Automatic feature categorization, impact/effort estimation, and generation of structured User Stories[cite: 1].

## 7. CI/CD & DevOps Pipeline
*   **Version Control:** Git.
*   **Pipeline Provider:** GitHub Actions (for deployment), Husky (for localized testing).
*   **Testing (The "Free-Tier Defender" Strategy):**
    *   Playwright is used for full E2E browser testing.
    *   Tests run via a `pre-push` Husky Git hook locally, preventing broken code from consuming cloud build minutes.
*   **Automation:** 
    *   `.github/workflows/deploy.yml` configured to lint TypeScript and execute build scripts.
    *   Automated deployment of the Vite `dist/` folder to Cloudflare Pages upon merging to the `main` branch.
    *   Automated deployment of the `partyserver` environment to Cloudflare Workers.
