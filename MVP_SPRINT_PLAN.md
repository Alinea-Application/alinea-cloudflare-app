# Initial MVP Sprint Plan

Based on the `PERSONAS_AND_SCENARIOS.md`, we are taking a step back to build the absolute foundation first. Before we can have a real-time board or AI categorizing tickets, we need to know *who* is interacting with the system. We need to distinguish Lucas (Customer) from Sofia (PM) and Tiago (Developer).

**Sprint Goal:** Establish the core app foundation: Authentication, User Roles, Database Schema, and the basic App Shell / Routing.

## Sprint Backlog

### Epic 1: The Identity Foundation (Auth & Accounts)
*We need to establish who the user is before they can vote, drag cards, or view metrics.*
- **Task 1.1:** Add User and Session schemas to our Drizzle/D1 database. Define roles (`Customer`, `PM`, `Developer`).
- **Task 1.2:** Implement Authentication on the backend (using a lightweight solution compatible with Hono/Cloudflare, such as Lucia Auth or Better-Auth).
- **Task 1.3:** Create frontend Auth screens (Login, Signup) and protected routes in React.
- **Task 1.4:** Setup Zustand store to hold the global `currentUser` state across the app.

### Epic 2: The Core Layout & Navigation
*Before we build complex widgets, we need the skeleton of the app.*
- **Task 2.1:** Set up React Router for navigation (e.g., `/dashboard`, `/board`, `/settings`).
- **Task 2.2:** Build the main App Shell (Sidebar/Navbar) that adapts based on the user's role (e.g., PMs see the analytics tab, Customers only see their requests).

### Epic 3: The Data Foundation & Basic API
*Setting up the database schemas for the features we'll build next.*
- **Task 3.1:** Define Drizzle schemas for `Boards`, `Columns`, and `Tasks/FeatureRequests`.
- **Task 3.2:** Build basic standard CRUD HTTP endpoints using `hono` for these entities (before we add WebSockets/Yjs on top).

### Epic 4: The Real-Time Engine (Preparation)
*Preparing the ground for collaborative features in the next sprint.*
- **Task 4.1:** Configure the `y-partyserver` on the Cloudflare Worker to authenticate incoming WebSocket connections using the session data established in Epic 1.
- **Task 4.2:** Establish the initial WebSocket handshake from the React client.

---

## Technical Outcomes of this Sprint
By the end of this sprint, we will have:
1. A fully functioning authentication system with role-based access control.
2. A responsive App Shell and routing system built with Tailwind and React Router.
3. Our foundational database tables created and migrated in Cloudflare D1.
4. A secure, authenticated connection established between the client and our PartyKit real-time engine, ready for the drag-and-drop Kanban implementation.
