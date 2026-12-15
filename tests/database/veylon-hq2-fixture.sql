\set ON_ERROR_STOP on
-- Disposable PostgreSQL database only. No production data, no real credentials.
create role anon nologin;
create role authenticated nologin;
create schema auth;
create schema fieldhero_private;
grant usage on schema public,auth to authenticated,anon;
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
create table auth.sessions(id uuid primary key,user_id uuid not null,aal text not null);
create table auth.users(id uuid primary key);
create table public.platform_admins(user_id uuid primary key);
create table public.businesses(id uuid primary key);
create table public.business_subscriptions(status text);
insert into public.platform_admins values('10000000-0000-4000-8000-000000000001');
insert into auth.sessions values('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','aal2');
\i supabase/migrations/20261213134858_hq_founder_enrollment_membership_gate.sql
\i supabase/migrations/20261213135514_hq_require_verified_founder_mfa.sql
\i docs/veylon/hq2-schema-review.sql
begin;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001","aal":"aal2","session_id":"20000000-0000-4000-8000-000000000001"}',true);
do $$declare rid uuid; rev integer; summary jsonb; begin
 if not public.is_platform_admin() then raise exception 'Fixture founder authorization failed';end if;
 insert into public.veylon_company_records(category,title,status,due_on,amount_cents) values('income','Fictional income','recorded','2026-12-14',12345) returning id into rid;
 update public.veylon_company_records set title='Fictional corrected' where id=rid and revision=1 returning revision into rev;
 if rev<>2 then raise exception 'Revision did not advance';end if;
 summary:=public.veylon_finance_summary(date '2026-12-01');
 if summary->>'income_cents'<>'12345' or summary->>'expense_cents'<>'0' then raise exception 'Incorrect financial summary';end if;
 begin
  insert into public.veylon_company_records(id,category,title,status,due_on,amount_cents) values(rid,'income','Duplicate retry','recorded','2026-12-14',12345);
  raise exception 'Duplicate request accepted';
 exception when unique_violation then null;end;
 begin perform public.veylon_finance_summary(date '2026-12-14');raise exception 'Invalid month accepted';exception when invalid_parameter_value then null;end;
 update public.veylon_company_records set title='Stale change' where id=rid and revision=1;
 if found then raise exception 'Stale write succeeded';end if;
 begin
  insert into public.veylon_company_records(category,title,status,amount_cents,due_on) values('expense','Invalid negative','recorded',-1,'2026-12-14');
  raise exception 'Invalid amount accepted';
 exception when check_violation then null;end;
 begin
  delete from public.veylon_company_records where id=rid;
  raise exception 'Delete succeeded';
 exception when insufficient_privilege then null;end;
 begin
  update public.veylon_company_records set revision=99 where id=rid;
  raise exception 'Revision tampering succeeded';
 exception when insufficient_privilege then null;end;
 begin
  perform count(*) from fieldhero_private.veylon_company_audit;
  raise exception 'Private audit visible';
 exception when insufficient_privilege then null;end;
end$$;
reset role;
do $$begin if (select count(*) from fieldhero_private.veylon_company_audit)<>2 then raise exception 'Audit missing';end if;end$$;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001","aal":"aal1","session_id":"20000000-0000-4000-8000-000000000001"}',true);
do $$begin
 if exists(select 1 from public.veylon_company_records) then raise exception 'AAL1 read';end if;
 begin perform public.veylon_finance_summary(date '2026-12-01');raise exception 'AAL1 summary';exception when insufficient_privilege then null;end;
 begin insert into public.veylon_company_records(category,title,status) values('goal','Denied','open');raise exception 'AAL1 insert';exception when insufficient_privilege then null;end;
 update public.veylon_company_records set title='Denied';if found then raise exception 'AAL1 update';end if;
end$$;
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000002","aal":"aal2","session_id":"20000000-0000-4000-8000-000000000001"}',true);
do $$begin if exists(select 1 from public.veylon_company_records) then raise exception 'Nonfounder read';end if;begin insert into public.veylon_company_records(category,title,status) values('goal','Denied','open');raise exception 'Nonfounder write';exception when insufficient_privilege then null;end;end$$;
select set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001","aal":"aal2","session_id":"20000000-0000-4000-8000-000000000099"}',true);
do $$begin if exists(select 1 from public.veylon_company_records) then raise exception 'Invalid session read';end if;end$$;
reset role;
set local role anon;
do $$begin begin perform count(*) from public.veylon_company_records;raise exception 'Anonymous read';exception when insufficient_privilege then null;end;end$$;
reset role;
rollback;
select 'PASS: fictional founder insert/update, audit, constraints, stale writes, AAL1/nonfounder/invalid session/anonymous denial' as result;
