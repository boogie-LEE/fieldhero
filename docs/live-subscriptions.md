# FieldHero live subscription activation

Database entitlements are installed. Starter R199/month allows five staff seats; Pro R499/month allows 15; Enterprise R999/month has no plan-imposed staff cap. New businesses receive seven days of all implemented modules, up to 15 staff. Existing workspaces received a fresh trial at migration. No card or automatic debit during the trial. Paid checkout becomes available when trial access ends. Expiry preserves records, but normal business operations are blocked. Billing/security and staff reduction remain available to the owner.

## Production Paystack configuration
1. Confirm Paystack has approved the merchant for live transactions.
2. In Paystack **Live mode**, create three monthly ZAR plans (19900, 49900, 99900 cents), with unlimited recurring invoice count. Do not use test plan codes.
3. In Supabase Dashboard > Edge Functions > Secrets, set:
   - PAYSTACK_LIVE_SECRET_KEY (live secret; never publish or share in chat)
   - PAYSTACK_STARTER_PLAN (live Starter PLN code)
   - PAYSTACK_PRO_PLAN (live Pro PLN code)
   - PAYSTACK_ENTERPRISE_PLAN (live Enterprise PLN code)
4. In Paystack live webhook settings, configure:
   https://wohuhobdkzvbfmmkdbfl.supabase.co/functions/v1/subscription-billing
   Subscribe to transaction, subscription and invoice events; use the live secret for webhook signing. The function validates HMAC before processing webhooks. Browser calls use Supabase verified user identity and owner/admin membership.
5. Open /subscriptions as a billing owner. Readiness is checked against the actual live plan amount, currency, interval and domain. Test mode cannot activate paid access.
6. Run a controlled real checkout using a consenting business with an expired trial, then confirm verified transaction, linked subscription, payment ledger, paid access and webhook processing. Do not run repeated charges to debug a pending payment.

## Employee accounts
The business pays once. Staff must be invited to its workspace and get access based on their employer's current subscription plus their individual permissions. Active employee profiles and non-owner sign-in memberships count toward seats without double-counting linked profiles. Seat removal preserves historical records. Existing invitations and email delivery must be tested in a real mailbox.

## Known limits
The gateway implementation is deployed but cannot be described as live-verified until approved live credentials/plan codes are present and a controlled transaction succeeds. Missing or mismatched credentials keep checkout disabled. Plan changes, abandoned checkout recovery, refunds/disputes and restart of a cancelled linked subscription require support/reconciliation. The provider may accept a payment before its subscription mapping becomes available; don't charge again. Webhook retries and first-payment verification are idempotent at the database layer; production provider payloads and renewals still need real verification. A previously downloaded offline snapshot may persist until its local lease expires; full offline editing is not implemented. Business invoice collections are not platform subscription payments.
