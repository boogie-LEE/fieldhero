begin;
create schema if not exists fieldhero_private;
revoke all on schema fieldhero_private from public,anon,authenticated;
alter table public.business_subscriptions add column trial_started_at timestamptz;
alter table public.business_subscriptions add column trial_ends_at timestamptz;
insert into public.business_subscriptions(business_id,status,plan_code,trial_started_at,trial_ends_at,period_end)
select id,'trial',null,now(),now()+interval '7 days',now()+interval '7 days' from public.businesses on conflict do nothing;
create function fieldhero_private.start_business_trial() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.business_subscriptions(business_id,status,trial_started_at,trial_ends_at,period_end)
 values(new.id,'trial',now(),now()+interval '7 days',now()+interval '7 days') on conflict do nothing;
 return new;
end $$;
create trigger start_business_trial after insert on public.businesses for each row execute function fieldhero_private.start_business_trial();
create function fieldhero_private.effective_plan(p_business uuid) returns text language sql stable security definer set search_path='' as $$
 select case when status='trial' and trial_ends_at>now() then 'trial'
 when status in ('active','cancelled','past_due') and period_end>now() and plan_code in ('starter','pro','enterprise') then plan_code
 else null end from public.business_subscriptions where business_id=p_business
$$;
create function fieldhero_private.has_feature(p_business uuid,p_feature text) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(case fieldhero_private.effective_plan(p_business)
 when 'trial' then p_feature in ('core','pro','enterprise')
 when 'enterprise' then p_feature in ('core','pro','enterprise')
 when 'pro' then p_feature in ('core','pro')
 when 'starter' then p_feature='core' else false end,false)
$$;
create function public.billing_feature_allowed(p_business uuid,p_feature text) returns boolean language sql stable security definer set search_path='' as $$
 select public.is_business_member(p_business) and fieldhero_private.has_feature(p_business,p_feature)
$$;
create function fieldhero_private.staff_limit(p_business uuid) returns integer language sql stable security definer set search_path='' as $$
 select case fieldhero_private.effective_plan(p_business) when 'starter' then 5 when 'pro' then 15 when 'trial' then 15 when 'enterprise' then null else 0 end
$$;
-- Active employee records and non-owner members share a seat when linked or when they have the same email.
create function fieldhero_private.staff_count(p_business uuid) returns integer language sql stable security definer set search_path='' as $$
 select count(*)::integer from (
 select coalesce('u:'||e.auth_user_id::text,'e:'||nullif(lower(trim(e.email)),''),'p:'||e.id::text) as seat
 from public.employees e where e.business_id=p_business and e.active is true
 union
 select case when exists(select 1 from public.employees e where e.business_id=p_business and e.active is true and e.auth_user_id=m.user_id) then 'u:'||m.user_id::text
 else coalesce('e:'||nullif(lower(trim(u.email)),''),'u:'||m.user_id::text) end
 from public.business_members m join auth.users u on u.id=m.user_id where m.business_id=p_business and m.role<>'owner'
 ) s
$$;
create function fieldhero_private.check_staff_limit() returns trigger language plpgsql security definer set search_path='' as $$
declare lim int;
begin
 if tg_table_name='employees' then
  if new.active is not true then return new;end if;
  if tg_op='UPDATE' and old.active is true and new.auth_user_id is not distinct from old.auth_user_id and new.email is not distinct from old.email then return new;end if;
 else
  if new.role='owner' then return new;end if;
  if tg_op='UPDATE' and old.role<>'owner' and new.user_id=old.user_id then return new;end if;
 end if;
 perform 1 from public.businesses where id=new.business_id for update;
 lim:=fieldhero_private.staff_limit(new.business_id);
 if lim is not null and fieldhero_private.staff_count(new.business_id)>lim then raise exception 'Employee limit reached. Upgrade your plan or remove unused staff access.';end if;
 return new;
