# Subscription billing implementation — owner-approved policy, 10 December 2026

Not deployed or legally approved. No live charges authorized by this document.

- Seven-day card-free trial; no automatic conversion. Starter R199, Pro R499, Enterprise R999 monthly ZAR per workspace.
- Explicit billing-user consent before recurring mandate; record terms version, price, currency, interval and consent timestamp. Never store card details.
- Show next renewal, cancellation status, payment history and receipts. Send reminder three days before renewal; deduplicate per billing cycle. Failed payment notice and three-day grace period from verified renewal failure; do not extend paid period. Reconcile successful late payments and restrict paid operations after grace; preserve data and lawful export rights.
- Cancel future renewal through dashboard; confirm provider cancellation before showing success; preserve paid access until expiry subject to mandatory law. Manual renewal optional only if supported, without simultaneous recurring mandate.
- Verify webhook signatures and provider transaction status, amount, currency, workspace and subscription; enforce unique transaction reference and idempotent state changes. Never grant access on client callback alone. Prevent overlapping checkout and duplicate mandates. Restrict billing operations to authorised workspace billing users.
- Test trial expiry, consent, successful renewal, duplicate/out-of-order webhooks, failure, grace expiry, late success, cancellation, plan changes, reminders, receipts, cross-tenant access and manual renewal in sandbox. Confirm refund rules with counsel and provider. No production activation until tests, provider entitlement and legal review are complete.

## 11 December source checkpoint
Initialize now requires a strict boolean confirmation and current disclosure version at the edge function before gateway calls. Checkout metadata records the disclosure version and server timestamp for newly initialized payments. This is not a durable internal consent ledger; reserve and store evidence transactionally before commercial release, preserve pending checkout compatibility, and coordinate the UI and Edge deployment. The included regression uses no keys or provider calls. Continue sandbox integration testing; the live-only function must not be pointed at sandbox or deployed with real payment enabled without merchant approval. Reminders beyond in-app notices, grace enforcement, receipts, direct cancellation and refund reconciliation remain outstanding. Draft legal terms are not approved for publication.
