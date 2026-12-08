# FieldHero provider compliance evidence — 8 December 2026
Status: partial verification; not a certification or legal opinion. Actual provider settings, contracts and retention evidence must be confirmed before commercial onboarding.

| Provider / control | Verified | Remaining evidence |
|---|---|---|
| Supabase | Connected project fieldhero is ACTIVE_HEALTHY in eu-west-3 (Paris, France); Free plan confirmed by proprietor 8 December 2026, not independently verified from billing dashboard. | backup inventory and oldest restorable date, PITR status, storage file backup and restore evidence, DPA applicability and subprocessors, POPIA s72 ground. |
| Vercel | FieldHero and FieldHero Play deployments exist. Connected team query did not expose billing tier; list of external drains returned empty. | Confirm billing tier and commercial-use entitlement, processor terms, actual function/log regions, runtime and deployment retention and deletion. Vercel Hobby is non-commercial; published DPA applies to Pro and Enterprise. |
| Paystack | SA merchant terms and privacy notice available; FieldHero uses hosted checkout; latest automated synthetic webhook tests passed. | Actual merchant agreement, account activation, provider retention schedule and transfer safeguards, sandbox checkout and webhook evidence; no live charge tested here. |
| Google Gemini | Free-tier AI restricted to fictional examples; no real workspace data authorized. | Keep production personal-data AI disabled until separate contract, transfer and risk review. |
| WhatsApp / Meta, SMS, email, push, Maps | Feature and provider dependencies identified in privacy notice. | Confirm enabled providers, role, actual locations, contracts, user disclosures, lawful basis, retention and deletion before enabling real data transfers. |
| GitHub | Public source repository. | Never store customer data, access logs, private certificates, keys or actual case registers in public files or artifacts. |

## Backup requirements
Supabase published documentation states daily backups are available for Pro (7 days), Team (14 days), and Enterprise (up to 30 days). FieldHero's proprietor confirms Free plan. Free plan users should maintain independent backups; no recoverable backup or independent backup schedule is evidenced, and actual expiry remains unverified. This is published plan documentation, not evidence of actual FieldHero backup availability or final deletion from provider infrastructure. Database backups exclude Storage API object contents. Verify dashboard and provider terms. Record actual oldest and newest backup dates, PITR, encryption, access list and location; separately account for file storage, auth settings and external copies. Do not restore over live data to test. Use an isolated authorized test environment, document recovery objectives and restore evidence, restrict backup access and reapply deletion/retention decisions before restored data is opened to ordinary users. Never send backup files or credentials in chat.

## Sources
- https://supabase.com/docs/guides/platform/backups
- https://supabase.com/docs/guides/platform/regions
- https://supabase.com/legal/customer-resources/data-processing-addendum
- https://supabase.com/legal/privacy-resources/data-residency-and-transfers-faq
- https://vercel.com/docs/plans/hobby
- https://vercel.com/legal/dpa
- https://vercel.com/docs/logs/runtime
- https://paystack.com/za/terms
