# FieldHero beta billing verification

This operator-only exercise runs in the isolated beta project. It uses three fictional workspaces in the private billing_sandbox schema. It never signs in a pilot user, opens the pilot window, or changes a business in the public schema. The test service reconciles initial payments, paid and failed invoices, non-renewal and cancellation. Test outcomes alone cannot certify production.

## Checking renewals and cancellation

For a fresh recovery install the original beta schema first, then apply [the beta-only lifecycle migration](sandbox-lifecycle.sql) in one transaction. Keep these scripts out of the production migration path. Test the empty recovery copy with [the rollback-only checks](../tests/sandbox-lifecycle.sql) before reloading records. Do not run the fixtures against the active project.

The service verifies the raw signed event before resolving a paid test subscription. It checks the provider subscription again, including test domain, monthly plan, amount, currency and synthetic customer. For a paid invoice it also verifies the transaction with Paystack. Only a new payment can extend access. The original period stays on the checkout row and each verified new invoice receives a separate ledger row. A failed invoice leaves the paid date alone.

Compare the provider test dashboard, a successful webhook delivery and the following read-only check. Keep private credentials and event payloads out of reports.

```postgresql
select w.tier, (public.sandbox_access(w.tier) - 'business_id') as access,
  (select count(*) from billing_sandbox.renewals r
   join billing_sandbox.checkouts c using(subscription_code)
   where c.workspace_id=w.id) as recorded_renewals
from billing_sandbox.workspaces w order by w.amount;
```

- A stop request should change billing status to non-renewing while access continues through the existing paid date.
- At expiry verify that the plan is null, all access flags are false and the provider confirms the final cancellation. An expired period without the disable event needs follow-up.
- For a successful renewal confirm one additional ledger entry and compare the new period to Paystack. Duplicate notifications must leave both unchanged.
- If events are missing, reconcile delivery and subscription status directly with Paystack. Do not manually extend access.

## Deployment

Use only the beta project eeadtdwzcwdjpcnwasie. The source for the deployed sandbox-billing function is in supabase/functions/sandbox-billing. Use index.ts as the entrypoint and include handler.ts. The platform's JWT gate is off for Paystack delivery. The function requires the beta service role for operator actions and verifies Paystack signatures for the webhook. The redirect verifies its high-entropy reference directly against Paystack. A browser cannot choose a workspace or assert payment success. Keep the service role out of any client code.

Set PAYSTACK_TEST_SECRET_KEY in the beta project's Edge Function secrets. Check GET /functions/v1/sandbox-billing/health for testKeyConfigured. This reports only the presence of a test-prefixed key. Use the config operation to check Paystack connectivity.

For each tier, use a unique test plan named FieldHero Starter, FieldHero Pro or FieldHero Enterprise, recurring monthly in ZAR for R199, R499 or R999 with no invoice limit. If there are duplicate matches or 100 or more plans, set PAYSTACK_TEST_STARTER_PLAN, PAYSTACK_TEST_PRO_PLAN and PAYSTACK_TEST_ENTERPRISE_PLAN to their test plan codes. Never copy the live codes.

In Paystack test mode only, check for existing integrations before setting the test webhook to https://eeadtdwzcwdjpcnwasie.supabase.co/functions/v1/sandbox-billing/webhook. Paystack can send [both signature headers](https://paystack.com/docs/payments/webhooks/#signature-validation). The beta server selects the verifier using its own configuration. Check `webhookMode` on the health endpoint.

- In `legacy` mode, verify `x-paystack-signature` over the raw body with the test API secret, even if the timestamped header is also present.
- To use `signed` mode, set `PAYSTACK_TEST_WEBHOOK_SECRET` to the dedicated test signing secret. The server then requires a fresh, valid `Paystack-Signature`. A missing, malformed or stale signature fails even with a valid legacy header. Confirm a signed delivery before changing credentials.

After signature verification, the handler independently checks the pending charge and active subscription through Paystack before granting access. A repeated delivery for a paid reference must leave the paid period unchanged.

## Test procedure

Use the beta Edge Function dashboard tester with the service role selected. Use POST to the base function with the following JSON bodies. Never put the service key in a script, URL, ticket or screenshot.

1. Send `{"action":"config","plan":"starter"}`. Require configured true and confirm the initial sandbox access is inactive.
2. Send `{"action":"initialize","plan":"starter"}` once. Store the reference privately. Open the returned Paystack checkout in test mode and use only official Paystack test payment details.
3. For a webhook-only test close the test checkout after payment before a redirect verifies it. Confirm a signed delivery to the beta function in Paystack and check the database before manually verifying. For a separate plan let the redirect complete.
4. Send `{"action":"verify","reference":"<returned test reference>"}` for reconciliation. Confirm a repeat never extends the period. Recheck config and verify only the corresponding sandbox workspace unlocked. Repeat for pro and enterprise.
5. An unresolved reservation blocks another checkout for that tier. Reconcile it against the Paystack test dashboard before retrying. Never mark a failed or uncertain charge paid manually. The test workspaces have no connection to the customer product or its plan gates.

