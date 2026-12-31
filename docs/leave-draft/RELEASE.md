# Employee leave workflow — draft, not a live migration

Founder request: employees choose a single calendar day or range; owner/manager, never the requester or an administrator acting only in their admin role, may approve or decline; the reviewer can approve alternative dates of equal duration with a note; the employee receives an in-app update.

The UI detects the added original-date columns and only then shows alternative approval. The new event stream is recipient-scoped with RLS and never includes leave notes. If Realtime is unavailable, the existing leave and notification screens poll with an explicit 30-second cadence. A global banner reacts to a verified event while the app is open. No background device push or external text/email is promised. The original requested dates remain stored after an alternative is approved.

The SQL beside this file is a development proposal, **not an applied migration**. Both live schemas were reviewed read-only; neither currently publishes leave events. The beta contains active test seats and sample employee records. Existing cohort/seat restrictions remain, and a genuine employee requires a linked active profile and explicitly provisioned active pilot seat. Never bypass the seat gate to demonstrate leave.

## Verification before release
1. In a disposable isolated database: create fictional owner, manager, admin, employee and unrelated workspace test identities. Confirm an employee cannot request for another employee or another business.
2. Request 12 January only. A manager approving 14 January must retain 12 January as original, preserve requested duration, and write exactly one minimal event for the requester. Verify manager and owner can decide; admin, employee, unrelated tenant and anonymous roles cannot. Self-approval is rejected.
3. Confirm a decline or withdrawn request cannot later be approved. Test duplicate reviews, concurrent same-request reviews, overlapping leave, scheduled work on original/alternative day, and same-day adjacent jobs.
4. Verify RLS and Realtime as the requested employee, manager and a separate tenant; only that recipient sees its event. Check app-open live signal and reconnect fallback. Verify event rows cannot be directly inserted, modified or deleted by browser roles.
5. Review access grants, database advisors, existing feature gates, beta seat expiry, and data retention. Generate actual migration with CLI only after passing a disposable rehearsal.
6. Deploy backend first and verify then merge compatible app UI; existing dates/records and no duplicate notifications. Roll back via reviewed RPC restoration with retained history, not deletion.

No live database changes, production test records, external notifications or expense incurred in preparing this draft.
