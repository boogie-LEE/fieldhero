begin;
-- Count active profiles separately too, so duplicate email addresses cannot bypass the limit.
create or replace function fieldhero_private.staff_count(p_business uuid) returns integer language sql stable security definer set search_path='' as $$
 select greatest((select count(*) from public.employees where business_id=p_business and active is true),(select count(*) from (
 select coalesce('u:'||e.auth_user_id::text,'e:'||nullif(lower(trim(e.email)),''),'p:'||e.id::text) as seat
 from public.employees e where e.business_id=p_business and e.active is true
 union
 select case when exists(select 1 from public.employees e where e.business_id=p_business and e.active is true and e.auth_user_id=m.user_id) then 'u:'||m.user_id::text
 else coalesce('e:'||nullif(lower(trim(u.email)),''),'u:'||m.user_id::text) end
 from public.business_members m join auth.users u on u.id=m.user_id where m.business_id=p_business and m.role<>'owner'
 ) s))::integer
$$;
create table public.subscription_checkout_attempts(
 reference text primary key, business_id uuid not null references public.businesses(id), user_id uuid not null references auth.users(id), email text not null,
 plan text not null check(plan in ('starter','pro','enterprise')), provider_plan text not null, amount integer not null,
 state text not null default 'pending' check(state in ('pending','paid','closed')), checkout_url text, created_at timestamptz not null default now()
);
create unique index billing_one_pending on public.subscription_checkout_attempts(business_id) where state='pending';
create table public.subscription_payment_ledger(
 reference text primary key,business_id uuid not null references public.businesses(id),plan text not null,
 amount integer not null,currency text not null check(currency='ZAR'),paid_at timestamptz not null,period_end timestamptz not null,
 provider_subscription text not null,created_at timestamptz not null default now()
);
create table public.provider_subscription_links(
 business_id uuid primary key references public.businesses(id),subscription_code text not null unique,customer_code text not null,provider_plan text not null,
 plan text not null check(plan in ('starter','pro','enterprise')),amount integer not null,last_paid_at timestamptz not null
);
alter table public.subscription_checkout_attempts enable row level security;
alter table public.subscription_payment_ledger enable row level security;
alter table public.provider_subscription_links enable row level security;
revoke all on public.subscription_checkout_attempts,public.subscription_payment_ledger,public.provider_subscription_links from public,anon,authenticated;
grant select,insert,update on public.subscription_checkout_attempts to service_role;
grant select on public.provider_subscription_links,public.subscription_payment_ledger to service_role;
create function public.reserve_subscription_checkout(p_user uuid,p_business uuid,p_plan text,p_provider_plan text,p_reference text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.business_subscriptions%rowtype; a public.subscription_checkout_attempts%rowtype; e text; lim int; price int;
begin
 if not exists(select 1 from public.business_members where business_id=p_business and user_id=p_user and role in ('owner','admin')) then raise exception 'Billing access denied';end if;
 price:=case p_plan when 'starter' then 19900 when 'pro' then 49900 when 'enterprise' then 99900 else null end;
 lim:=case p_plan when 'starter' then 5 when 'pro' then 15 else null end;
 if price is null or p_reference !~ '^fh-sub-[a-f0-9-]{36}$' or p_provider_plan !~ '^PLN_[A-Za-z0-9]+$' then raise exception 'Invalid checkout';end if;
 perform 1 from public.businesses where id=p_business for update;
 select * into s from public.business_subscriptions where business_id=p_business;
 if exists(select 1 from public.provider_subscription_links where business_id=p_business) then raise exception 'Manage your existing subscription before creating another. Contact support for plan changes.';end if;
 if s.status='trial' and s.trial_ends_at>now() then raise exception 'Your free trial is still active. Subscribe when your trial ends.';end if;
 if s.status in ('active','cancelled','past_due') and s.period_end>now() then raise exception 'A paid period is already active';end if;
 if lim is not null and fieldhero_private.staff_count(p_business)>lim then raise exception 'Remove excess staff before selecting this plan';end if;
 select * into a from public.subscription_checkout_attempts where business_id=p_business and state='pending';
 if found then
 if a.user_id<>p_user or a.plan<>p_plan then raise exception 'A checkout is already pending; contact support before starting another';end if;
 return jsonb_build_object('reference',a.reference,'url',a.checkout_url,'existing',true);
 end if;
 select email into e from auth.users where id=p_user and email_confirmed_at is not null;
 if e is null then raise exception 'Confirm your email first';end if;
 insert into public.subscription_checkout_attempts(reference,business_id,user_id,email,plan,provider_plan,amount) values(p_reference,p_business,p_user,lower(e),p_plan,p_provider_plan,price);
 return jsonb_build_object('reference',p_reference,'existing',false);
end $$;
create function public.settle_subscription_payment(p_reference text,p_business uuid,p_plan text,p_provider_plan text,p_subscription text,p_customer text,p_amount integer,p_paid_at timestamptz,p_period_end timestamptz,p_initial boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare a public.subscription_checkout_attempts%rowtype; l public.provider_subscription_links%rowtype;
begin
 if p_amount is distinct from (case p_plan when 'starter' then 19900 when 'pro' then 49900 when 'enterprise' then 99900 else null end) or p_amount is null or p_paid_at is null or p_period_end is null or p_period_end<=p_paid_at or p_period_end>p_paid_at+interval '35 days' or p_paid_at>now()+interval '10 minutes' or p_subscription !~ '^SUB_[A-Za-z0-9]+$' or p_customer !~ '^CUS_[A-Za-z0-9]+$' then raise exception 'Invalid verified payment';end if;
 perform 1 from public.businesses where id=p_business for update;
 if exists(select 1 from public.subscription_payment_ledger where reference=p_reference and business_id=p_business) then return false;end if;
 select * into l from public.provider_subscription_links where business_id=p_business;
 if p_initial then
 select * into a from public.subscription_checkout_attempts where reference=p_reference and business_id=p_business and state='pending' for update;
 if not found or a.plan<>p_plan or a.provider_plan<>p_provider_plan or a.amount<>p_amount then raise exception 'Checkout mismatch';end if;
 if l.business_id is not null then raise exception 'Existing subscription must be reconciled';end if;
 insert into public.provider_subscription_links(business_id,subscription_code,customer_code,provider_plan,plan,amount,last_paid_at) values(p_business,p_subscription,p_customer,p_provider_plan,p_plan,p_amount,p_paid_at);
 update public.subscription_checkout_attempts set state='paid' where reference=p_reference;
 else
 if l.business_id is null or l.subscription_code<>p_subscription or l.customer_code<>p_customer or l.provider_plan<>p_provider_plan or l.plan<>p_plan or l.amount<>p_amount or p_paid_at<=l.last_paid_at then raise exception 'Renewal mismatch or stale payment';end if;
 update public.provider_subscription_links set last_paid_at=p_paid_at where business_id=p_business;
 end if;
 insert into public.subscription_payment_ledger(reference,business_id,plan,amount,currency,paid_at,period_end,provider_subscription) values(p_reference,p_business,p_plan,p_amount,'ZAR',p_paid_at,p_period_end,p_subscription);
 update public.business_subscriptions set status='active',plan_code=p_plan,provider_reference=p_subscription,period_end=greatest(coalesce(period_end,p_period_end),p_period_end) where business_id=p_business;
 return true;
end $$;
create function public.mark_subscription_cancelled(p_business uuid,p_subscription text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.provider_subscription_links where business_id=p_business and subscription_code=p_subscription) then raise exception 'Unknown subscription';end if;
 update public.business_subscriptions set status='cancelled' where business_id=p_business and provider_reference=p_subscription;
end $$;
revoke all on function public.reserve_subscription_checkout(uuid,uuid,text,text,text),public.settle_subscription_payment(text,uuid,text,text,text,text,integer,timestamptz,timestamptz,boolean),public.mark_subscription_cancelled(uuid,text) from public,anon,authenticated;
grant execute on function public.reserve_subscription_checkout(uuid,uuid,text,text,text),public.settle_subscription_payment(text,uuid,text,text,text,text,integer,timestamptz,timestamptz,boolean),public.mark_subscription_cancelled(uuid,text) to service_role;
commit;