begin;
-- FieldHero multi-tenant foundation
-- Apply with the Supabase SQL Editor or: supabase db push
-- Existing business data is assigned to the account owner that already owns each row.

create extension if not exists pgcrypto;

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 120),
  slug text unique,
  logo_url text,
  email text,
  phone text,
  address text,
  currency_code text not null default 'ZAR' check (currency_code ~ '^[A-Z]{3}$'),
  tax_label text not null default 'VAT',
  tax_rate numeric(7,4) not null default 0 check (tax_rate >= 0 and tax_rate <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.business_members (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner','admin','manager','employee')),
  created_at timestamptz not null default now(),
  unique (business_id, user_id)
);
create index if not exists business_members_user_id_idx on public.business_members(user_id);
create index if not exists business_members_business_id_idx on public.business_members(business_id);

create table if not exists public.business_invites (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  email text not null,
  role text not null default 'employee' check (role in ('admin','manager','employee')),
  invited_by uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (business_id, email)
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.current_business_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select bm.business_id
  from public.business_members bm
  where bm.user_id = (select auth.uid())
$$;

create or replace function public.is_business_member(target_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.business_members bm
    where bm.business_id = target_business_id
      and bm.user_id = (select auth.uid())
  )
$$;

create or replace function public.can_manage_business(target_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.business_members bm
    where bm.business_id = target_business_id
      and bm.user_id = (select auth.uid())
      and bm.role in ('owner','admin','manager')
  )
$$;

revoke all on function public.current_business_ids() from public;
revoke all on function public.is_business_member(uuid) from public;
revoke all on function public.can_manage_business(uuid) from public;
grant execute on function public.current_business_ids() to authenticated;
grant execute on function public.is_business_member(uuid) to authenticated;
grant execute on function public.can_manage_business(uuid) to authenticated;

-- New signups receive a private business workspace automatically. This trigger also
-- works when email confirmation is enabled and the browser has no authenticated session yet.
create or replace function public.handle_new_fieldhero_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_business_id uuid;
  business_name text;
  person_name text;
  invite_record public.business_invites%rowtype;
  invite_value text;
begin
  person_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');

  insert into public.profiles (id, full_name)
  values (new.id, person_name)
  on conflict (id) do update set full_name = excluded.full_name;

  -- Invited employees join the inviter's existing workspace. The invite UUID is
  -- generated and stored by the service-role Edge Function, never by the browser.
  invite_value := nullif(new.raw_user_meta_data ->> 'fieldhero_invite_id', '');
  if invite_value is not null then
    select * into invite_record
    from public.business_invites
    where id = invite_value::uuid
      and lower(email) = lower(new.email)
      and accepted_at is null
      and expires_at > now()
    for update;

    if invite_record.id is null then
      raise exception 'This FieldHero invitation is invalid or has expired';
    end if;

    insert into public.business_members (business_id, user_id, role)
    values (invite_record.business_id, new.id, invite_record.role)
    on conflict (business_id, user_id) do nothing;

    update public.business_invites
    set accepted_at = now()
    where id = invite_record.id;

    if to_regclass('public.employees') is not null then
      execute 'update public.employees set auth_user_id = $1 where business_id = $2 and lower(email) = lower($3)'
      using new.id, invite_record.business_id, new.email;
    end if;

    return new;
  end if;

  business_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'business_name', '')), '');
  if business_name is null then
    business_name := coalesce(person_name, split_part(new.email, '@', 1)) || '''s Business';
  end if;

  insert into public.businesses (name, email)
  values (left(business_name, 120), new.email)
  returning id into new_business_id;

  insert into public.business_members (business_id, user_id, role)
  values (new_business_id, new.id, 'owner')
  on conflict (business_id, user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
drop trigger if exists on_auth_user_created_fieldhero on auth.users;
create trigger on_auth_user_created_fieldhero
after insert on auth.users
for each row execute procedure public.handle_new_fieldhero_user();

-- Attach existing application tables to the user's business. The current app writes user_id;
-- this trigger derives business_id from the authenticated user's membership.
create or replace function public.assign_fieldhero_business()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  resolved_business_id uuid;
begin
  if tg_op = 'INSERT' then
    if new.business_id is not null and not public.is_business_member(new.business_id) then
      raise exception 'You are not a member of this business';
    end if;
    if new.business_id is null then
      select bm.business_id into resolved_business_id
      from public.business_members bm
      where bm.user_id = (select auth.uid())
      order by bm.created_at
      limit 1;
      if resolved_business_id is null then
        raise exception 'No business workspace is linked to this account';
      end if;
      new.business_id := resolved_business_id;
    end if;
  else
    if new.business_id is distinct from old.business_id then
      raise exception 'A record cannot be moved between business workspaces';
    end if;
  end if;
  return new;
end;
$$;

do $$
declare
  v_table_name text;
  v_policy record;
begin
  -- Migrate existing accounts into their own workspaces first.
  insert into public.profiles (id, full_name)
  select u.id, nullif(trim(coalesce(u.raw_user_meta_data ->> 'full_name', '')), '')
  from auth.users u
  on conflict (id) do nothing;

  insert into public.businesses (name, email)
  select left(coalesce(
    nullif(left(trim(u.raw_user_meta_data ->> 'business_name'), 120), ''),
    nullif(left(trim((select to_jsonb(p)->>'company_name' from public.profiles p where p.id = u.id)), 120), ''),
    coalesce(nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), split_part(u.email, '@', 1)) || '''s Business'
  ), 120), u.email
  from auth.users u
  where not exists (select 1 from public.business_members bm where bm.user_id = u.id);

  insert into public.business_members (business_id, user_id, role)
  select b.id, u.id, 'owner'
  from auth.users u
  join public.businesses b on b.email = u.email
  where not exists (select 1 from public.business_members bm where bm.user_id = u.id);

  foreach v_table_name in array array['customers','employees','jobs','quotes','invoices'] loop
    if to_regclass('public.' || v_table_name) is not null then
      execute format('alter table public.%I add column if not exists business_id uuid references public.businesses(id) on delete cascade', v_table_name);
      if v_table_name = 'employees' then
        execute 'alter table public.employees add column if not exists auth_user_id uuid references auth.users(id) on delete set null';
      end if;
      execute format('create index if not exists %I on public.%I(business_id)', v_table_name || '_business_id_idx', v_table_name);
      -- Backfill records according to the legacy user_id owner mapping.
      if exists (
        select 1 from information_schema.columns
        where table_schema='public' and information_schema.columns.table_name=v_table_name and column_name='user_id'
      ) then
        execute format(
          'update public.%I as resource set business_id = member.business_id from public.business_members as member where resource.business_id is null and resource.user_id = member.user_id',
          v_table_name
        );
      end if;
      execute format('alter table public.%I alter column business_id set not null', v_table_name);
      execute format('drop trigger if exists set_fieldhero_business on public.%I', v_table_name);
      execute format('create trigger set_fieldhero_business before insert or update on public.%I for each row execute procedure public.assign_fieldhero_business()', v_table_name);
    end if;
  end loop;

  foreach v_table_name in array array['customers','employees','jobs','quotes','invoices'] loop
    if to_regclass('public.' || v_table_name) is not null then
      execute format('alter table public.%I enable row level security', v_table_name);
      for v_policy in select policyname from pg_policies
        where schemaname = 'public' and tablename = v_table_name
      loop
        execute format('drop policy %I on public.%I', v_policy.policyname, v_table_name);
      end loop;
      execute format('drop policy if exists fieldhero_tenant_insert on public.%I', v_table_name);
      execute format('drop policy if exists fieldhero_tenant_update on public.%I', v_table_name);
      execute format('drop policy if exists fieldhero_tenant_delete on public.%I', v_table_name);
      if v_table_name = 'jobs' then
        execute 'create policy fieldhero_tenant_select on public.jobs for select to authenticated using (
          public.can_manage_business(business_id)
          or exists (select 1 from public.employees e where e.id = jobs.assigned_employee_id and e.business_id = jobs.business_id and e.active is true
        and e.auth_user_id = (select auth.uid())
        and public.is_business_member(jobs.business_id))
        )';
        execute 'create policy fieldhero_tenant_insert on public.jobs for insert to authenticated with check (public.can_manage_business(business_id))';
        execute 'create policy fieldhero_tenant_update on public.jobs for update to authenticated using (public.can_manage_business(business_id)) with check (public.can_manage_business(business_id))';
        execute 'create policy fieldhero_tenant_delete on public.jobs for delete to authenticated using (public.can_manage_business(business_id))';
      elsif v_table_name = 'customers' then
        execute 'create policy fieldhero_tenant_select on public.customers for select to authenticated using (
          public.can_manage_business(business_id)
          or exists (select 1 from public.jobs j join public.employees e on e.id = j.assigned_employee_id
            where j.customer_id = customers.id and j.business_id = customers.business_id and e.active is true
        and e.auth_user_id = (select auth.uid()))
        )';
        execute 'create policy fieldhero_tenant_insert on public.customers for insert to authenticated with check (public.can_manage_business(business_id))';
        execute 'create policy fieldhero_tenant_update on public.customers for update to authenticated using (public.can_manage_business(business_id)) with check (public.can_manage_business(business_id))';
        execute 'create policy fieldhero_tenant_delete on public.customers for delete to authenticated using (public.can_manage_business(business_id))';
      elsif v_table_name = 'employees' then
        execute 'create policy fieldhero_tenant_select on public.employees for select to authenticated using (
          public.can_manage_business(business_id) or auth_user_id = (select auth.uid())
        )';
        execute 'create policy fieldhero_tenant_insert on public.employees for insert to authenticated with check (public.can_manage_business(business_id))';
        execute 'create policy fieldhero_tenant_update on public.employees for update to authenticated using (public.can_manage_business(business_id)) with check (public.can_manage_business(business_id))';
        execute 'create policy fieldhero_tenant_delete on public.employees for delete to authenticated using (public.can_manage_business(business_id))';
      else
        execute format('create policy fieldhero_tenant_select on public.%I for select to authenticated using (public.can_manage_business(business_id))', v_table_name);
        execute format('create policy fieldhero_tenant_insert on public.%I for insert to authenticated with check (public.can_manage_business(business_id))', v_table_name);
        execute format('create policy fieldhero_tenant_update on public.%I for update to authenticated using (public.can_manage_business(business_id)) with check (public.can_manage_business(business_id))', v_table_name);
        execute format('create policy fieldhero_tenant_delete on public.%I for delete to authenticated using (public.can_manage_business(business_id))', v_table_name);
      end if;
    end if;
  end loop;
