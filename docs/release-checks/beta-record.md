# Beta access changes applied on 21 December 2026

Both changes are recorded below for recovery on a matching, unopened copy of the pilot. Never run them on production or on the already migrated beta. The pilot opening time and seats were unchanged. The six public write policies retain the same business and user predicates. The private tables continue to be accessed through their owner functions.

After migration all 16 application tables across the public, pilot and billing sandbox schemas had row-level security. Neither browser role had direct grants on the six private tables. An authenticated role without an assigned identity saw zero customers, zero invoices and no Enterprise entitlement. This does not establish access for a real pilot participant.

If the pilot regresses, keep it closed, preserve the journal and identifiers, review the affected routine in an isolated copy and correct its checks before reopening. Reverting an app release does not revert these database migrations.

## evaluate_pilot_write_identity_once_per_statement

```sql
do $$
begin
 if to_regclass('pilot.seats') is null or to_regclass('public.business_subscriptions') is not null then raise exception 'Expected isolated pilot';end if;
 if (select count(*) from pg_policies where schemaname='public' and tablename in ('business_members','customers','employees','invoices','jobs','quotes') and policyname='pilot_own' and roles='{authenticated}' and cmd='ALL' and with_check='((business_id = ( SELECT pilot.active_workspace() AS active_workspace)) AND (user_id = auth.uid()))')<>6 then raise exception 'Pilot policy drift';end if;
end $$;
alter policy pilot_own on public.business_members with check (business_id=(select pilot.active_workspace()) and user_id=(select auth.uid()));
alter policy pilot_own on public.customers with check (business_id=(select pilot.active_workspace()) and user_id=(select auth.uid()));
alter policy pilot_own on public.employees with check (business_id=(select pilot.active_workspace()) and user_id=(select auth.uid()));
alter policy pilot_own on public.invoices with check (business_id=(select pilot.active_workspace()) and user_id=(select auth.uid()));
alter policy pilot_own on public.jobs with check (business_id=(select pilot.active_workspace()) and user_id=(select auth.uid()));
alter policy pilot_own on public.quotes with check (business_id=(select pilot.active_workspace()) and user_id=(select auth.uid()));
```

## guard_private_pilot_tables_and_index_pilot_records

```sql
set local lock_timeout = '3s';
do $$
begin
 if to_regclass('pilot.seats') is null or to_regclass('public.business_subscriptions') is not null or to_regclass('billing_sandbox.workspaces') is null then raise exception 'Expected separate pilot with isolated billing'; end if;
 if exists(select 1 from pilot.cohort where opens is not null) or exists(select 1 from pilot.journal) or exists(select 1 from public.inventory_movements) then raise exception 'Expected unopened pilot and empty accounting tables'; end if;
 if (select count(*) from pg_class where relnamespace='pilot'::regnamespace and relkind='r' and relowner='postgres'::regrole and not relrowsecurity and not has_table_privilege('anon',oid,'select,insert,update,delete') and not has_table_privilege('authenticated',oid,'select,insert,update,delete'))<>4 then raise exception 'Unexpected pilot access'; end if;
end $$;
alter table pilot.cohort enable row level security;
create policy pilot_internal_only on pilot.cohort as restrictive for all to anon, authenticated using(false) with check(false);
alter table pilot.seats enable row level security;
create policy pilot_internal_only on pilot.seats as restrictive for all to anon, authenticated using(false) with check(false);
alter table pilot.operations enable row level security;
create policy pilot_internal_only on pilot.operations as restrictive for all to anon, authenticated using(false) with check(false);
alter table pilot.journal enable row level security;
create policy pilot_internal_only on pilot.journal as restrictive for all to anon, authenticated using(false) with check(false);
alter table pilot.journal add column id uuid primary key default gen_random_uuid();
create index inventory_movements_item_id_idx on public.inventory_movements(item_id);
```
