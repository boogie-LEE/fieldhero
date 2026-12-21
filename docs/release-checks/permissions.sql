-- Read-only production permission checks. Run in the FieldHero SQL editor as the project owner.
-- Metadata only. A change in the signed-in count needs review even when the other checks pass.
begin read only;
with tables as (
 select c.oid, c.relrowsecurity, c.relname, c.relnamespace,
   exists(select from pg_policy where polrelid=c.oid) as has_policies,
   exists(select from unnest(array['anon','authenticated']) as r
     where has_table_privilege(r,c.oid,'select,insert,update,delete,truncate,references,trigger')
        or has_any_column_privilege(r,c.oid,'select,insert,update,references')) as browser_grant
 from pg_class c
 where c.relnamespace in ('public'::regnamespace,'fieldhero_private'::regnamespace)
 and c.relkind in ('r','p')
), routines as (
 select p.oid, p.proname, p.proconfig,
        has_function_privilege('anon',p.oid,'execute') as anonymous,
        has_function_privilege('authenticated',p.oid,'execute') as signed_in,
        has_function_privilege('service_role',p.oid,'execute') as backend
 from pg_proc p where pronamespace='public'::regnamespace and p.prosecdef
), payments as (
 select * from routines where proname in ('reserve_subscription_checkout','settle_subscription_payment',
     'record_subscription_failure','mark_subscription_cancelled','retire_subscription_link')
), ledgers as (
 select oid from tables where relnamespace='public'::regnamespace and relname in
   ('business_subscriptions','provider_subscription_links','subscription_checkout_attempts',
   'subscription_payment_ledger','subscription_failure_events','subscription_change_requests','subscription_retired_links')
)
select
 (select count(*) from tables) as reviewed_tables,
 (select count(*) from tables where not relrowsecurity) as missing_rls,
 (select count(*) from tables where not has_policies) as policy_free,
 (select count(*) from tables where not has_policies and browser_grant) as policy_free_browser_grants,
 (select count(*) from routines where signed_in) as signed_in_routines,
 (select count(*) from routines where (signed_in or anonymous)
    and not coalesce('search_path=""'=any(proconfig),false)) as nonempty_or_missing_path,
 (select count(*)=1 and bool_and(oid='public.customer_portal_view_token(text)'::regprocedure)
    from routines where anonymous) as portal_only,
 (select count(*)=5 and bool_and(backend and not anonymous and not signed_in) from payments) as backend_only,
 (select count(*)=7 and not exists(select from ledgers l cross join unnest(array['anon','authenticated']) as r
   where has_table_privilege(r,l.oid,'insert,update,delete,truncate,trigger')
   or has_any_column_privilege(r,l.oid,'insert,update')) from ledgers) as no_client_billing_writes;
rollback;
