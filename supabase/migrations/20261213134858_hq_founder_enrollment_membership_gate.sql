-- Production-applied schema. Live founder-session assertions were run separately at activation; omit them from clean-room replay.
create or replace function public.is_platform_admin_member() returns boolean language sql stable security definer set search_path='' as $$ select auth.uid() is not null and exists(select 1 from public.platform_admins where user_id=auth.uid()) $$;
revoke all on function public.is_platform_admin_member() from public,anon,authenticated;
grant execute on function public.is_platform_admin_member() to authenticated;