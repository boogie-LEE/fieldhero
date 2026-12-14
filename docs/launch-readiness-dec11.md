# FieldHero release checkpoint — 11 December 2026
Do not interpret this as production approval. This branch changes SEO, fixed-series job creation, reminder navigation and list rendering; builds and real tenant tests are required before merging.

| Workstream | Evidence / next gate |
|---|---|
| SEO | Existing 12 public sitemap routes, metadata and industry pages. Add PAIA/deletion pages and exclude private search and consumption-only host from indexing. Search Console URL Inspection and actual impressions remain unverified. |
| Brand | Identical name used by a field-service software business at https://fieldhero.us/. No registry clearance established. Search exact, spaced, similar and logo marks in CIPC and WIPO, especially classes 9 and 42; counsel to assess South African rights and future markets before buying domains, trademark filings or advertising. |
| Domain | Choose only after clearance; keep existing canonical origin until DNS/TLS, Auth redirects, payment callbacks, asset links and new Search Console property tested. Keep redirects from old origin where supported. |
| Billing | Provider activation not verified. Do not enable live keys or charge; see commercial-release-gates.md and live-subscriptions.md. |
| Performance | Map lookups for job list; benchmark mobile navigation against baseline. Database advisor flagged foreign keys; evaluate query plans and indexed column order before migration. |
| Offline | Current offline drafts are not full offline sync. Keep broader offline caching gated; see offline-architecture.md. |
| Recurrence | Fixed 2–12 job series, user-confirmed dates, no employee assignment or automatic invoicing; one bulk insert. No perpetual background scheduler or automatic conflict resolution. Verify RLS, errors, duplicate retries and mobile flow before release. |
| Reminders | Refresh visible notification centre every minute and on focus; direct record links; exclude draft/void/cancelled invoice reminders. No guarantee of external delivery. Scheduled worker and opt-in delivery tests outstanding. |
| Security/backups | Advisor flagged callable privileged functions; assess per-function authorization, do not revoke intentionally required RPC grants blindly. Production backup/isolated restore still unverified; follow backup-and-recovery.md. |
| Android | Latest build, signing rehearsal and public host smoke passed before this branch. Production signing and actual device testing, verification, billing/data safety and review remain. |
| iOS | See ios-app-store-release.md. Sole proprietor status may require individual enrollment; D-U-N-S issuance alone does not establish eligible organization. |
| Marketing | Keep pilot campaign drafts ready; no paid ads or bulk outreach before brand and commercial gates. Track demos, activated trials, paid conversion and retention privately. |

Acceptance: CI for both web and Play host; test repeat dates across month ends, no unauthorized insert, no duplicate retries, and exact reminders. Verify on real phones and confirm actual public crawler responses, not merely source. Never publish private account identifiers, payment keys or customer data in this repository.
