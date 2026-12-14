-- Read-only release gate. Run in an authorized SQL session; no business rows are read.
begin read only;
do $check$
begin
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','fieldhero_private') and c.relkind in ('r','p') and not c.relrowsecurity) then raise exception 'Application table lacks RLS'; end if;
 if exists(select 1 from pg_policies where schemaname='public' and policyname='billing_access' and permissive<>'RESTRICTIVE') then raise exception 'Billing policy must not bypass tenant policies'; end if;
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='jobs' and policyname='billing_access' and permissive='RESTRICTIVE' and cmd='ALL' and qual is not null and with_check is not null) then raise exception 'Jobs billing gate missing'; end if;
 if not exists(select 1 from pg_constraint where conrelid='public.jobs'::regclass and contype='f' and convalidated and pg_get_constraintdef(oid) like 'FOREIGN KEY (business_id, customer_id) REFERENCES customers(business_id, id)%') then raise exception 'Jobs customer tenant FK missing'; end if;
 if not exists(select 1 from pg_constraint where conrelid='public.jobs'::regclass and contype='f' and convalidated and pg_get_constraintdef(oid) like 'FOREIGN KEY (business_id, assigned_employee_id) REFERENCES employees(business_id, id)%') then raise exception 'Jobs employee tenant FK missing'; end if;
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef and has_function_privilege('authenticated',p.oid,'EXECUTE') and not exists(select 1 from unnest(coalesce(p.proconfig,array[]::text[])) cfg where cfg in ('search_path=','search_path=""'))) then raise exception 'Callable definer lacks empty search_path'; end if;
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef and has_function_privilege('anon',p.oid,'EXECUTE') and p.oid <> coalesce(to_regprocedure('public.customer_portal_view_token(text)')::oid,0::oid)) then raise exception 'Unexpected anonymous privileged endpoint'; end if;
end $check$;
select 'PASS: structural RLS, restrictive billing, jobs tenant foreign keys and definer baseline' as result;
rollback;
