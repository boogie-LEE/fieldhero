# Reliability and performance rehearsal

All SQL under this directory is staged for isolated verification. Do not apply the fixture or assertion files to any hosted project. The production migrations are additive index changes (and Beta's equivalent read-policy rewrite) only. Apply the reviewed migration for the correct environment after exact CI passes. Existing RLS, plan/seat gates, staff roles, paid entitlement and user data must remain unchanged.

- Main: index leave event request ID, workspace calendar and requester/decision queries.
- Beta: additionally match Main's FK and assistant history index coverage; combine the two equivalent SELECT policies into one OR, and cache the row-independent current actor and active workspace. No direct client writes or additional grants.
- Existing role, calendar, browser, billing and Realtime suites remain in force. Enhanced Realtime test covers a second request, decline, self-approval and decision replay. The new Beta stock rehearsal uses the actual operations SQL (verified function bodies match hosted definitions) on entirely fictional local database workspaces, including nightclub and poultry cases.
- Rollback: retain these safe additive indexes unless a measured issue warrants removal. To revert Beta policy optimization, restore the previous exact predicates in one transaction; do not alter leave history or plan/seat gates.

No live charge, production test record or real tester identity is needed for these checks.