Use Node 24 for `node --test tests/subscription-access.mjs tests/sandbox-billing.mjs`. The authenticated navigation suite uses the local CI fixture for viewport checks and simulated subscription redirects. The rollback-only SQL below verifies settlement, access and replay handling in an empty sandbox. Run it before provider payments.

## Rollback

Remove the test webhook for this function only, restore the prior test webhook if applicable, then disable this beta function. Retain the isolated schema for evidence. No public customer tables, pilot sessions or production secrets need restoring.

## Applied beta schema for recovery

The following is a record of the two applied billing migrations, outside the automatic production migration path. Do not reapply it on an existing sandbox.

```sql
-- For the isolated FieldHero beta only. Never attach pilot or production identities.
do $$
begin
 if to_regclass('pilot.seats') is null or to_regclass('public.business_subscriptions') is not null
 then raise exception 'Expected isolated pilot project'; end if;
end $$;

create schema billing_sandbox;
revoke all on schema billing_sandbox from public, anon, authenticated;
grant usage on schema billing_sandbox to service_role;

-- A dedicated synthetic workspace per tier. No FK or writes to the pilot.
create table billing_sandbox.workspaces (
 id uuid primary key default gen_random_uuid(),
 tier text not null unique check (tier in ('starter','pro','enterprise')),
 amount integer generated always as
   (case tier when 'starter' then 19900 when 'pro' then 49900 when 'enterprise' then 99900 end) stored,
 paid_until timestamptz
);
create table billing_sandbox.checkouts (
 reference text primary key check (reference ~ '^fh-test-[a-f0-9]{32}$'),
 workspace_id uuid not null references billing_sandbox.workspaces(id),
 provider_plan text not null check (provider_plan ~ '^PLN_[A-Za-z0-9]+$'),
 created_at timestamptz not null default now(),
 state text not null default 'pending' check (state in ('pending','paid','failed')),
 subscription_code text unique,
 paid_at timestamptz,
 period_end timestamptz,
 check ((state='paid') = (paid_at is not null and period_end is not null and subscription_code is not null))
);
create index sandbox_checkout_workspace on billing_sandbox.checkouts(workspace_id);
create unique index sandbox_single_pending on billing_sandbox.checkouts(workspace_id) where state='pending';
alter table billing_sandbox.workspaces enable row level security;
alter table billing_sandbox.checkouts enable row level security;
revoke all on all tables in schema billing_sandbox from public, anon, authenticated, service_role;
grant select,update(paid_until) on billing_sandbox.workspaces to service_role;
grant select,insert,update(state,subscription_code,paid_at,period_end) on billing_sandbox.checkouts to service_role;
insert into billing_sandbox.workspaces(tier) values ('starter'),('pro'),('enterprise');

create function public.sandbox_access(p_tier text) returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('business_id',id,'plan',case when paid_until>now() then tier end,
 'active',coalesce(paid_until>now(),false),'pro',coalesce(paid_until>now() and tier in ('pro','enterprise'),false),
 'enterprise',coalesce(paid_until>now() and tier='enterprise',false),'period_end',paid_until)
 from billing_sandbox.workspaces where tier=p_tier
$$;
create function public.sandbox_checkout(p_reference text) returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('business_id',w.id,'plan',w.tier,'amount',w.amount,'provider_plan',c.provider_plan,
   'reference',c.reference,'state',c.state,'created_at',c.created_at)
 from billing_sandbox.workspaces w join billing_sandbox.checkouts c on w.id=c.workspace_id where c.reference=p_reference
$$;
create function public.sandbox_reserve(p_tier text,p_provider_plan text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare w billing_sandbox.workspaces; ref text;
begin
 select * into strict w from billing_sandbox.workspaces where tier=p_tier for update;
 if w.paid_until>now() then raise exception 'Already active'; end if;
 select reference into ref from billing_sandbox.checkouts where workspace_id=w.id and state='pending';
 if found then return public.sandbox_checkout(ref)||jsonb_build_object('existing',true);end if;
 ref:='fh-test-'||replace(gen_random_uuid()::text,'-','');
 insert into billing_sandbox.checkouts(reference,workspace_id,provider_plan) values(ref,w.id,p_provider_plan);
 return public.sandbox_checkout(ref)||jsonb_build_object('existing',false);
end $$;
create function public.sandbox_settle(p_reference text,p_workspace uuid,p_tier text,p_provider_plan text,
 p_domain text,p_status text,p_currency text,p_amount integer,p_subscription text,p_paid_at timestamptz,p_end timestamptz)
returns boolean language plpgsql security invoker set search_path='' as $$
declare w billing_sandbox.workspaces; a billing_sandbox.checkouts;
begin
 select * into strict w from billing_sandbox.workspaces where id=p_workspace for update;
 select * into strict a from billing_sandbox.checkouts where workspace_id=w.id and reference=p_reference for update;
 if p_domain is distinct from 'test' or p_currency is distinct from 'ZAR' or p_amount is distinct from w.amount
    or p_tier is distinct from w.tier or p_provider_plan is distinct from a.provider_plan
 then raise exception 'Checkout mismatch'; end if;
 if a.state='paid' then
   if p_status='success' and a.subscription_code=p_subscription then return false; end if;
   raise exception 'Already paid';
 end if;
 if p_status='failed' then
   update billing_sandbox.checkouts set state='failed' where reference=p_reference and state='pending';
   return false;
 end if;
 if p_status is distinct from 'success' or a.state<>'pending' or w.paid_until>now()
    or p_subscription is null or p_subscription !~ '^SUB_[A-Za-z0-9]+$'
    or p_paid_at is null or p_paid_at<a.created_at-interval '2 minutes' or p_paid_at>now()+interval '5 minutes'
    or p_end is null or p_end<=now() or p_end<=p_paid_at or p_end>p_paid_at+interval '35 days'
 then raise exception 'Invalid payment or billing period';end if;
 update billing_sandbox.checkouts set state='paid',subscription_code=p_subscription,paid_at=p_paid_at,period_end=p_end where reference=p_reference;
 update billing_sandbox.workspaces set paid_until=p_end where id=w.id;
 return true;
end $$;

revoke all on function public.sandbox_access(text),public.sandbox_checkout(text),public.sandbox_reserve(text,text),
 public.sandbox_settle(text,uuid,text,text,text,text,text,integer,text,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.sandbox_access(text),public.sandbox_checkout(text),public.sandbox_reserve(text,text),
 public.sandbox_settle(text,uuid,text,text,text,text,text,integer,text,timestamptz,timestamptz) to service_role;
-- Keep browser roles excluded even if privileges or permissive policies are added later.
create policy block_browser_billing on billing_sandbox.workspaces as restrictive for all to anon,authenticated using (false) with check (false);
create policy block_browser_billing on billing_sandbox.checkouts as restrictive for all to anon,authenticated using (false) with check (false);
```

