# FieldHero release evidence · 21 December 2026

**Decision pending. Keep public paid launch on hold.** A successful deployment demonstrates that the build reached production. The [freeze exit criteria](../feature-freeze.md) still require evidence below and an explicit founder decision.

## Verified in this round

| Area | Evidence | Limits |
| --- | --- | --- |
| Web app | [PR 34](https://github.com/boogie-LEE/fieldhero/pull/34) passed 57 regression tests and the Chromium flows. Production served the v15 service worker and revised offline script. | The device tests used simulated mobile viewports on a local build. |
| Offline | An encrypted draft survived a lost response. Reopening replayed the same ID, left a single customer and drained the queue. A dependent draft blocked premature discard. A server denial locked access. Offline reload and calculator checks passed. | Covers the supported offline workflows. Test physical device storage, backgrounding and reconnection separately. |
| Assistant | Local templates, exhausted quota, sample consent, fixed fictional prompt, no history and a simulated upstream failure passed. | Keep the current AI restrictions. No real Google request or expanded customer access was part of the tests. |
| Billing | All three tier callbacks passed locally. Beta SQL exercised failure, mismatched fields, success, plan-specific access and duplicate handling for R199, R499 and R999. Rollback left zero checkout rows and zero new paid periods. The dedicated unpaid account had no paid plan or Enterprise access. | [Beta fixtures](../billing-sandbox.md) are separate from pilot users. The provider event tests use in-memory responses and database calls. |
| Production permissions | All 55 tables checked had RLS. The 27 without policies had no browser grants. All seven billing tables blocked client writes. The five settlement and management functions allowed service access only among the three API roles. Only the portal token helper was anonymously executable among privileged public functions. Empty, malformed and random missing tokens returned no data. | All 82 signed-in privileged functions had empty search paths. That does not certify every role or business rule. |
| Beta | [Database changes and verification](beta-record.md) | The pilot is unopened. |

## Repeatable checks

With Node 24, run `node --test tests/subscription-events.test.cjs tests/subscription-access.mjs tests/sandbox-billing.mjs` from the repository root. The event suite exercises the checked-in handler with fictional signing and payment data, including renewals, cancellation, failed collection, duplicate delivery and amount checks. These tests never call Paystack.

On Linux with GnuPG and Python 3.12, run `FIELDHERO_TEST_ARCHIVE=1 node --test tests/recovery-archive.test.cjs`. This also runs on Linux in GitHub Actions. It creates an isolated temporary keyring, encrypts five fictional files, verifies a local copy, compares the restored bytes and checks overwrite protection. This does not demonstrate an offsite copy, a usable production key or a database restore.

Run [permissions.sql](permissions.sql) read-only against production. Review any changed count. Expect zero missing RLS, grants on policy-free tables and nonempty or missing privileged search paths. The last three booleans should all be true.

[assistant-quota.sql](assistant-quota.sql) is a guarded, one-time production migration. It retains the existing eligible manager check and requires either a verified platform admin or an approved pilot before consuming quota. The service still makes the consent and prompt checks. If a regression requires rollback, compare the live definition with the replacement first. Restore the exact previous definition in the `$expected$` block in a reviewed migration, retain the existing grants and rerun the permission check. Do not reset counters or change the pilot allowlist.

## Evidence still required for launch

1. Verify sandbox configuration and signed delivery directly with Paystack for all three plans. Reconcile the provider events, corresponding access and retries. Separately record authorised live evidence for the intended merchant configuration, renewal and cancellation. A declined checkout is insufficient.
2. Finish permission review, resolve the leaked-password control and record tenant, staff and customer portal tests. Prove encrypted backup retention and an independent restore of database, access rules and stored files in an isolated environment.
3. Run the core job-to-invoice workflow and financial reconciliation with fictional businesses, including restricted roles. Verify offline replay and performance on supported physical devices and real networks.
4. Record privacy, legal, deletion, hosting and distribution approvals for the launch channel. Keep optional AI testing restricted until its privacy and funding conditions are met. Record the founder's final decision separately.
