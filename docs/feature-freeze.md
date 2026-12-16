# FieldHero feature freeze

**Status: ACTIVE — 16 December 2026 (SAST).**
**Owner:** FieldHero founder. Review progress weekly; the freeze has no automatic expiry. Only the founder's explicit, recorded decision can lift it.

## Objective
Stabilise the existing product before commercial expansion. Do not increase the feature inventory or broaden plan entitlements. The five essential workflows are customers, jobs and scheduling, employee coordination, quotations/invoices/payments, and secure reliable operation.

## Permitted work
- Fix reproducible bugs, accessibility and mobile usability issues in existing workflows.
- Harden authentication, workspace isolation, permissions, billing enforcement, data integrity, privacy and recovery.
- Improve performance, observability, error states, offline reliability, tests and documentation without widening functionality or collecting unnecessary data.
- Make narrowly scoped maintenance/dependency updates and complete already-defined launch requirements (e.g. payment verification, approved legal requirements, device testing, backups and recovery).
- Resolve incidents promptly; record cause, scope, verification and rollback afterwards if necessary.
- Changes confined to the separate VEYLON corporate website may proceed in an independent, clearly identified PR. The FieldHero freeze must not be bypassed through corporate-site work.

## Frozen
- New modules, integrations, automation capabilities or plan features; speculative AI, GPS or messaging expansion.
- New customer-facing product variants, major redesigns, unnecessary architectural rewrites, or new subscription perks and pricing changes.
- Enabling unfinished integrations or distribution without the relevant approvals and end-to-end validation.
- Adding scope simply because a competitor includes it. Record requests in a deferred backlog instead of implementing them.

Existing optional modules remain available according to their current plans and operational state; do not secretly disable or delete them. Preserve customer records, provider subscription state, tenant isolation and the private founder-testing entitlement. Do not use production customer information, send external notifications, or make real charges during ordinary testing. Use fictional fixtures and approved isolated environments. A production backup or live provider test needs an approved secure process.

## Change control
Every PR to main must state exactly one freeze category, its problem/scope, verification evidence, and rollback plan using the repository PR template. Existing CI/build and appropriate regression tests must pass before merge. The freeze check validates declared metadata; maintainers must still review the diffs, actual test evidence, environment and risk. A passing check does not constitute launch approval. Do not bypass it by reclassifying new functionality as a fix. Avoid direct pushes to main.

Allowed categories: bug-fix, security, performance, reliability, accessibility, maintenance, launch-readiness, documentation, incident-response, veylon-site-only.

A VEYLON-only PR must not change FieldHero application, database, subscription or deployment behaviour. For an exceptional new FieldHero feature, pause the work until the founder explicitly changes or lifts the freeze, with written rationale and impact assessment.

## Exit criteria — all required for a decision to lift the freeze
- [ ] Core workflows pass end-to-end in an isolated environment: customer, employee, scheduled/recurring job, checklist/approval, quote, invoice and recorded payment; no duplicate or cross-tenant records.
- [ ] Owner, employee, non-member and separate customer-side portal tests pass; owner-only entitlement remains private; no unresolved critical or high-risk access-control/security issues.
- [ ] Financial summaries, partial payments/adjustments, expenses and outstanding amounts reconcile against authorised evidence; historical differences are investigated without invented transactions.
- [ ] Real mobile/PWA and supported browser testing passes; interrupted offline sync safely retains and deduplicates drafts; no misleading offline claims.
- [ ] Measure the performance baseline on representative devices/networks; fix critical regressions and document agreed performance budgets and measurements.
- [ ] Encrypted production backup, independent secured copy and isolated restore rehearsal are verified; recovery and incident procedures are documented.
- [ ] Live merchant readiness and authorised low-risk payment verification, renewal/cancellation and webhook handling are evidenced; no real charges are made without approval.
- [ ] Applicable legal, privacy, account-deletion, hosting and distribution requirements are reviewed and approved for the actual intended launch channels.
- [ ] Final release regression suites pass, critical/high launch blockers are closed, optional unready integrations are isolated or accurately disclosed, and founder explicitly records the go/no-go decision.

Optional future integrations do not block a limited release where they remain disabled or excluded and are not misrepresented. The separate commercial sign-off checklist remains authoritative for third-party and legal approvals; neither a green CI run nor completion of this document alone means production is commercially approved.

## Post-freeze
Evaluate deferred requests against the five core workflows, demonstrated user demand, maintenance cost, security and commercial value. Restart feature development only after the founder approves that next phase.
