begin;
create table public.subscription_change_requests (
 business_id uuid primary key references public.businesses(id) on delete cascade,
 requested_by uuid not null references auth.users(id),
 target_plan text not null check(target_plan in ('starter','pro','enterprise')),
 requested_at timestamptz not null default now(),
 status text not null default 'requested' check(status in ('requested','ready','completed','withdrawn'))
);
create table public.subscription_failure_events (
 invoice_code text primary key, business_id uuid not null references public.businesses(id) on delete cascade,
 subscription_code text not null, failed_at timestamptz not null, recorded_at timestamptz not null default now()
);
create table public.subscription_retired_links (
 subscription_code text primary key, business_id uuid not null references public.businesses(id),
 plan text not null, retired_at timestamptz not null default now()
);
create table public.workspace_export_audit (
 id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id),
 actor_id uuid not null,created_at timestamptz not null default now(),section text not null
);
create table public.offline_edit_operations (
 id uuid primary key,business_id uuid not null references public.businesses(id),actor_id uuid not null,
 payload jsonb not null, created_at timestamptz not null default now()
);
alter table public.subscription_change_requests enable row level security;
alter table public.subscription_failure_events enable row level security;
alter table public.subscription_retired_links enable row level security;
alter table public.workspace_export_audit enable row level security;
alter table public.offline_edit_operations enable row level security;
revoke all on public.subscription_change_requests,public.subscription_failure_events,public.subscription_retired_links,public.workspace_export_audit,public.offline_edit_operations from public,anon,authenticated;
grant select on public.subscription_change_requests,public.subscription_retired_links to service_role;
create function fieldhero_private.billing_owner(p_business uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.business_members where business_id=p_business and user_id=auth.uid() and role in ('owner','admin'))
$$;
create function public.request_subscription_change(p_business uuid,p_plan text) returns void language plpgsql security definer set search_path='' as $$
declare lim int; current_plan text;
begin
 if not fieldhero_private.billing_owner(p_business) then raise exception 'Access denied';end if;
 if p_plan not in ('starter','pro','enterprise') or p_plan is null then raise exception 'Invalid plan';end if;
 perform 1 from public.businesses where id=p_business for update;
 if exists(select 1 from public.subscription_checkout_attempts where business_id=p_business and state='pending') then raise exception 'Resolve pending checkout first';end if;
 select plan into current_plan from public.provider_subscription_links where business_id=p_business;
 if current_plan is null then raise exception 'No linked paid subscription';end if;
 if current_plan=p_plan then raise exception 'Already on this plan';end if;
 lim:=case p_plan when 'starter' then 5 when 'pro' then 15 else null end;
 if lim is not null and fieldhero_private.staff_count(p_business)>lim then raise exception 'Reduce staff before requesting this plan';end if;
 insert into public.subscription_change_requests(business_id,requested_by,target_plan) values(p_business,auth.uid(),p_plan)
 on conflict(business_id) do update set requested_by=excluded.requested_by,target_plan=excluded.target_plan,status='requested',requested_at=now();
