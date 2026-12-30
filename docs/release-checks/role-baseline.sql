-- FieldHero 2026-12-29. Read only. Returns no function source or business records.
-- Use with permissions.sql to detect a same-count change in the reviewed routines.
-- If false, compare signatures and role checks in an isolated schema before refreshing this baseline.
-- Function owners, role inheritance and private helper bodies require separate review.
begin read only;
with manifest as (
  select p.proname::text as name, oidvectortypes(p.proargtypes) as args,
    jsonb_build_array(p.proname,oidvectortypes(p.proargtypes),pg_get_function_arguments(p.oid),
      pg_get_function_result(p.oid),p.prosecdef,p.proconfig,p.prosrc,
      has_function_privilege('anon',p.oid,'execute'),has_function_privilege('authenticated',p.oid,'execute'))::text as spec
  from pg_catalog.pg_proc p
  where p.pronamespace='public'::regnamespace and p.prosecdef and p.prokind='f'
    and (has_function_privilege('authenticated',p.oid,'execute') or has_function_privilege('anon',p.oid,'execute'))
), scope as (
  select count(*) as n, encode(sha256(convert_to(
    string_agg(spec, chr(10) order by name collate "C",args collate "C"),'UTF8')),'hex') as digest
  from manifest
)
select n as reviewed_routines,
  coalesce(n=82 and digest='db1300498c5d5df15bf4d487a18e9ce86bbaa60a12b7fb954db541e3c8e997e4',false) as matches_review
from scope;
rollback;