end $$;

-- Enforce tenant consistency for linked records.
do $$
declare
  t text;
  rel record;
begin
  foreach t in array array['customers','employees','jobs','quotes','invoices'] loop
    execute format('alter table public.%I add constraint %I unique (business_id,id)', t, t || '_business_id_id_key');
  end loop;
  for rel in select * from (values
    ('jobs','customer_id','customers'),
    ('jobs','assigned_employee_id','employees'),
    ('quotes','customer_id','customers'),
    ('quotes','job_id','jobs'),
    ('invoices','customer_id','customers'),
    ('invoices','job_id','jobs')
  ) as links(source_table,source_column,target_table) loop
    execute format('alter table public.%I add constraint %I foreign key (business_id,%I) references public.%I(business_id,id)', rel.source_table, rel.source_table || '_' || rel.source_column || '_tenant_fk', rel.source_column, rel.target_table);
  end loop;
end $$;

-- Employees may change only job status and upload evidence for jobs assigned to them.
-- All other job edits remain manager-only through the table RLS policy.
create or replace function public.employee_update_job_status(target_job_id uuid, new_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new_status not in ('scheduled','in-progress','completed','cancelled') then
    raise exception 'Invalid job status';
  end if;

  update public.jobs j
  set status = new_status
  where j.id = target_job_id
    and exists (
      select 1
      from public.employees e
      join public.business_members bm on bm.business_id = e.business_id
      where e.id = j.assigned_employee_id
        and e.business_id = j.business_id
        and e.active is true
        and e.auth_user_id = (select auth.uid())
        and bm.user_id = (select auth.uid())
        and bm.role = 'employee'
    );

  if not found then
    raise exception 'This job is not assigned to your employee account';
  end if;
end;
$function$;

create or replace function public.employee_set_job_photo(
  target_job_id uuid,
  photo_kind text,
  object_path text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  target_business_id uuid;
begin
  if photo_kind not in ('before','after') then
    raise exception 'Invalid photo type';
  end if;

  select j.business_id into target_business_id
  from public.jobs j
  join public.employees e on e.id = j.assigned_employee_id
  join public.business_members bm on bm.business_id = j.business_id
  where j.id = target_job_id
    and e.business_id = j.business_id
    and e.active is true
        and e.auth_user_id = (select auth.uid())
    and bm.user_id = (select auth.uid())
    and bm.role = 'employee';

  if target_business_id is null then
    raise exception 'This job is not assigned to your employee account';
  end if;

  if object_path not like target_business_id::text || '/' || target_job_id::text || '/%' then
    raise exception 'Photo path does not match this job workspace';
  end if;

  if photo_kind = 'before' then
    update public.jobs set before_photo_url = object_path where id = target_job_id;
  else
    update public.jobs set after_photo_url = object_path where id = target_job_id;
  end if;
end;
$function$;

revoke all on function public.employee_update_job_status(uuid, text) from public;
revoke all on function public.employee_set_job_photo(uuid, text, text) from public;
grant execute on function public.employee_update_job_status(uuid, text) to authenticated;
grant execute on function public.employee_set_job_photo(uuid, text, text) to authenticated;

alter table public.business_invites enable row level security;
grant select on public.business_invites to authenticated;
drop policy if exists business_invites_read_manager on public.business_invites;
create policy business_invites_read_manager on public.business_invites
for select to authenticated using (public.can_manage_business(business_id));

alter table public.businesses enable row level security;
alter table public.business_members enable row level security;
alter table public.profiles enable row level security;

grant select, update on public.businesses to authenticated;
grant select on public.business_members to authenticated;
grant select, update on public.profiles to authenticated;

drop policy if exists business_members_read_own on public.business_members;
create policy business_members_read_own on public.business_members
for select to authenticated using (public.is_business_member(business_id));
-- Membership changes are performed only by trusted database triggers and the
-- invitation Edge Function using the service role. Clients cannot self-promote.
drop policy if exists business_members_manage on public.business_members;

drop policy if exists businesses_read_member on public.businesses;
create policy businesses_read_member on public.businesses
for select to authenticated using (public.is_business_member(id));
drop policy if exists businesses_update_manager on public.businesses;
create policy businesses_update_manager on public.businesses
for update to authenticated using (public.can_manage_business(id))
with check (public.can_manage_business(id));

do $do$
declare
  profile_policy record;
begin
  for profile_policy in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'profiles'
  loop
    execute format('drop policy %I on public.profiles', profile_policy.policyname);
  end loop;
end $do$;

create policy profiles_read_self on public.profiles for select to authenticated
using (id = (select auth.uid()));
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update to authenticated
using (id = (select auth.uid())) with check (id = (select auth.uid()));

create or replace function public.can_access_job_photo(target_business_id uuid, target_job_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select public.can_manage_business(target_business_id)
    or exists (
      select 1
      from public.jobs j
      join public.employees e on e.id = j.assigned_employee_id
      where j.id = target_job_id
        and j.business_id = target_business_id
        and e.business_id = j.business_id
        and e.active is true
        and e.auth_user_id = (select auth.uid())
        and public.is_business_member(target_business_id)
    )
$function$;

revoke all on function public.can_access_job_photo(uuid, uuid) from public;
grant execute on function public.can_access_job_photo(uuid, uuid) to authenticated;

-- Storage bucket for job evidence. Objects are stored as <business UUID>/<job UUID>/<file>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('job-photos', 'job-photos', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 10485760,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

do $$
declare
  storage_policy record;
begin
  -- Remove older job-photos-specific policies so permissive legacy rules cannot
  -- override the new tenant-aware object policies.
  for storage_policy in
    select policyname from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and (coalesce(qual, '') || ' ' || coalesce(with_check, '')) ilike '%job-photos%'
  loop
    execute format('drop policy %I on storage.objects', storage_policy.policyname);
  end loop;
end $$;

create policy fieldhero_job_photos_read on storage.objects for select to authenticated
using (
  bucket_id = 'job-photos'
  and public.can_access_job_photo((storage.foldername(name))[1]::uuid, (storage.foldername(name))[2]::uuid)
);
create policy fieldhero_job_photos_insert on storage.objects for insert to authenticated
with check (
  bucket_id = 'job-photos'
  and public.can_access_job_photo((storage.foldername(name))[1]::uuid, (storage.foldername(name))[2]::uuid)
);
create policy fieldhero_job_photos_delete on storage.objects for delete to authenticated
using (
  bucket_id = 'job-photos'
  and public.can_access_job_photo((storage.foldername(name))[1]::uuid, (storage.foldername(name))[2]::uuid)
);

commit;
