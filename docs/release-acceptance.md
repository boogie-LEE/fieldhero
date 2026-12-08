# FieldHero release acceptance — December 2026

Do not consider this release production-approved until all required checks have evidence. Use a dedicated test workspace, fictional records, and authorised testers; do not make real payments, send messages, or expose customer records.

## Deployment gates
- GitHub build and regression tests pass. The Chromium smoke suite checks public pages, mobile overflow, the fictional demo, private GPS redirects and SEO resources.
- Android 1.0.1 build passes, lint passes, and APK/AAB artifacts exist. Confirm version code 2. Test APK on an Android 7+ device; sign AAB only with private upload key and confirm Play signing certificate fingerprint. A debug APK is not a store release.
- Vercel production deployment succeeds. Check homepage, /industries, /pricing, /install, sitemap.xml (11 public URLs), manifest, image endpoints and auth redirects. A failed deployment does not establish a quota issue: inspect Vercel logs first.
- Verify Google Search Console live URL and indexing report. Sitemap discovery does not imply indexing. Request homepage indexing if quota permits; do not promise ranking.

## Physical-device GPS acceptance
1. Sign in as a linked employee in the test workspace. Without an open shift, start must fail.
2. Clock in and open Live shift GPS. Before pressing Start, no location should be reported.
3. Start, confirm the disclosure, then allow browser location. Manager in the same test workspace sees a fresh point and accuracy within normal reporting cadence (about 30 seconds plus network time).
4. Remain stationary for 2 minutes; check fresh timestamps continue. Deny location or disconnect and verify warning, no new points, and old point hidden after two minutes.
5. Stop and restart twice; leave the page or lock the device; confirm reporting ceases. Clock out and confirm the point is removed. No background tracking.
6. Check another workspace cannot see the point; employee-only role cannot see the team. Open Maps only with permission to share coordinates with Google.
7. Confirm cron cleanup runs every five minutes and expired points are removed. Record only pass/fail and timing, not actual coordinates.

## Business workflow pilot
- Create a fictional customer, schedule one job, try an overlapping shift, approve completed work, generate a draft invoice, issue it and record a fictional partial payment in the test workspace. Confirm dashboard and outstanding balance reflect the record. Do not initiate live payments.
- Verify signup, confirmation email, password recovery, manager vs employee permissions, tenant isolation and account/data deletion process.
- Test Paystack sandbox separately before enabling paid subscriptions; payment failure/recovery, signed webhook and duplicate event handling. Validate Play billing policy before distribution.
- Confirm privacy notice, terms, legal identity, verified support/privacy contact, retention policies and operator agreement before commercial launch.
- Meta delivery remains disabled pending verification. Do not claim automatic WhatsApp delivery in marketing; test with consenting recipient only once configured.
- Pilot interviews and permission-based invitations can proceed after web stability. No ad spend until approved. Use docs/launch-campaign.md and docs/pilot-pipeline.csv.

## Evidence log
Record commit SHA, build run URL, deployment URL, device/OS, test role, result, issue and tester initials. Do not mark an unexecuted test as passed.
