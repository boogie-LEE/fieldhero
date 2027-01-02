-- DRAFT: isolated rehearsal required; DO NOT run against either live project.
-- Founder requested leave dates, owner/manager review, alternate-date approval and in-app employee alerts.
-- Generate a migration with the Supabase CLI after a successful isolated rehearsal.
begin;
alter table public.leave_requests add column original_start_date date, add column original_end_date date;
alter table public.leave_requests add constraint leave_original_dates_pair check (
 (original_start_date is null and original_end_date is null) or
 (original_start_date is not null and original_end_date is not null and original_end_date>=original_start_date)
);
create table public.leave_update_events(
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.businesses(id) on delete cascade,
 request_id uuid not null references public.leave_requests(id) on delete cascade,
 recipient_id uuid not null,
 kind text not null check(kind in ('pending','approved','rejected')),
 created_at timestamptz not null default now()
);
alter table public.leave_update_events enable row level security;
revoke all on public.leave_update_events from public,anon,authenticated;
grant select on public.leave_update_events to authenticated;
create function pilot.leave_event_member(b uuid) returns boolean language sql stable security definer set search_path='' as $$select auth.uid() is not null and coalesce(pilot.active_workspace()=b,false) and exists(select 1 from public.business_members m where m.business_id=b and m.user_id=auth.uid())$$;
revoke all on function pilot.leave_event_member(uuid) from public,anon,authenticated;
grant execute on function pilot.leave_event_member(uuid) to authenticated;
create policy leave_update_recipient on public.leave_update_events for select to authenticated
 using(recipient_id=(select auth.uid()) and coalesce(pilot.active_workspace()=business_id,false) and pilot.leave_event_member(business_id));
create index leave_events_recipient_recent on public.leave_update_events(business_id,recipient_id,created_at desc,id desc);
-- Only minimal events (never medical notes or payment data) are published; recording uses authenticated RLS.
do $$begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='leave_update_events') then
  alter publication supabase_realtime add table public.leave_update_events;
 end if;
end$$;
create function pilot.emit_leave_update() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' and new.status='pending' then
  insert into public.leave_update_events(business_id,request_id,recipient_id,kind)
    select distinct new.business_id,new.id,m.user_id,'pending' from public.business_members m
    where m.business_id=new.business_id and m.role in ('owner','manager') and m.user_id is not null and m.user_id<>new.requested_by;
 elsif tg_op='UPDATE' and new.status in ('approved','rejected') and new.status is distinct from old.status then
  insert into public.leave_update_events(business_id,request_id,recipient_id,kind)
    values(new.business_id,new.id,new.requested_by,new.status);
 end if;
 return new;
end$$;
revoke all on function pilot.emit_leave_update() from public,anon,authenticated;
create trigger leave_update_event after insert or update of status on public.leave_requests for each row execute function pilot.emit_leave_update();
-- Retain the original request and its duration; the same transactional schedule lock protects review.
create function pilot.review_leave_checked(p_business uuid,p_id uuid,p_action text,p_note text,p_start date,p_end date) returns void
language plpgsql security definer set search_path='' as $$
declare target uuid;req public.leave_requests%rowtype;start_day date;end_day date;alternative boolean;
begin
 if auth.uid() is null or not (coalesce(pilot.active_workspace()=p_business,false)) then raise exception 'Access denied';end if;
 if p_action is null or p_action not in ('approved','rejected','withdrawn') or length(coalesce(p_note,''))>1000 then raise exception 'Invalid action';end if;
 alternative:=p_start is not null or p_end is not null;
 if alternative and (p_action<>'approved' or p_start is null or p_end is null or length(trim(coalesce(p_note,'')))=0) then raise exception 'Alternative approval needs dates and a review note';end if;
 if p_action='withdrawn' then
  if not (coalesce(pilot.active_workspace()=p_business,false) and exists(select 1 from public.business_members m where m.business_id=p_business and m.user_id=auth.uid())) then raise exception 'Access denied';end if;
  update public.leave_requests set status='withdrawn' where business_id=p_business and id=p_id and requested_by=auth.uid() and status='pending';
  if not found then raise exception 'Request unavailable';end if;
  perform pilot.audit(p_business,'leave.withdrawn',p_id::text);return;
 end if;
 if not exists(select 1 from public.business_members m where m.business_id=p_business and m.user_id=auth.uid() and m.role in ('owner','manager')) then raise exception 'Owner or manager required';end if;
 select employee_id into target from public.leave_requests where business_id=p_business and id=p_id and status='pending' and requested_by<>auth.uid();
 if not found then raise exception 'Request unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_business::text,20261207));
 perform 1 from public.employees where business_id=p_business and id=target and active for update;
 if not found then raise exception 'Active employee required';end if;
 select * into req from public.leave_requests where business_id=p_business and id=p_id and employee_id=target and status='pending' and requested_by<>auth.uid() for update;
 if not found then raise exception 'Request unavailable';end if;
 start_day:=coalesce(p_start,req.start_date);end_day:=coalesce(p_end,req.end_date);
 if alternative and (start_day < (now() at time zone 'Africa/Johannesburg')::date or end_day-start_day<>req.end_date-req.start_date or start_day=req.start_date) then raise exception 'Choose a different future date with the same duration';end if;
 if p_action='approved' then
  if exists(select 1 from public.leave_requests l where l.business_id=p_business and l.employee_id=target and l.id<>p_id and l.status in ('pending','approved') and l.start_date<=end_day and l.end_date>=start_day) then raise exception 'Overlapping leave request';end if;
  if exists(select 1 from public.jobs j where j.business_id=p_business and j.assigned_employee_id=target and j.status in ('scheduled','in-progress') and j.scheduled_date between start_day and end_day) then raise exception 'Reschedule the assigned jobs before approving leave';end if;
 end if;
 update public.leave_requests set status=p_action,review_note=coalesce(p_note,''),reviewed_by=auth.uid(),reviewed_at=now(),
  original_start_date=case when alternative then req.start_date else req.original_start_date end,
  original_end_date=case when alternative then req.end_date else req.original_end_date end,
  start_date=start_day,end_date=end_day where business_id=p_business and id=p_id and status='pending';
 if not found then raise exception 'Request unavailable';end if;
 perform pilot.audit(p_business,case when alternative then 'leave.approved_alternative' else 'leave.'||p_action end,p_id::text);
