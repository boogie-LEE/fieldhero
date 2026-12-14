-- Candidate only. Apply after isolated authorization tests and recovery sign-off.
begin;
create table public.veylon_company_records (
 id uuid primary key default gen_random_uuid(),
 category text not null check(category in ('income','expense','budget','compliance','asset','product','lead','people','goal','incident','document')),
 title text not null check(char_length(btrim(title)) between 1 and 140),
 notes text not null default '' check(char_length(notes)<=1200),
 status text not null default 'open' check(status in ('open','planned','recorded','in_progress','complete','archived')),
 due_on date check(due_on is null or due_on between date '2000-01-01' and date '2100-12-31'),
 amount_cents bigint check(amount_cents is null or amount_cents between 0 and 10000000000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 revision integer not null default 1 check(revision>0),
 check((category in ('income','expense','budget') and amount_cents is not null and due_on is not null) or (category not in ('income','expense','budget') and amount_cents is null)),
 check((category in ('income','expense','budget') and status in ('planned','recorded','archived')) or (category not in ('income','expense','budget') and status in ('open','in_progress','complete','archived')))
);
alter table public.veylon_company_records enable row level security;
revoke all on public.veylon_company_records from public,anon,authenticated;
grant select on public.veylon_company_records to authenticated;
grant insert(category,title,notes,status,due_on,amount_cents) on public.veylon_company_records to authenticated;
grant update(title,notes,status,due_on,amount_cents) on public.veylon_company_records to authenticated;
create policy veylon_read on public.veylon_company_records for select to authenticated using ((select public.is_platform_admin()));
create policy veylon_insert on public.veylon_company_records for insert to authenticated with check ((select public.is_platform_admin()));
create policy veylon_update on public.veylon_company_records for update to authenticated using ((select public.is_platform_admin())) with check ((select public.is_platform_admin()));
create index veylon_records_category_date on public.veylon_company_records(category,due_on);
create table fieldhero_private.veylon_company_audit (
 id uuid primary key default gen_random_uuid(),
 record_id uuid not null references public.veylon_company_records(id),
 actor_id uuid not null,
 action text not null check(action in ('INSERT','UPDATE')),
 revision integer not null,
 occurred_at timestamptz not null default now()
);
alter table fieldhero_private.veylon_company_audit enable row level security;
revoke all on fieldhero_private.veylon_company_audit from public,anon,authenticated;
create function fieldhero_private.veylon_record_audit() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.is_platform_admin() then raise exception 'Access denied';end if;
 if tg_op='UPDATE' then new.updated_at=statement_timestamp();new.revision=old.revision+1;end if;
 insert into fieldhero_private.veylon_company_audit(record_id,actor_id,action,revision) values(new.id,auth.uid(),tg_op,new.revision);
 return new;
end
$$;
revoke all on function fieldhero_private.veylon_record_audit() from public,anon,authenticated;
-- AFTER INSERT ensures FK exists; BEFORE UPDATE sets the revision.
create trigger veylon_insert_audit after insert on public.veylon_company_records for each row execute function fieldhero_private.veylon_record_audit();
create trigger veylon_update_audit before update on public.veylon_company_records for each row execute function fieldhero_private.veylon_record_audit();
commit;
