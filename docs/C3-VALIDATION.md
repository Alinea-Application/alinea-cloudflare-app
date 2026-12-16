# C3 validation — 16 December 2026

Changes prepared against snapshot 8257b0dedee6844ee870c7de3825dd625c0cf01b.

- SCRUM-15 and SCRUM-27: validate mandatory feedback description/blank title and allowed lifecycle states; keep explicit Kanban draft creation.
- SCRUM-36: task-scoped external implementation links, manually recorded status, add/list/remove and HTTP(S) navigation.
- SCRUM-39: opt-in feature following, persistent private in-app notifications, unread counter, mark read/all read and navigate to feature. SQLite triggers capture status, priority, comment and release assignment/status changes in the same transaction. The inbox displays the latest 100 notifications and polls every 15 seconds.

## Reproduce

With project dependencies installed (Node 24):

```sh
node --test audit-schema-tests.mjs audit-implementation-links-tests.mjs audit-notification-tests.mjs
npm run check --workspace server
npm run build --workspace client
npm run lint --workspace client
```

Local results: 58 tests passed (schema and SQLite, not browser or authenticated HTTP integration); server typecheck and client build passed; lint passed with warnings after installing the matching optional Linux native binding. Local D1 migrations 0010 and 0011 applied with Wrangler; incremental SQL migrations are manual because the existing Drizzle metadata snapshots are outdated.

Before deployment, test authenticated HTTP/API/UI workflows with two users and two projects; run the Playwright suite; review pre-existing access-control gaps in unrelated routes; review the migration and apply it manually through the project's standard migration process. No remote migrations or deployment were performed during the validation. Playwright was attempted but Wrangler start failed with uv_interface_addresses Unknown system error 1; tests did not execute.
