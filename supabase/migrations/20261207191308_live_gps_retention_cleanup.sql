create extension if not exists pg_cron with schema pg_catalog;
create index if not exists live_shift_locations_expires_idx on fieldhero_private.live_shift_locations(expires_at);
create or replace function fieldhero_private.purge_expired_live_locations() returns bigint language plpgsql security definer set search_path='' as $$
declare removed bigint;
begin
 delete from fieldhero_private.live_shift_locations l where l.expires_at<=now() or not exists(select 1 from public.employee_timesheets t join public.employees e on e.business_id=t.business_id and e.id=t.employee_id join public.business_members b on b.business_id=e.business_id and b.user_id=l.actor where t.id=l.entry_id and t.business_id=l.business_id and t.status='open' and t.ended_at is null and e.active and e.auth_user_id=l.actor);
 get diagnostics removed=row_count;return removed;
end$$;
revoke all on function fieldhero_private.purge_expired_live_locations() from public,anon,authenticated;
select cron.schedule('fieldhero-live-gps-retention','*/5 * * * *','select fieldhero_private.purge_expired_live_locations()');