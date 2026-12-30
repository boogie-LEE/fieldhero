# FieldHero isolated database checks

## Scope and safeguards

These exercises use fabricated records and an empty local PostgreSQL 17 database. Never run them against a hosted project, any database containing customer data or a network-connected worker. Use a fresh, disposable **schema-only** restore with no outbound integrations, schedulers, outbox workers, credentials or storage connections. Check the connection target first. The marker in each script reduces mistakes but does not prove isolation.

The local database needs the application tables, grants, constraints, indexes, triggers, functions, policies and the registration trigger on auth.users. It needs the anon, authenticated and service_role roles, UUID generation, auth users and the auth.uid() and auth.jwt() helpers. The fixture uses the current request.jwt.claims setting locally. Run as the local database owner, with permission to switch roles. Never substitute a real token.

## Run

Start a fresh session on the disposable restore. Run [permissions.sql](permissions.sql) first. Require the same access checks as on the version being rehearsed. The following commands use psql from the repository root in that connected session.

```sql
\set ON_ERROR_STOP on
set fieldhero.isolated_test = 'yes';
\i tests/isolated-workflow.sql
\i tests/isolated-billing.sql
select (select count(*) from auth.users) as users,
       (select count(*) from public.businesses) as businesses,
       (select count(*) from public.subscription_payment_ledger) as payments;
reset fieldhero.isolated_test;
```

Both files use transactions and roll back their writes. A raised error is a failure. On error, roll back and discard the local database. After success, all three cleanup counts must be zero. Destroy the disposable database after recording only aggregate results. Sequence changes are not transactional.

## Results on 22 December 2026

The rehearsal used a fresh in-memory PostgreSQL 17.5 database (PGlite), reconstructed from application definitions only. Auth tables, claim resolution and roles were modelled locally. The run included 55 tables, 224 constraints, 74 additional indexes, 127 application functions, 60 policies and 35 triggers including the signup trigger. The permission query matched the application baseline. No production records were used.

| Check | Observed outcome |
| --- | --- |
| Two owners and an invited employee | Two workspaces. The employee joined the intended team and saw the assigned job. Another owner could not view or edit that job or read the first business's financial report. |
| Quote and job | A fictional signed quote created one job on replay. The scheduler blocked an overlapping assignment. Checklist submission and independent approval were required. |
| Invoice | Approval created one R1,150 draft including R150 tax. A repeated invoice request returned the same invoice. The draft was excluded from issued revenue. |
| Receipts | R400 left R750 outstanding. A R50 reversal and an R800 payment reconciled to R1,150 with a zero balance. Repeating the final update did not create another payment entry. One R175 expense was counted. |
| Portal | The customer saw the expected quote, job and paid invoice. Private notes were absent. Revocation stopped access. |
| Subscription | A pending checkout and an incorrect price left access locked. Initial and recurring database settlements produced two ledger entries per tier. Totals were R398, R998 and R1,998 for two months. Duplicate settlement and an older failure event left the paid deadline intact. |
| Limits and cancellation | Starter blocked the sixth staff member and Pro the sixteenth. Enterprise accepted sixteen. Cancellation preserved the remaining term. Expiry restricted access while retaining the customer record. |

These are database tests of application rules after simulated verification. They exclude real authentication, provider checkout and webhook delivery, parallel requests, native phones and the full disaster recovery procedure. The separate encrypted application-data restore remains a separate piece of evidence. Neither test constitutes commercial approval.