end $$;
create function public.subscription_owner_overview(p_business uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare s public.business_subscriptions%rowtype; l public.provider_subscription_links%rowtype; r public.subscription_change_requests%rowtype; failure timestamptz;
begin
 if not fieldhero_private.billing_owner(p_business) then raise exception 'Access denied';end if;
 select * into s from public.business_subscriptions where business_id=p_business;
 select * into l from public.provider_subscription_links where business_id=p_business;
 select * into r from public.subscription_change_requests where business_id=p_business;
 select max(failed_at) into failure from public.subscription_failure_events where business_id=p_business and subscription_code=l.subscription_code and failed_at>l.last_paid_at;
 return jsonb_build_object('trial_ends_at',s.trial_ends_at,'status',s.status,'period_end',s.period_end,'failure_at',failure,'change',case when r.status in ('requested','ready') then jsonb_build_object('plan',r.target_plan,'status',r.status,'requested_at',r.requested_at) else null end,'linked',l.business_id is not null);
end $$;
create function public.record_subscription_failure(p_subscription text,p_invoice text,p_failed_at timestamptz) returns void language plpgsql security definer set search_path='' as $$
declare l public.provider_subscription_links%rowtype;
begin
 if p_invoice is null or p_invoice !~ '^INV_[A-Za-z0-9]+$' or p_failed_at is null or p_failed_at>now()+interval '10 minutes' then raise exception 'Invalid event';end if;
 select * into l from public.provider_subscription_links where subscription_code=p_subscription;
 if not found then return;end if;
 perform 1 from public.businesses where id=l.business_id for update;
 select * into l from public.provider_subscription_links where subscription_code=p_subscription;
 if not found then return;end if;
 insert into public.subscription_failure_events(invoice_code,business_id,subscription_code,failed_at) values(p_invoice,l.business_id,p_subscription,p_failed_at) on conflict do nothing;
 if found and p_failed_at>l.last_paid_at then
 update public.business_subscriptions set status='past_due' where business_id=l.business_id and provider_reference=p_subscription and status='active';
 end if;
end $$;
-- Called only after a fresh authenticated provider lookup proves the old subscription is terminal.
create function public.retire_subscription_link(p_business uuid,p_subscription text) returns void language plpgsql security definer set search_path='' as $$
declare l public.provider_subscription_links%rowtype; s public.business_subscriptions%rowtype;
begin
 perform 1 from public.businesses where id=p_business for update;
 select * into l from public.provider_subscription_links where business_id=p_business and subscription_code=p_subscription for update;
 if not found then raise exception 'Link changed';end if;
 select * into s from public.business_subscriptions where business_id=p_business for update;
 if s.period_end is null or s.period_end>now() or s.status<>'cancelled' or s.provider_reference<>p_subscription then raise exception 'Paid period or cancellation not resolved';end if;
 if exists(select 1 from public.subscription_checkout_attempts where business_id=p_business and state='pending') then raise exception 'Pending checkout';end if;
 insert into public.subscription_retired_links(subscription_code,business_id,plan) values(p_subscription,p_business,l.plan);
 delete from public.provider_subscription_links where business_id=p_business and subscription_code=p_subscription;
 update public.subscription_change_requests set status='ready' where business_id=p_business and status='requested';
end $$;
create function fieldhero_private.complete_plan_change() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='active' and new.plan_code is not null then
 update public.subscription_change_requests set status=case when target_plan=new.plan_code then 'completed' else 'withdrawn' end where business_id=new.business_id and status in ('requested','ready');
 end if;return new;
end $$;
create trigger complete_plan_change after update on public.business_subscriptions for each row execute function fieldhero_private.complete_plan_change();
create function public.platform_revenue_summary() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_platform_admin() then raise exception 'Access denied';end if;
 return jsonb_build_object(
 'gross_lifetime_cents',(select coalesce(sum(amount),0) from public.subscription_payment_ledger),
 'gross_30d_cents',(select coalesce(sum(amount),0) from public.subscription_payment_ledger where paid_at>=now()-interval '30 days'),
 'mrr_estimate_cents',(select coalesce(sum(case plan_code when 'starter' then 19900 when 'pro' then 49900 when 'enterprise' then 99900 else 0 end),0) from public.business_subscriptions where status='active' and period_end>now()),
 'active_trials',(select count(*) from public.business_subscriptions where status='trial' and trial_ends_at>now()),
 'expiring_trials',(select count(*) from public.business_subscriptions where status='trial' and trial_ends_at between now() and now()+interval '3 days'),
 'failed_renewals',(select count(*) from public.business_subscriptions where status='past_due'),
 'expired',(select count(*) from public.business_subscriptions where coalesce(period_end,trial_ends_at)<=now()),
 'plans',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (select plan_code,count(*) as businesses from public.business_subscriptions where status='active' and period_end>now() group by plan_code)x),
 'months',(select jsonb_agg(jsonb_build_object('month',to_char(m,'YYYY-MM'),'gross_cents',coalesce((select sum(amount) from public.subscription_payment_ledger where paid_at>=m and paid_at<m+interval '1 month'),0)) order by m) from generate_series(date_trunc('month',now())-interval '5 months',date_trunc('month',now()),interval '1 month') m)
 );
end $$;
-- Read-only export remains accessible when the subscription expires. Never export secrets or link tokens.
create function public.export_workspace_section(p_business uuid,p_section text) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; total int; actor uuid:=auth.uid();
begin
 if not fieldhero_private.billing_owner(p_business) then raise exception 'Access denied';end if;
 if p_section='business' then
 select jsonb_build_array(to_jsonb(b)) into result from public.businesses b where id=p_business;
 elsif p_section=any(array['customers','employees','jobs','quotes','invoices','expenses','inventory_items','inventory_movements','employee_timesheets','company_announcements','invoice_payment_history','quote_acceptances']) then
 execute format('select count(*) from (select 1 from public.%I where business_id=$1 limit 5001)x',p_section) into total using p_business;
 if total>5000 then raise exception 'Section too large for self-service export; request a secure assisted export';end if;
 execute format('select coalesce(jsonb_agg(to_jsonb(x)),''[]''::jsonb) from (select * from public.%I where business_id=$1)x',p_section) into result using p_business;
 else raise exception 'Invalid export section';end if;
 if pg_column_size(result)>12000000 then raise exception 'Export section exceeds the safe download limit';end if;
 insert into public.workspace_export_audit(business_id,actor_id,section) values(p_business,actor,p_section);
 return result;
