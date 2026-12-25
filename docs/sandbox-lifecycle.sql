-- Apply once, only to the isolated beta project after the initial sandbox schema.
-- This script is deliberately outside the production migration path.
do $$
begin
 if to_regclass('pilot.seats') is null or to_regclass('public.business_subscriptions') is not null
    or to_regclass('billing_sandbox.checkouts') is null then
   raise exception 'Expected isolated billing sandbox';
 end if;
end $$;

alter table billing_sandbox.checkouts
 add column stopped_at timestamptz,
 add column disabled_at timestamptz,
 add column last_failure_at timestamptz;
grant update(stopped_at,disabled_at,last_failure_at) on billing_sandbox.checkouts to service_role;

-- Keep the original checkout and each verified renewal separate.
create table billing_sandbox.renewals (
 reference text primary key check (reference ~ '^[A-Za-z0-9.=_-]{1,150}$'),
 invoice text unique not null check (invoice ~ '^INV_[A-Za-z0-9]+$'),
 subscription_code text not null references billing_sandbox.checkouts(subscription_code),
 paid_at timestamptz not null,
 period_end timestamptz not null check (period_end>paid_at and period_end<=paid_at+interval '35 days'),
 unique (subscription_code,period_end)
);
alter table billing_sandbox.renewals enable row level security;
revoke all on billing_sandbox.renewals from public,anon,authenticated,service_role;
grant select,insert on billing_sandbox.renewals to service_role;
create policy block_browser_billing on billing_sandbox.renewals as restrictive
 for all to anon,authenticated using(false) with check(false);

create function public.sandbox_subscription(p_code text) returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('business_id',w.id,'plan',w.tier,'amount',w.amount,
   'provider_plan',c.provider_plan,'initial_ref',c.reference,'period_end',w.paid_until,
   'current',w.paid_until=coalesce((select max(r.period_end) from billing_sandbox.renewals r
          where r.subscription_code=c.subscription_code),c.period_end))
 from billing_sandbox.checkouts c join billing_sandbox.workspaces w on w.id=c.workspace_id
 where c.subscription_code=p_code and c.state='paid'
$$;

create or replace function public.sandbox_access(p_tier text) returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('business_id',w.id,'plan',case when w.paid_until>now() then w.tier end,
 'active',coalesce(w.paid_until>now(),false),'pro',coalesce(w.paid_until>now() and w.tier in ('pro','enterprise'),false),
 'enterprise',coalesce(w.paid_until>now() and w.tier='enterprise',false),'period_end',w.paid_until,
 'billing_status',case
   when w.paid_until is null then 'inactive'
   when c.disabled_at is not null then 'cancelled'
   when c.stopped_at is not null then case when w.paid_until>now() then 'non-renewing' else 'expired' end
   when c.last_failure_at is not null then 'past_due'
   when w.paid_until<=now() then 'expired' else 'active' end)
 from billing_sandbox.workspaces w left join lateral (
   select a.* from billing_sandbox.checkouts a where a.workspace_id=w.id and a.state='paid'
   order by a.period_end desc limit 1
 ) c on true where w.tier=p_tier
$$;

-- The Edge Function verifies signatures and re-reads Paystack before calling this.
-- Lock in the same order as initial payment. No stop or failure changes paid time.
create function public.sandbox_record_event(p_code text,p_workspace uuid,p_plan text,p_amount integer,
 p_domain text,p_currency text,p_kind text,p_reference text,p_invoice text,p_time timestamptz,p_end timestamptz)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
 w billing_sandbox.workspaces;
 c billing_sandbox.checkouts;
 prior billing_sandbox.renewals;
begin
 select * into strict w from billing_sandbox.workspaces where id=p_workspace for update;
 select * into strict c from billing_sandbox.checkouts where workspace_id=w.id and subscription_code=p_code
   and state='paid' for update;
 if p_domain is distinct from 'test' or p_currency is distinct from 'ZAR' or
    p_plan is distinct from c.provider_plan or p_amount is distinct from w.amount
 then raise exception 'Mismatched test subscription';end if;
 if (public.sandbox_subscription(p_code)->>'current')::boolean is not true then return false;end if;
 if p_kind in ('non-renewing','cancelled') then
   if c.disabled_at is not null or (p_kind='non-renewing' and c.stopped_at is not null) then return false;end if;
   update billing_sandbox.checkouts set stopped_at=coalesce(stopped_at,now()),
      disabled_at=case when p_kind='cancelled' then now() end where reference=c.reference;
   return true;
 end if;
 if p_kind='failed' then
   if p_time is null or p_time>now()+interval '5 minutes' then raise exception 'Invalid failure time';end if;
   if c.stopped_at is not null or p_time<w.paid_until-interval '1 day' or p_time<=c.last_failure_at then return false;end if;
   update billing_sandbox.checkouts set last_failure_at=p_time where reference=c.reference;
   return true;
 end if;
 if p_kind is distinct from 'renewed' or p_reference is null or p_invoice is null
    or p_reference like 'fh-test-%' then raise exception 'Expected a renewal';end if;
 select * into prior from billing_sandbox.renewals where reference=p_reference;
 if found then
   if prior.subscription_code=p_code and prior.invoice=p_invoice then return false;end if;
   raise exception 'Reference conflict';
 end if;
 if c.stopped_at is not null or c.disabled_at is not null or p_time is null or p_end is null
    or p_time<w.paid_until-interval '1 day' or p_time>now()+interval '5 minutes'
    or p_end<=now() or p_end<=w.paid_until or p_end<p_time+interval '25 days' or p_end>p_time+interval '35 days'
 then raise exception 'Unexpected renewal period';end if;
 insert into billing_sandbox.renewals(reference,invoice,subscription_code,paid_at,period_end)
   values(p_reference,p_invoice,p_code,p_time,p_end);
 update billing_sandbox.checkouts set last_failure_at=null where reference=c.reference;
 update billing_sandbox.workspaces set paid_until=p_end where id=w.id;
 return true;
end $$;

revoke all on function public.sandbox_access(text),public.sandbox_subscription(text),
 public.sandbox_record_event(text,uuid,text,integer,text,text,text,text,text,timestamptz,timestamptz)
 from public,anon,authenticated;
grant execute on function public.sandbox_access(text),public.sandbox_subscription(text),
 public.sandbox_record_event(text,uuid,text,integer,text,text,text,text,text,timestamptz,timestamptz)
 to service_role;