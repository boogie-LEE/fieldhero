begin;
create table fieldhero_private.owner_testing_entitlements (
 user_id uuid not null references auth.users(id) on delete cascade,
 business_id uuid not null references public.businesses(id) on delete cascade,
 granted_at timestamptz not null default now(),
 primary key (user_id,business_id)
);
alter table fieldhero_private.owner_testing_entitlements enable row level security;
revoke all on fieldhero_private.owner_testing_entitlements from public,anon,authenticated;
create function fieldhero_private.owner_testing_allowed(p_user uuid,p_business uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists (
  select 1 from fieldhero_private.owner_testing_entitlements e
  join public.business_members m on m.user_id=e.user_id and m.business_id=e.business_id
  join public.platform_admins a on a.user_id=e.user_id
  where e.user_id=p_user and e.business_id=p_business and m.role='owner'
 )
$$;
revoke all on function fieldhero_private.owner_testing_allowed(uuid,uuid) from public,anon,authenticated;
create or replace function fieldhero_private.effective_plan(p_business uuid) returns text language sql stable security definer set search_path='' as $$
 select case when fieldhero_private.owner_testing_allowed(auth.uid(),p_business) then 'enterprise' else (
 select case when status='trial' and trial_ends_at>now() then 'trial'
 when status in ('active','cancelled','past_due') and period_end>now() and plan_code in ('starter','pro','enterprise') then plan_code
 else null end from public.business_subscriptions where business_id=p_business
 ) end
$$;
create or replace function public.workspace_billing_status(p_business uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare s public.business_subscriptions%rowtype; plan text; is_testing boolean;
begin
 if not public.is_business_member(p_business) then raise exception 'Access denied';end if;
 select * into s from public.business_subscriptions where business_id=p_business;
 plan:=fieldhero_private.effective_plan(p_business);
 is_testing:=fieldhero_private.owner_testing_allowed(auth.uid(),p_business);
 return jsonb_build_object('status',case when is_testing then 'internal_testing' else coalesce(s.status,'inactive') end,'plan',plan,'paid_plan',s.plan_code,'trial_ends_at',case when is_testing then null else s.trial_ends_at end,'period_end',case when is_testing then null else s.period_end end,'active',plan is not null,'employee_limit',fieldhero_private.staff_limit(p_business),'staff_count',fieldhero_private.staff_count(p_business),'pro',fieldhero_private.has_feature(p_business,'pro'),'enterprise',fieldhero_private.has_feature(p_business,'enterprise'),'internal_testing',is_testing);
end $$;
-- Preserve the original checkout implementation; deny a new paid reservation for the exact testing user/workspace.
do $$ declare old_def text; new_def text;
begin
 select pg_get_functiondef('public.reserve_subscription_checkout(uuid,uuid,text,text,text)'::regprocedure) into old_def;
 new_def:=replace(old_def,'price:=case p_plan','if fieldhero_private.owner_testing_allowed(p_user,p_business) then raise exception ''Internal testing access does not require a subscription'';end if;'||chr(10)||' price:=case p_plan');
 if old_def=new_def then raise exception 'Unexpected checkout definition';end if;
 execute new_def;
end $$;
-- Keep the owner overview consistent with the complimentary status, without changing provider state.
do $$ declare old_def text; new_def text;
begin
 select pg_get_functiondef('public.subscription_owner_overview(uuid)'::regprocedure) into old_def;
 new_def:=replace(old_def,'select * into s from public.business_subscriptions where business_id=p_business;', 'if fieldhero_private.owner_testing_allowed(auth.uid(),p_business) then return jsonb_build_object(''status'',''internal_testing'',''trial_ends_at'',null,''period_end'',null,''failure_at'',null,''change'',null,''linked'',false);end if;'||chr(10)||' select * into s from public.business_subscriptions where business_id=p_business;');
 if old_def=new_def then raise exception 'Unexpected owner overview definition';end if;
 execute new_def;
end $$;
commit;