end $$;
create function public.employee_invitation_status(p_business uuid) returns table(email text,role text,expires_at timestamptz,accepted_at timestamptz) language plpgsql stable security definer set search_path='' as $$
begin
 if not public.can_manage_business(p_business) then raise exception 'Access denied';end if;
 return query select i.email,i.role,i.expires_at,i.accepted_at from public.business_invites i where i.business_id=p_business order by i.created_at desc limit 200;
end $$;
-- Offline writes: exact server-side compare-and-set plus durable retry identity.
create function public.sync_offline_edit(p_business uuid,p_operation uuid,p_kind text,p_target uuid,p_base jsonb,p_patch jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); payload jsonb; previous public.offline_edit_operations%rowtype; j public.jobs%rowtype; c public.customers%rowtype; manage boolean;
begin
 if actor is null or not public.billing_feature_allowed(p_business,'enterprise') then raise exception 'Offline access denied';end if;
 if p_operation is null or p_target is null or p_base is null or p_patch is null or jsonb_typeof(p_base)<>'object' or jsonb_typeof(p_patch)<>'object' or pg_column_size(p_patch)>10000 then raise exception 'Invalid edit';end if;
 manage:=public.can_manage_business(p_business);
 payload:=jsonb_build_object('kind',p_kind,'target',p_target,'base',p_base,'patch',p_patch);
 perform 1 from public.businesses where id=p_business for update;
 select * into previous from public.offline_edit_operations where id=p_operation;
 if found then
 if previous.business_id=p_business and previous.actor_id=actor and previous.payload=payload then return jsonb_build_object('saved',true,'alreadySaved',true);end if;
 raise exception 'Operation identity conflict';
 end if;
 if p_kind='job_status' then
 select * into j from public.jobs where business_id=p_business and id=p_target for update;
 if not found or not (manage or exists(select 1 from public.employees e join public.business_members m on m.business_id=e.business_id and m.user_id=e.auth_user_id where e.business_id=p_business and e.id=j.assigned_employee_id and e.active and e.auth_user_id=actor and m.role='employee')) then raise exception 'Job unavailable';end if;
 if p_base<>jsonb_build_object('status',j.status) then raise exception 'Conflict: job changed online';end if;
 if p_patch<>jsonb_build_object('status',p_patch->>'status') or coalesce(p_patch->>'status','') not in ('scheduled','in-progress','completed','cancelled') then raise exception 'Invalid job status';end if;
 update public.jobs set status=p_patch->>'status' where id=p_target and business_id=p_business;
 elsif p_kind='customer_name' and manage then
 select * into c from public.customers where business_id=p_business and id=p_target for update;
 if not found then raise exception 'Customer unavailable';end if;
 if p_base<>jsonb_build_object('name',c.name) then raise exception 'Conflict: customer changed online';end if;
 if p_patch<>jsonb_build_object('name',p_patch->>'name') or length(trim(coalesce(p_patch->>'name',''))) not between 1 and 200 then raise exception 'Invalid customer name';end if;
 update public.customers set name=trim(p_patch->>'name') where id=p_target and business_id=p_business;
 else raise exception 'Unsupported edit';end if;
 insert into public.offline_edit_operations(id,business_id,actor_id,payload) values(p_operation,p_business,actor,payload);
 return jsonb_build_object('saved',true);
end $$;
revoke all on function public.request_subscription_change(uuid,text),public.subscription_owner_overview(uuid),public.record_subscription_failure(text,text,timestamptz),public.retire_subscription_link(uuid,text),public.platform_revenue_summary(),public.export_workspace_section(uuid,text),public.employee_invitation_status(uuid),public.sync_offline_edit(uuid,uuid,text,uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.request_subscription_change(uuid,text),public.subscription_owner_overview(uuid),public.platform_revenue_summary(),public.export_workspace_section(uuid,text),public.employee_invitation_status(uuid),public.sync_offline_edit(uuid,uuid,text,uuid,jsonb,jsonb) to authenticated;
grant execute on function public.record_subscription_failure(text,text,timestamptz),public.retire_subscription_link(uuid,text) to service_role;
commit;