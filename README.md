# Alinea

Alinea is a collaborative Product Management and Feature Triage application. It is built as a Serverless Single Page Application (SPA) utilizing Cloudflare's Edge network, providing real-time collaboration and lightning-fast performance.

## 🏗 Tech Stack

- **Frontend:** React, Vite, TypeScript, Tailwind CSS
- **UI Components:** Shadcn UI, Radix Primitives, Lucide Icons
- **State & Data Fetching:** Zustand (client state), TanStack Query (server state), Yjs (real-time CRDTs)
- **Backend:** Hono on Cloudflare Workers, y-partyserver (Durable Objects)
- **Database:** Cloudflare D1 (SQLite) with Drizzle ORM
- **Testing:** Playwright (E2E), Husky (Git Hooks)

## 📁 Project Structure

```text
alinea-cloudflare-app/
├── client/                 # Frontend React + Vite app
│   ├── src/
│   │   ├── components/     # Reusable UI components (Shadcn, layouts)
│   │   ├── pages/          # Main views (Board, Features, Triage, etc.)
│   │   ├── store/          # Zustand state stores
│   │   └── hooks/          # Custom React hooks
├── server/                 # Backend Cloudflare Worker + Hono
│   ├── src/
│   │   ├── routes/         # API endpoints
│   │   ├── db/             # Drizzle ORM schema and migrations
│   │   └── index.ts        # Worker entrypoint & BoardServer (Durable Object)
├── e2e/                    # Playwright End-to-End test suites
├── .agents/                # AI Agent guidelines and rules
├── .husky/                 # Git hooks (pre-push testing)
└── package.json            # Root workspace definitions
```

## 🚀 Getting Started (Local Development)

This project uses npm workspaces to manage both the client and server in a single monorepo.

### 1. Install Dependencies
```bash
npm install
```

### 2. Install Playwright Browsers (For Local Testing)
Because we run End-to-End tests locally via a `git push` hook, you must download the Playwright browser binaries once on your machine:
```bash
npx playwright install chromium
```

### 3. Database Setup (Local)
Because this app uses Cloudflare D1 (a serverless SQL database), you need to initialize your local testing database before running the app for the first time.

When you change your database schema (like adding a new table for "Tasks"), you create a "migration" file. You must apply these migrations to your local database so it builds the correct tables.

Run this command from the root folder to build your local database:
```bash
npx wrangler d1 migrations apply alinea_db --local -c server/wrangler.toml
```
> **Note on Production Deployments:** We do NOT automate database migrations in our CI/CD pipeline to prevent accidental data loss. When you are ready to deploy database schema changes to production, you must manually run the remote migration from your terminal BEFORE pushing your code: `npx wrangler d1 migrations apply alinea_db --remote -c server/wrangler.toml`

### 4. Run the Development Servers
You can start both the Vite frontend and the Hono backend simultaneously from the root directory:
```bash
npm run dev
```
- The **Client** will be available at: `http://localhost:5173`
- The **API Server** will be available at: `http://localhost:8787`

## 🧪 Testing & CI/CD

We use a "Free-Tier Defender" strategy to minimize cloud costs and deployment limits. 

- **E2E Testing:** We use Playwright for End-to-End testing.
- **Pre-Push Hooks:** Before any code is pushed to GitHub, **Husky** intercepts the `git push` command, boots up the local servers, and runs the Playwright tests safely on your local machine.
- **Pushing Code:** If the tests pass, the code is pushed and Cloudflare Pages/Workers will automatically deploy the changes to production. If a test fails, the push is aborted.

To run the tests manually at any time:
```bash
npx playwright test
```

## 🤖 AI Agent Workflow

If you are using AI agents (like Antigravity) to build features in this repo, point them to the `AGENTS.md` file and the `.agents/rules/` directory. The agents are pre-configured to automatically read these rules to maintain architectural consistency (e.g., using TanStack Query, Radix primitives, and proper Cloudflare bindings).
