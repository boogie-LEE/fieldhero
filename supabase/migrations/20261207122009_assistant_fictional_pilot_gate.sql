create table fieldhero_private.assistant_pilot_workspaces (business_id uuid primary key references public.businesses(id) on delete cascade, enabled_at timestamptz not null default now());
alter table fieldhero_private.assistant_pilot_workspaces enable row level security;
revoke all on fieldhero_private.assistant_pilot_workspaces from public,anon,authenticated;
create or replace function public.assistant_pilot_allowed(p_business uuid) returns boolean language sql stable security definer set search_path='' as $$
 select public.can_manage_business(p_business) and public.billing_feature_allowed(p_business,'enterprise') and exists(select 1 from fieldhero_private.assistant_pilot_workspaces where business_id=p_business)
$$;
revoke all on function public.assistant_pilot_allowed(uuid) from public,anon,authenticated;
grant execute on function public.assistant_pilot_allowed(uuid) to authenticated;
create or replace function public.assistant_usage(p_business uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare n int;next_reset timestamptz;begin
 if not public.can_manage_business(p_business) or not public.billing_feature_allowed(p_business,'enterprise') then raise exception 'Access denied';end if;
 select count(*),min(created_at)+interval '24 hours' into n,next_reset from public.assistant_requests where business_id=p_business and created_at>now()-interval '24 hours';
 return jsonb_build_object('used',n,'limit',30,'remaining',greatest(0,30-n),'next_release_at',next_reset,'gemini_test',public.is_platform_admin(),'gemini_pilot',public.assistant_pilot_allowed(p_business));end$$;