-- Production-applied schema. Live founder-session assertions were run separately at activation; omit them from clean-room replay.
begin;
create table fieldhero_private.hq_recovery_evidence(
 id uuid primary key default gen_random_uuid(),
 actor_id uuid not null,
 kind text not null check(kind in ('backup_checked','restore_passed','restore_failed')),
 coverage text not null check(coverage in ('database','database_and_storage')),
 occurred_at timestamptz not null,
 recorded_at timestamptz not null default now(),
 backup_id uuid references fieldhero_private.hq_recovery_evidence(id),
 check((kind='backup_checked' and backup_id is null) or (kind<>'backup_checked' and backup_id is not null))
);
alter table fieldhero_private.hq_recovery_evidence enable row level security;
revoke all on fieldhero_private.hq_recovery_evidence from public,anon,authenticated;
create or replace function public.hq_operations_summary() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not public.is_platform_admin() then raise exception 'Access denied';end if;
 select jsonb_build_object(
 'checked_at',statement_timestamp(),
 'app_tables',count(*),
 'rls_enabled',count(*) filter(where c.relrowsecurity),
 'rls_disabled',count(*) filter(where not c.relrowsecurity),
 'no_policy',count(*) filter(where c.relrowsecurity and not exists(select 1 from pg_policy p where p.polrelid=c.oid))
 ) into result from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','fieldhero_private') and c.relkind in ('r','p');
 return result || jsonb_build_object(
 'administrator_count',(select count(*) from public.platform_admins),
 'administrator_mfa_count',(select count(*) from public.platform_admins a where exists(select 1 from auth.mfa_factors f where f.user_id=a.user_id and f.status='verified')),
 'anonymous_callable_definers',(select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef and has_function_privilege('anon',p.oid,'EXECUTE')),
 'authenticated_callable_definers',(select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef and has_function_privilege('authenticated',p.oid,'EXECUTE')),
 'authenticated_definers_without_fixed_path',(select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef and has_function_privilege('authenticated',p.oid,'EXECUTE') and not exists(select 1 from unnest(coalesce(p.proconfig,array[]::text[])) as cfg where cfg in ('search_path=','search_path=""'))),
 'latest_backup',(select jsonb_build_object('id',id,'kind',kind,'coverage',coverage,'occurred_at',occurred_at,'recorded_at',recorded_at,'backup_id',backup_id) from fieldhero_private.hq_recovery_evidence where kind='backup_checked' order by occurred_at desc,recorded_at desc limit 1),
 'latest_restore',(select jsonb_build_object('id',id,'kind',kind,'coverage',coverage,'occurred_at',occurred_at,'recorded_at',recorded_at,'backup_id',backup_id) from fieldhero_private.hq_recovery_evidence where kind in ('restore_passed','restore_failed') order by occurred_at desc,recorded_at desc limit 1),
 'recovery_history',(select coalesce(jsonb_agg(to_jsonb(x) order by x.recorded_at desc),'[]'::jsonb) from (select id,kind,coverage,occurred_at,recorded_at,backup_id from fieldhero_private.hq_recovery_evidence order by recorded_at desc,id limit 20)x)
 );
end
$$;
revoke all on function public.hq_operations_summary() from public,anon,authenticated;
grant execute on function public.hq_operations_summary() to authenticated;
create or replace function public.hq_record_recovery_evidence(p_kind text,p_coverage text,p_occurred_at timestamptz,p_backup_id uuid,p_confirmed boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid; parent fieldhero_private.hq_recovery_evidence%rowtype;
begin
 if not public.is_platform_admin() then raise exception 'Access denied';end if;
 if p_confirmed is distinct from true or p_kind is null or p_kind not in ('backup_checked','restore_passed','restore_failed') or p_coverage is null or p_coverage not in ('database','database_and_storage') or p_occurred_at is null or not isfinite(p_occurred_at) or p_occurred_at>now() or p_occurred_at<now()-interval '365 days' then raise exception 'Invalid evidence';end if;
 if p_kind='backup_checked' then
  if p_backup_id is not null then raise exception 'Unexpected backup reference';end if;
 else
  select * into parent from fieldhero_private.hq_recovery_evidence where id=p_backup_id and kind='backup_checked';
  if not found or parent.coverage<>p_coverage or p_occurred_at<parent.occurred_at then raise exception 'Restore must reference a matching earlier backup';end if;
 end if;
 insert into fieldhero_private.hq_recovery_evidence(actor_id,kind,coverage,occurred_at,backup_id) values(auth.uid(),p_kind,p_coverage,p_occurred_at,p_backup_id) returning id into result;
 return result;
end
$$;
revoke all on function public.hq_record_recovery_evidence(text,text,timestamptz,uuid,boolean) from public,anon,authenticated;
grant execute on function public.hq_record_recovery_evidence(text,text,timestamptz,uuid,boolean) to authenticated;
commit;