## Transactional database checks

```sql
begin;
set local role service_role;
do $$
declare w billing_sandbox.workspaces; a jsonb; ref text; plan text; arg text; blocked boolean;
begin
 for w in select * from billing_sandbox.workspaces where paid_until is null loop
   plan:='PLN_fixture'||w.tier;
   if (public.sandbox_access(w.tier)->>'active')::boolean then raise exception 'Initially unlocked'; end if;
   a:=public.sandbox_reserve(w.tier,plan);
   ref:=a->>'reference';
   if (a->>'existing')::boolean or (public.sandbox_reserve(w.tier,plan)->>'reference')<>ref then raise exception 'Bad reservation';end if;
   if public.sandbox_settle(ref,w.id,w.tier,plan,'test','failed','ZAR',w.amount,null,null,null)
       or (public.sandbox_access(w.tier)->>'active')::boolean then raise exception 'Failed payment granted access';end if;
   a:=public.sandbox_reserve(w.tier,plan);
   if a->>'reference'=ref then raise exception 'Failed checkout reused'; end if;
   ref:=a->>'reference';
   foreach arg in array array['live','amount','currency','tenant','plan','pending','period'] loop
     blocked:=false;
     begin
       perform public.sandbox_settle(ref,case when arg='tenant' then gen_random_uuid() else w.id end,w.tier,
       case when arg='plan' then 'PLN_wrong' else plan end,
       case when arg='live' then 'live' else 'test' end,
       case when arg='pending' then 'pending' else 'success' end,
       case when arg='currency' then 'USD' else 'ZAR' end,
       case when arg='amount' then w.amount-1 else w.amount end,'SUB_fixture'||w.tier,now(),
       now()+case when arg='period' then interval '40 days' else interval '1 month' end);
     exception when raise_exception or no_data_found then blocked:=true;
     end;
     if not blocked or (public.sandbox_access(w.tier)->>'active')::boolean then raise exception 'Did not reject %',arg; end if;
   end loop;
   if not public.sandbox_settle(ref,w.id,w.tier,plan,'test','success','ZAR',w.amount,'SUB_fixture'||w.tier,now(),now()+interval '1 month')
      then raise exception 'Settlement failed';end if;
   if public.sandbox_settle(ref,w.id,w.tier,plan,'test','success','ZAR',w.amount,'SUB_fixture'||w.tier,now(),now()+interval '32 days')
      then raise exception 'Duplicate settlement';end if;
   a:=public.sandbox_access(w.tier);
   if (a->>'active')::boolean is not true or (a->>'plan') is distinct from w.tier
     or (a->>'enterprise')::boolean is distinct from (w.tier='enterprise')
     or (a->>'pro')::boolean is distinct from (w.tier<>'starter')
     or (a->>'period_end')::timestamptz is distinct from now()+interval '1 month'
   then raise exception 'Incorrect entitlement'; end if;
 end loop;
end $$;
select tier,amount,public.sandbox_access(tier)-'business_id'-'period_end' as verified_access,
 (select count(*) from billing_sandbox.checkouts where workspace_id=w.id and state='paid') paid_rows,
 (select count(*) from billing_sandbox.checkouts where workspace_id=w.id and state='failed') failed_rows
from billing_sandbox.workspaces w order by amount;
rollback;
```
