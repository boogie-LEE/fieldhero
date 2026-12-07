begin;
create table public.employee_recovery_codes (
 id uuid primary key default gen_random_uuid(),
 code_hash text not null unique check(length(code_hash)=64),
 business_id uuid not null,
 employee_user_id uuid not null,
 issued_by uuid not null,
 issued_at timestamptz not null default now(),
 expires_at timestamptz not null,
 used_at timestamptz,
 revoked_at timestamptz,
 attempts int not null default 0 check(attempts between 0 and 5)
);
create index employee_recovery_codes_target on public.employee_recovery_codes(employee_user_id,issued_at desc);
create index employee_recovery_codes_issuer on public.employee_recovery_codes(issued_by,issued_at desc);
alter table public.employee_recovery_codes enable row level security;
revoke all on public.employee_recovery_codes from public,anon,authenticated;
create function public.issue_employee_recovery_code(p_business uuid,p_employee_user uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); pin text; digest text; inserted_id uuid; expires timestamptz:=now()+interval '15 minutes'; n int;
begin
 if actor is null or actor=p_employee_user or not exists(select 1 from public.business_members where business_id=p_business and user_id=actor and role='owner') then raise exception 'Only the business owner can issue employee recovery codes';end if;
 perform 1 from public.businesses where id=p_business for update;
 if not exists(select 1 from public.business_members where business_id=p_business and user_id=p_employee_user and role='employee') or not exists(select 1 from public.employees where business_id=p_business and auth_user_id=p_employee_user and active is true) then raise exception 'Active employee not found';end if;
 if (select count(*) from public.employee_recovery_codes where employee_user_id=p_employee_user and issued_at>now()-interval '1 hour')>=3 or (select count(*) from public.employee_recovery_codes where issued_by=actor and issued_at>now()-interval '1 hour')>=20 then raise exception 'Recovery code limit reached. Try again later.';end if;
 update public.employee_recovery_codes set revoked_at=now() where business_id=p_business and employee_user_id=p_employee_user and used_at is null and revoked_at is null;
 for n in 1..12 loop
  pin:=lpad((('x'||right(replace(gen_random_uuid()::text,'-',''),13))::bit(52)::bigint)::text,16,'0');
  digest:=encode(sha256(convert_to(pin,'UTF8')),'hex');
  insert into public.employee_recovery_codes(code_hash,business_id,employee_user_id,issued_by,expires_at) values(digest,p_business,p_employee_user,actor,expires) on conflict(code_hash) do nothing returning id into inserted_id;
  if inserted_id is not null then return jsonb_build_object('code',pin,'expires_at',expires);end if;
 end loop;
 raise exception 'Could not allocate a unique recovery code';
end $$;
create function public.redeem_employee_recovery_code(p_code text) returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); digest text; candidate public.employee_recovery_codes%rowtype;
begin
 if actor is null or p_code is null or p_code !~ '^[0-9]{16}$' then return false;end if;
 digest:=encode(sha256(convert_to(p_code,'UTF8')),'hex');
 -- Only the signed-in employee can redeem their own unexpired code.
 select * into candidate from public.employee_recovery_codes where employee_user_id=actor and code_hash=digest and used_at is null and revoked_at is null and expires_at>now() and attempts<5 for update;
 if not found then
  update public.employee_recovery_codes set attempts=attempts+1 where employee_user_id=actor and used_at is null and revoked_at is null and expires_at>now() and attempts<5;
  return false;
 end if;
 if not exists(select 1 from public.business_members where business_id=candidate.business_id and user_id=actor and role='employee') or not exists(select 1 from public.employees where business_id=candidate.business_id and auth_user_id=actor and active is true) or not exists(select 1 from public.business_members where business_id=candidate.business_id and user_id=candidate.issued_by and role='owner') then return false;end if;
 update public.employee_recovery_codes set used_at=now() where id=candidate.id;
 return true;
end $$;
revoke all on function public.issue_employee_recovery_code(uuid,uuid),public.redeem_employee_recovery_code(text) from public,anon,authenticated;
grant execute on function public.issue_employee_recovery_code(uuid,uuid),public.redeem_employee_recovery_code(text) to authenticated;
commit;