end$$;
revoke all on function pilot.review_leave_checked(uuid,uuid,text,text,date,date) from public,anon,authenticated;
create or replace function public.review_leave(p_business uuid,p_id uuid,p_action text,p_note text default '') returns void
language sql security definer set search_path='' as $$select pilot.review_leave_checked(p_business,p_id,p_action,p_note,null,null)$$;
revoke all on function public.review_leave(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.review_leave(uuid,uuid,text,text) to authenticated;
create function public.review_leave_alternative(p_business uuid,p_id uuid,p_start date,p_end date,p_note text) returns void
language sql security definer set search_path='' as $$select pilot.review_leave_checked(p_business,p_id,'approved',p_note,p_start,p_end)$$;
revoke all on function public.review_leave_alternative(uuid,uuid,date,date,text) from public,anon,authenticated;
grant execute on function public.review_leave_alternative(uuid,uuid,date,date,text) to authenticated;
-- Beta keeps the active-cohort seat boundary. No employee seat, account or role is provisioned here.
-- A self-linked employee may request only after a separately authorized active seat exists.
create or replace function public.request_leave(p_business uuid,p_employee uuid,p_start date,p_end date,p_type text,p_note text) returns uuid
language plpgsql security definer set search_path='' as $$
declare result_id uuid;
begin
 if auth.uid() is null or not (coalesce(pilot.active_workspace()=p_business,false) and exists(select 1 from public.business_members m where m.business_id=p_business and m.user_id=auth.uid())) or not exists(select 1 from public.employees e where e.business_id=p_business and e.id=p_employee and e.active and (e.auth_user_id=auth.uid() or pilot.manages(p_business))) then raise exception 'Access denied';end if;
 if p_start is null or p_end is null or p_end<p_start or p_end-p_start>365 or p_start<current_date-interval '365 days' or length(coalesce(p_note,''))>1000 then raise exception 'Invalid dates or note';end if;
 perform 1 from public.employees e where e.id=p_employee and e.business_id=p_business for update;
 if exists(select 1 from public.leave_requests r where r.business_id=p_business and r.employee_id=p_employee and r.status in ('pending','approved') and r.start_date<=p_end and r.end_date>=p_start) then raise exception 'Overlapping leave request';end if;
 insert into public.leave_requests(business_id,employee_id,requested_by,start_date,end_date,leave_type,note)
 values(p_business,p_employee,auth.uid(),p_start,p_end,p_type,coalesce(p_note,'')) returning id into result_id;return result_id;
end$$;
revoke all on function public.request_leave(uuid,uuid,date,date,text,text) from public,anon,authenticated;
grant execute on function public.request_leave(uuid,uuid,date,date,text,text) to authenticated;
create policy self_leave_read on public.leave_requests for select to authenticated using(
 requested_by=(select auth.uid()) and coalesce(pilot.active_workspace()=business_id,false)
);
-- An approved absence must also prevent subsequent assignments. The review and job triggers share the same lock.
create function pilot.guard_leave_job() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' then
  if row(new.business_id,new.assigned_employee_id,new.scheduled_date,new.status) is not distinct from row(old.business_id,old.assigned_employee_id,old.scheduled_date,old.status) then return new;end if;
 end if;
 if new.status not in ('scheduled','in-progress') or new.assigned_employee_id is null or new.scheduled_date is null then return new;end if;
 perform pg_advisory_xact_lock(hashtextextended(new.business_id::text,20261207));
 if exists(select 1 from public.leave_requests l where l.business_id=new.business_id and l.employee_id=new.assigned_employee_id and l.status='approved' and l.start_date<=new.scheduled_date and l.end_date>=new.scheduled_date) then raise exception 'Employee has approved leave';end if;
 return new;
end$$;
revoke all on function pilot.guard_leave_job() from public,anon,authenticated;
create trigger zz_pilot_leave_job_guard before insert or update of business_id,assigned_employee_id,scheduled_date,status on public.jobs for each row execute function pilot.guard_leave_job();
commit;
-- Rollback is a separately reviewed migration. Do not delete notification history or original dates.
