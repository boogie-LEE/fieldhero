-- Run only on an empty, disconnected local restore as postgres.
-- The runner must explicitly set fieldhero.isolated_test to 'yes' for this session.
-- Supabase user rows are synthetic. No API, external service or real credentials are used.
begin;
set local search_path = public, pg_catalog;
set local statement_timeout = '30s';
do $guard$
begin
  if current_setting('fieldhero.isolated_test',true) is distinct from 'yes'
    or exists(select from auth.users) or exists(select from public.businesses)
    or exists(select from public.subscription_payment_ledger) then
    raise exception 'Requires a marked, empty local database';
  end if;
end $guard$;

-- This tests database settlement after provider verification. Never send the
-- fictional references to a payment processor or use this on a hosted project.
do $billing$
declare
  tier text; price integer; cap integer; founder uuid; org uuid;
  code text; ref text; sub text; buyer text; renewal text; event text;
  flags jsonb; attempt jsonb; result boolean;
begin
  for tier,price,cap in values ('starter',19900,5),('pro',49900,15),('enterprise',99900,null::int) loop
    founder := gen_random_uuid();
    code := 'PLN_test'||tier;
    sub := 'SUB_test'||tier;
    buyer := 'CUS_test'||tier;
    event := 'INV_test'||tier;
    ref := 'fh-sub-'||gen_random_uuid()::text;
    renewal := 'fixture-renewal-'||tier;
    insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
      values(founder,tier||'@example.invalid',now(),jsonb_build_object('business_name','Fictional '||tier));
    select business_id into strict org from business_members where user_id=founder and role='owner';
    if not exists(select from business_subscriptions where business_id=org and status='trial'
      and trial_ends_at=trial_started_at+interval '7 days') then raise exception 'Trial period'; end if;
    update business_subscriptions set trial_started_at=now()-interval '8 days',
      trial_ends_at=now()-interval '1 day',period_end=now()-interval '1 day' where business_id=org;
    set local role service_role;
    attempt := reserve_subscription_checkout(founder,org,tier,code,ref);
    if attempt->>'reference' is distinct from ref or (attempt->>'existing')::boolean is distinct from false
      then raise exception 'Initial reservation'; end if;
    attempt := reserve_subscription_checkout(founder,org,tier,code,'fh-sub-'||gen_random_uuid()::text);
    if attempt->>'reference' is distinct from ref or (attempt->>'existing')::boolean is not true
      then raise exception 'Pending reservation repeated'; end if;
    begin
      perform settle_subscription_payment(ref,org,tier,code,sub,buyer,price-1,now(),now()+interval '30 days',true);
      raise exception 'Incorrect amount accepted';
    exception when raise_exception then
      if sqlerrm<>'Invalid verified payment' then raise; end if;
    end;
    reset role;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',founder,'role','authenticated')::text,true);
    set local role authenticated;
    flags := workspace_billing_status(org);
    if (flags @> '{"active":false,"plan":null,"enterprise":false,"pro":false}') is not true
      then raise exception 'Pending granted access'; end if;
    begin
      insert into customers(business_id,user_id,name) values(org,founder,'Premature write');
      raise exception 'Unpaid write accepted';
    exception when raise_exception then
      if sqlerrm<>'Subscription or plan upgrade required' then raise; end if;
    when insufficient_privilege then null;
    end;
    reset role;
    perform set_config('request.jwt.claims','{}',true);
    set local role service_role;
    -- A historical first payment, a failed renewal and a later successful renewal.
    result := settle_subscription_payment(ref,org,tier,code,sub,buyer,price,now()-interval '29 days',now()+interval '1 day',true);
    if result is not true then raise exception 'Missing activation'; end if;
    result := settle_subscription_payment(ref,org,tier,code,sub,buyer,price,now()-interval '29 days',now()+interval '2 days',true);
    if result is not false then raise exception 'Duplicate activation'; end if;
    perform record_subscription_failure(sub,event,now()-interval '1 hour');
    perform record_subscription_failure(sub,event,now()-interval '1 hour');
    reset role;
    if (select count(*) from subscription_failure_events where business_id=org)<>1
      or not exists(select from business_subscriptions where business_id=org and status='past_due' and period_end=now()+interval '1 day')
      then raise exception 'Failure changed the paid period'; end if;
    set local role service_role;
    result := settle_subscription_payment(renewal,org,tier,code,sub,buyer,price,now(),now()+interval '30 days',false);
    if result is not true then raise exception 'Renewal'; end if;
    result := settle_subscription_payment(renewal,org,tier,code,sub,buyer,price,now(),now()+interval '32 days',false);
    if result is not false then raise exception 'Repeated renewal'; end if;
    perform record_subscription_failure(sub,'INV_stale'||tier,now()-interval '1 minute');
    reset role;
    if (select count(*) from subscription_payment_ledger where business_id=org)<>2
      or (select sum(amount) from subscription_payment_ledger where business_id=org) is distinct from price*2
      or not exists(select from business_subscriptions where business_id=org and status='active' and period_end=now()+interval '30 days')
      then raise exception 'Renewal totals or stale failure'; end if;

    perform set_config('request.jwt.claims',jsonb_build_object('sub',founder,'role','authenticated')::text,true);
    set local role authenticated;
    flags := workspace_billing_status(org);
    if (flags @> jsonb_build_object('plan',tier,'active',true,'employee_limit',cap,
      'pro',tier<>'starter','enterprise',tier='enterprise','internal_testing',false)) is not true
      then raise exception 'Wrong entitlement %',flags; end if;
    insert into customers(business_id,user_id,name) values(org,founder,'Paid workspace');
    insert into employees(business_id,user_id,name) select org,founder,'Person '||i from generate_series(1,coalesce(cap,16)) i;
    if cap is not null then
      begin
        insert into employees(business_id,user_id,name) values(org,founder,'Excess employee');
        raise exception 'Employee cap exceeded';
      exception when raise_exception then
        if sqlerrm not like 'Employee limit reached.%' then raise; end if;
      end;
    end if;
    if (workspace_billing_status(org)->>'staff_count')::integer is distinct from coalesce(cap,16)
      then raise exception 'Staff count'; end if;
    reset role;
    perform set_config('request.jwt.claims','{}',true);
    set local role service_role;
    perform mark_subscription_cancelled(org,sub);
    begin
      perform retire_subscription_link(org,sub);
      raise exception 'Early retirement';
    exception when raise_exception then
      if sqlerrm<>'Paid period or cancellation not resolved' then raise; end if;
    end;
    reset role;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',founder,'role','authenticated')::text,true);
    set local role authenticated;
    if (workspace_billing_status(org) @> jsonb_build_object('plan',tier,'active',true,'status','cancelled')) is not true
      then raise exception 'Loss of prepaid access'; end if;
    reset role;
    -- Move only the test deadline to the boundary without changing the ledger.
    update business_subscriptions set period_end=now() where business_id=org;
    set local role authenticated;
    if (workspace_billing_status(org) @> '{"active":false,"plan":null,"pro":false,"enterprise":false}') is not true
      or exists(select from customers where business_id=org) then raise exception 'Expired access'; end if;
    reset role;
    perform set_config('request.jwt.claims','{}',true);
    set local role service_role;
    perform retire_subscription_link(org,sub);
    reset role;
    if exists(select from provider_subscription_links where business_id=org)
      or not exists(select from subscription_retired_links where business_id=org and subscription_code=sub)
      or (select count(*) from customers where business_id=org)<>1 then raise exception 'Retirement or retention'; end if;
  end loop;
end $billing$;
select plan, amount/100 as monthly_zar, count(*) as distinct_payments, sum(amount)/100 as total_zar
from subscription_payment_ledger group by plan,amount order by amount;
rollback;