end $$;
create trigger employees_billing_limit after insert or update on public.employees for each row execute function fieldhero_private.check_staff_limit();
create trigger members_billing_limit after insert or update on public.business_members for each row execute function fieldhero_private.check_staff_limit();
create function public.workspace_billing_status(p_business uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare s public.business_subscriptions%rowtype; plan text;
begin
 if not public.is_business_member(p_business) then raise exception 'Access denied';end if;
 select * into s from public.business_subscriptions where business_id=p_business;
 plan:=fieldhero_private.effective_plan(p_business);
 return jsonb_build_object('status',coalesce(s.status,'inactive'),'plan',plan,'paid_plan',s.plan_code,'trial_ends_at',s.trial_ends_at,'period_end',s.period_end,'active',plan is not null,'employee_limit',fieldhero_private.staff_limit(p_business),'staff_count',fieldhero_private.staff_count(p_business),'pro',fieldhero_private.has_feature(p_business,'pro'),'enterprise',fieldhero_private.has_feature(p_business,'enterprise'));
end $$;
revoke all on function public.workspace_billing_status(uuid),public.billing_feature_allowed(uuid,text) from public,anon,authenticated;
grant execute on function public.workspace_billing_status(uuid),public.billing_feature_allowed(uuid,text) to authenticated;
grant execute on function public.billing_feature_allowed(uuid,text) to service_role;
-- Restrictive RLS policies are ANDed with existing tenant policies.
do $$ declare t text; feature text;
begin
 foreach t in array array['customers','jobs','quotes','invoices','employees','company_announcements','announcement_reads','expenses','invoice_payment_history','inventory_items','inventory_movements','employee_timesheets','quote_acceptances'] loop
 feature:=case when t in ('expenses','invoice_payment_history','inventory_items','inventory_movements','employee_timesheets','quote_acceptances') then 'pro' else 'core' end;
 execute format('create policy billing_access on public.%I as restrictive for all to authenticated using(public.billing_feature_allowed(business_id,%L)) with check(public.billing_feature_allowed(business_id,%L))',t,feature,feature);
 end loop;
end $$;
-- Definer RPCs still need enforcement because they bypass RLS. Trigger covers data writes, including employee job changes.
create function fieldhero_private.require_feature_write() returns trigger language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
 target:=case when tg_op='DELETE' then old.business_id else new.business_id end;
 -- Allow trusted maintenance when there is no user session, except invitation/profile limits enforced separately.
 if auth.uid() is not null and not fieldhero_private.has_feature(target,tg_argv[0]) then raise exception 'Subscription or plan upgrade required';end if;
 if tg_op='DELETE' then return old;end if;
 return new;
end $$;
do $$ declare t text; feature text;
begin
 foreach t in array array['customers','jobs','quotes','invoices','company_announcements','announcement_reads','expenses','inventory_items','inventory_movements','employee_timesheets','quote_acceptances','customer_portal_links'] loop
 feature:=case when t in ('expenses','inventory_items','inventory_movements','employee_timesheets','quote_acceptances','customer_portal_links') then 'pro' else 'core' end;
 execute format('create trigger billing_write_guard before insert or update or delete on public.%I for each row execute function fieldhero_private.require_feature_write(%L)',t,feature);
 end loop;
end $$;
-- Existing manager authorization also checks core entitlement; billing records remain accessible to members via their status RPC.
create or replace function public.can_manage_business(target_business_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select fieldhero_private.has_feature(target_business_id,'core') and exists(select 1 from public.business_members m where m.business_id=target_business_id and m.user_id=auth.uid() and m.role in ('owner','admin','manager'))
$$;
alter policy subscriptions_read on public.business_subscriptions using(public.is_business_member(business_id));
create or replace function public.can_access_job_photo(target_business_id uuid,target_job_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select fieldhero_private.has_feature(target_business_id,'core') and (public.can_manage_business(target_business_id) or exists(select 1 from public.jobs j join public.employees e on e.id=j.assigned_employee_id and e.business_id=j.business_id where j.id=target_job_id and j.business_id=target_business_id and e.active is true and e.auth_user_id=auth.uid() and public.is_business_member(target_business_id)))
$$;
-- Guard non-RLS read paths and the service-role push claim.
do $$ declare definition text; changed text; f record;
begin
 for f in select p.oid,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('announcement_inbox','customer_portal_view','list_customer_portal_links','claim_announcement_push') loop
 definition:=pg_get_functiondef(f.oid);
 if f.proname='announcement_inbox' then changed:=replace(definition,'if auth.uid() is null or not public.is_business_member(p_business)','if not fieldhero_private.has_feature(p_business,''core'') or auth.uid() is null or not public.is_business_member(p_business)');
 elsif f.proname='customer_portal_view' then changed:=replace(definition,'if not found then return null; end if;','if not found or not fieldhero_private.has_feature(l.business_id,''pro'') then return null; end if;');
 elsif f.proname='list_customer_portal_links' then changed:=replace(definition,'if auth.uid() is null or not public.can_manage_business(p_business)','if not fieldhero_private.has_feature(p_business,''pro'') or auth.uid() is null or not public.can_manage_business(p_business)');
 else changed:=replace(definition,'if not exists(select 1 from public.business_members','if not fieldhero_private.has_feature(p_business,''enterprise'') or not exists(select 1 from public.business_members');
 end if;
 if changed=definition then raise exception 'Unexpected function definition: %',f.proname;end if;
 execute changed;
 end loop;
end $$;
commit;