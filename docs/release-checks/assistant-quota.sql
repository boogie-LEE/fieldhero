-- Existing FieldHero production schema only. Do not run on the separate pilot.
-- No credential, access-list, pricing or customer changes. Preserve the original ACL.
set local lock_timeout='3s';
do $check$
begin
 if to_regclass('pilot.seats') is not null
    or to_regclass('fieldhero_private.assistant_pilot_workspaces') is null
    or to_regprocedure('public.is_platform_admin()') is null
    or to_regprocedure('public.assistant_pilot_allowed(uuid)') is null
    or has_function_privilege('anon','public.reserve_assistant_request(uuid)','execute')
    or not has_function_privilege('authenticated','public.reserve_assistant_request(uuid)','execute')
    or pg_get_functiondef('public.reserve_assistant_request(uuid)'::regprocedure) is distinct from $expected$CREATE OR REPLACE FUNCTION public.reserve_assistant_request(p_business uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$begin
 if not public.can_manage_business(p_business) or not public.billing_feature_allowed(p_business,'enterprise') then raise exception 'Enterprise manager access required';end if;
 perform 1 from public.businesses where id=p_business for update;
 if (select count(*) from public.assistant_requests where business_id=p_business and created_at>now()-interval '1 day')>=30 then raise exception 'Daily assistant limit reached';end if;
 insert into public.assistant_requests(business_id,actor) values(p_business,auth.uid());end$function$
$expected$ then
  raise exception 'Expected FieldHero assistant configuration has changed. Review before applying.';
 end if;
end;
$check$;

CREATE OR REPLACE FUNCTION public.reserve_assistant_request(p_business uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or p_business is null
    or public.can_manage_business(p_business) is not true
    or public.billing_feature_allowed(p_business,'enterprise') is not true then
    raise exception 'Enterprise manager access required';
 end if;
 if public.is_platform_admin() is not true
    and public.assistant_pilot_allowed(p_business) is not true then
    raise exception 'AI testing access required';
 end if;
 perform 1 from public.businesses where id=p_business for update;
 if not found then raise exception 'Workspace unavailable'; end if;
 if (select count(*) from public.assistant_requests
     where business_id=p_business and created_at>now()-interval '24 hours')>=30 then
    raise exception 'Daily assistant limit reached';
 end if;
 insert into public.assistant_requests(business_id,actor) values(p_business,auth.uid());
end;
$function$;
