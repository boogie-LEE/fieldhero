-- REVIEW PROPOSAL: do not apply until authorized founder enrollment and isolated rollback testing.
begin;
create or replace function public.is_platform_admin_member() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.platform_admins where user_id=auth.uid())
$$;
revoke all on function public.is_platform_admin_member() from public,anon,authenticated;
grant execute on function public.is_platform_admin_member() to authenticated;
create or replace function public.is_platform_admin() returns boolean language sql stable security definer set search_path='' as $$
 select public.is_platform_admin_member() and coalesce(auth.jwt()->>'aal','')='aal2'
 and exists(select 1 from auth.sessions s where s.id::text=auth.jwt()->>'session_id' and s.user_id=auth.uid())
$$;
revoke all on function public.is_platform_admin() from public,anon,authenticated;
grant execute on function public.is_platform_admin() to authenticated;
create or replace function public.platform_statistics() returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not public.is_platform_admin() then raise exception 'Access denied';end if;
 return jsonb_build_object('businesses',(select count(*) from public.businesses),'users',(select count(*) from auth.users),'active_subscriptions',(select count(*) from public.business_subscriptions where status='active'));
end;
$$;
revoke all on function public.platform_statistics() from public,anon,authenticated;
grant execute on function public.platform_statistics() to authenticated;
commit;
