# FieldHero launch runbook — GPS, WhatsApp and Android

## GPS pilot
- Pro / Enterprise (or eligible trial). Employee must be linked to their own profile, clocked in, explicitly start sharing, and keep the page visible.
- Manager view reports latest point only; do not use it for automatic disciplinary decisions. No location history, no off-duty or native background tracking. Point visibility expires after two minutes, and stop/clock-out deletes the record. If disconnected, latest point is hidden on expiry; run retention cleanup before commercial deployment.
- Test on a real Android phone and iPhone: permission denied, start, stationary/moving, stop, clock-out, hidden tab, disconnected network, session expiry, cross-tenant and employee permissions. Finalise employee disclosure, retention and lawful basis.

## WhatsApp pilot (disabled by default)
- Meta WhatsApp Business Platform: onboard one verified business sender first. This worker deliberately supports ONE configured workspace/sender only; do not use it as a shared sender for unrelated businesses.
- Obtain approved utility templates. Exact ordered body placeholders: appointment (business name, job title, date, time); job completed (business name, job title); invoice issued (business name, invoice reference); overdue (business name, invoice reference). Confirm actual templates and language with Meta.
- Set Supabase Edge secrets FH_WHATSAPP_BUSINESS_ID, FH_WHATSAPP_PHONE_NUMBER_ID, FH_WHATSAPP_ACCESS_TOKEN, FH_WHATSAPP_GRAPH_VERSION, FH_WHATSAPP_LANGUAGE, FH_WHATSAPP_APPOINTMENT_TEMPLATE, FH_WHATSAPP_COMPLETED_TEMPLATE, FH_WHATSAPP_INVOICE_TEMPLATE, FH_WHATSAPP_OVERDUE_TEMPLATE, FH_WHATSAPP_WORKER_SECRET (strong random secret), FH_WHATSAPP_DELIVERY_ENABLED (initially false). No secrets in GitHub source or chat.
- Set GitHub Actions secrets FH_WHATSAPP_WORKER_SECRET and FH_WHATSAPP_WORKER_JWT (a valid gateway JWT with minimal privilege, not the service-role key). Repository variable FH_WHATSAPP_DELIVERY_ENABLED remains unset/false until testing is approved.
- Enrol only the verified workspace by an operator-controlled database update to fieldhero_private.whatsapp_workspaces after confirming consent, sender ownership and templates. Explicitly approve a real test recipient before enabling both flags.
- Scheduled GitHub workflow runs roughly every 10 minutes, subject to runner availability. Worker claims at most five events per run; old events expire after 24 hours, one overdue reminder per invoice due date (within seven days after due date). The outbox checks consent and current source status before dispatch, deduplicates, and stops uncertain sends for manual reconciliation. Accepted means provider accepted, not delivered. Webhook receipt verification, opt-out handling from replies, multi-tenant sender onboarding, alerting, retention and provider live tests are future release gates. Manual WhatsApp links remain available.

## Android release
- Proposed package ID: za.co.fieldhero.app. Confirm ownership/brand before publishing; package ID cannot be changed for an existing Play listing.
- Existing web app is packaged using Android Browser Helper / Trusted Web Activity; no native background GPS permission is requested. Android SDK 36, target 36, Gradle 8.13, Java 17.
- Android GitHub workflow builds debug APK and unsigned AAB. Test debug APK before sign-off. Create and securely back up a private upload key; configure release signing locally or using a restricted CI secret. Never commit keystore/password.
- Add app in Play Console, enable Play App Signing, obtain the SHA-256 of the Play signing certificate. Set FIELDHERO_ANDROID_SHA256 in Vercel (comma-separated fingerprints if necessary); deploy and verify /.well-known/assetlinks.json. Debug certificate can be temporarily included only if appropriate. Never invent a fingerprint.
- Run internal and, if required, closed testing. Complete Data safety, app access/reviewer instructions, privacy policy and account deletion process. Review Play Billing rules for the existing Paystack SaaS subscription flow BEFORE uploading a distribution build. A signed AAB, verified asset links, device tests and Play approval are required. No official listing has been published.

## Acquisition plan
- Initial customers: 10 owner-managed plumbing, electrical, cleaning and property-maintenance businesses in Magaliesburg and West Rand; 5–15 field employees.
- Positioning: "Run your service business from one workspace. Schedule jobs, manage your team, and turn completed work into reviewed invoices."
- Pilot offer: existing seven-day free trial, guided setup, transparent per-business pricing from R199/month; verify live billing before accepting payment. Do not advertise GPS background tracking or automatic WhatsApp delivery until live verified.
- Weekly activity: 10 personalised, permission-based introductions; 5 demos; 3 pilot signups; 2 activated pilots (one customer, one employee, one scheduled job and one issued invoice). Track conversions, retention, time-to-first-job and customer feedback.
- Day 1–7: recruit and onboard local pilot businesses. Day 8–14: interview users, correct friction, ask permission before publishing testimonials. Day 15–21: release product demo and organic content. Day 22–30: small paid test if onboarding and payment flow pass production gates.
- Example starting budget R1,500 (R900 ads, R300 demo content, R300 local flyers/referrals), no spend without approval. Stop/adjust ads based on qualified demos and trial activation, not vanity clicks.
- Message only with permission and in accordance with POPIA/direct-marketing requirements. No scraping private contact lists, bulk unsolicited messaging, purchased lists or misleading testimonials.
- Weekly pipeline fields: business name, industry, permission/contact source, stage, next agreed action, owner, trial date, activation date, subscription and feedback.
- Call to action: https://fieldhero-drab.vercel.app/demo and https://fieldhero-drab.vercel.app/pricing. Track Google Search Console. Do not claim Play Store availability until published.
