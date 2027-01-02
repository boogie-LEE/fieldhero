-- Disposable PostgreSQL fixture ONLY. Uses the existing isolated leave definitions and fixtures.
do $$begin if current_database()<>'fh_reliability' then raise exception 'Disposable database required';end if;end$$;
create table public.announcement_reads (business_id uuid,announcement_id uuid,user_id uuid);
create table public.assistant_conversations (id uuid primary key default gen_random_uuid(),business_id uuid not null,actor uuid not null,updated_at timestamptz not null default now());
create table public.employee_timesheets (business_id uuid,job_id uuid);
create table public.job_checklists (business_id uuid,job_id uuid,template_id uuid);
alter table public.assistant_conversations enable row level security;
revoke all on public.assistant_conversations from public,anon,authenticated;
grant select on public.assistant_conversations to authenticated;
create policy active_seat_read on public.assistant_conversations for select to authenticated using (pilot.manages(business_id) and actor=auth.uid());
-- Use actual role and seat predicates of Beta, even when Main's leave RPC fixture is selected.
drop policy if exists leave_read on public.leave_requests;
drop policy if exists active_seat_read on public.leave_requests;
drop policy if exists self_leave_read on public.leave_requests;
create policy active_seat_read on public.leave_requests for select to authenticated using (pilot.manages(business_id));
create policy self_leave_read on public.leave_requests for select to authenticated using (requested_by=(select auth.uid()) and coalesce(pilot.active_workspace()=business_id,false));
insert into public.assistant_conversations(business_id,actor)
select bid,uid from pilot.seats where n in (1,2,3,4,5,6);
-- One synthetic leave record per employee. The real workflow assertions are run separately.
insert into public.leave_requests(business_id,employee_id,requested_by,start_date,end_date,leave_type,status)
select business_id,id,auth_user_id,current_date+70,current_date+70,'annual','pending' from public.employees where auth_user_id is not null;
create table public.fixture_read_baseline (actor uuid primary key, leave_ids uuid[], conv_ids uuid[]);
grant select,insert on public.fixture_read_baseline to authenticated;
create function public.fixture_snapshot() returns table(leave_ids uuid[],conv_ids uuid[]) language sql security invoker set search_path='' as $$
 select coalesce((select array_agg(id order by id) from public.leave_requests),'{}'::uuid[]),coalesce((select array_agg(id order by id) from public.assistant_conversations),'{}'::uuid[]);
$$;
set role authenticated;
do $$
declare u uuid; snap record; i integer;
begin
 for i in 1..7 loop
  u:=('10000000-0000-0000-0000-'||lpad(i::text,12,'0'))::uuid;
  perform set_config('request.jwt.claim.sub',u::text,true);
  select * into snap from public.fixture_snapshot();
  insert into public.fixture_read_baseline values(u,snap.leave_ids,snap.conv_ids);
 end loop;
end$$;
reset role;
