begin;
create table public.platform_workspace_activity (
 business_id uuid not null references public.businesses(id) on delete cascade,
 activity_day date not null,
 last_seen_at timestamptz not null default now(),
 primary key(business_id,activity_day)
);
alter table public.platform_workspace_activity enable row level security;
revoke all on public.platform_workspace_activity from anon,authenticated;
create index platform_workspace_activity_day_idx on public.platform_workspace_activity(activity_day);
create function public.record_workspace_activity()
returns void language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
 if auth.uid() is null then return; end if;
 select business_id into target from public.business_members where user_id=auth.uid() order by created_at,business_id limit 1;
 if target is null then return; end if;
 insert into public.platform_workspace_activity(business_id,activity_day,last_seen_at)
 values(target,(now() at time zone 'UTC')::date,now())
 on conflict(business_id,activity_day) do update set last_seen_at=excluded.last_seen_at
 where public.platform_workspace_activity.last_seen_at < now()-interval '15 minutes';
end;
$$;
create function public.platform_usage_summary()
returns jsonb language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'UTC')::date;
begin
 if not public.is_platform_admin() then raise exception 'Access denied'; end if;
 return jsonb_build_object(
 'registered_businesses',(select count(*) from public.businesses),
 'new_businesses_30d',(select count(*) from public.businesses where created_at>=now()-interval '30 days'),
 'active_today',(select count(*) from public.platform_workspace_activity where activity_day=today),
 'active_7d',(select count(distinct business_id) from public.platform_workspace_activity where activity_day between today-6 and today),
 'active_30d',(select count(distinct business_id) from public.platform_workspace_activity where activity_day between today-29 and today),
 'active_previous_30d',(select count(distinct business_id) from public.platform_workspace_activity where activity_day between today-59 and today-30),
 'tracked_since',(select min(activity_day) from public.platform_workspace_activity),
 'customers',(select count(*) from public.customers),
 'jobs',(select count(*) from public.jobs),
 'invoices',(select count(*) from public.invoices),
 'quotes',(select count(*) from public.quotes),
 'inventory_items',(select count(*) from public.inventory_items where archived_at is null),
 'timesheets',(select count(*) from public.employee_timesheets),
 'portal_links',(select count(*) from public.customer_portal_links where revoked_at is null and expires_at>now()),
 'subscription_breakdown',coalesce((select jsonb_agg(to_jsonb(x)) from (select coalesce(s.status,'inactive') as status,count(*) as total from public.businesses b left join public.business_subscriptions s on s.business_id=b.id group by coalesce(s.status,'inactive')) x),'[]'::jsonb),
 'daily',coalesce((select jsonb_agg(jsonb_build_object('day',d.day,'active',coalesce(a.total,0),'new',coalesce(n.total,0)) order by d.day) from
 (select today-i as day from generate_series(0,29) i) d
 left join (select activity_day,count(*) as total from public.platform_workspace_activity where activity_day>=today-29 group by activity_day) a on a.activity_day=d.day
 left join (select (created_at at time zone 'UTC')::date as day,count(*) as total from public.businesses where created_at>=(today-29)::timestamp at time zone 'UTC' group by 1) n on n.day=d.day),'[]'::jsonb)
 );
end;
$$;
create function public.platform_business_usage(p_business uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not public.is_platform_admin() then raise exception 'Access denied'; end if;
 if not exists(select 1 from public.businesses where id=p_business) then raise exception 'Business unavailable'; end if;
 return jsonb_build_object(
 'last_seen',(select max(last_seen_at) from public.platform_workspace_activity where business_id=p_business),
 'active_days_30d',(select count(*) from public.platform_workspace_activity where business_id=p_business and activity_day between (now() at time zone 'UTC')::date-29 and (now() at time zone 'UTC')::date),
 'customers',(select count(*) from public.customers where business_id=p_business),
 'jobs',(select count(*) from public.jobs where business_id=p_business),
 'quotes',(select count(*) from public.quotes where business_id=p_business),
 'invoices',(select count(*) from public.invoices where business_id=p_business),
 'employees',(select count(*) from public.employees where business_id=p_business and active),
 'inventory_items',(select count(*) from public.inventory_items where business_id=p_business and archived_at is null),
 'timesheets',(select count(*) from public.employee_timesheets where business_id=p_business));
end;
$$;
revoke all on function public.record_workspace_activity(),public.platform_usage_summary(),public.platform_business_usage(uuid) from public,anon;
grant execute on function public.record_workspace_activity(),public.platform_usage_summary(),public.platform_business_usage(uuid) to authenticated;
commit;
