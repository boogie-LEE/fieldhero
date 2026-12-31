-- ISOLATED disposable PostgreSQL fixture. NOT for any hosted workspace.
create role anon nologin;
create role authenticated nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to authenticated,anon;
create schema fieldhero_private;
create schema pilot;
grant usage on schema fieldhero_private,pilot to authenticated;
create table public.businesses(id uuid primary key, fixture_plan text not null default 'pro');
create table public.business_members(id uuid primary key default gen_random_uuid(),business_id uuid not null references businesses(id),user_id uuid,role text);
create table public.employees(id uuid primary key default gen_random_uuid(),business_id uuid not null references businesses(id),auth_user_id uuid,active boolean,working_start time default '08:00',working_end time default '17:00',unique(business_id,id));
create table public.jobs(id uuid primary key default gen_random_uuid(),business_id uuid not null references businesses(id),assigned_employee_id uuid,status text,scheduled_date date,scheduled_time text,estimated_hours numeric);
create table public.leave_requests(id uuid primary key default gen_random_uuid(),business_id uuid not null,employee_id uuid not null,requested_by uuid not null,start_date date not null,end_date date not null,leave_type text not null check(leave_type in ('annual','sick','family','unpaid','other')),note text not null default '',status text not null default 'pending' check(status in ('pending','approved','rejected','withdrawn')),review_note text,reviewed_by uuid,reviewed_at timestamptz,created_at timestamptz not null default now(),foreign key(business_id,employee_id) references employees(business_id,id),check(end_date>=start_date and end_date-start_date<=365));
create table public.workspace_audit_events(business_id uuid,actor uuid,action text,target_id text);
create table public.employee_feature_permissions(business_id uuid,user_id uuid,feature text,enabled boolean,unique(business_id,user_id,feature));
create table pilot.seats(n integer primary key,uid uuid,bid uuid,enabled boolean);
create table pilot.cohort(singleton boolean primary key,opens timestamptz);
create table pilot.action_log(bid uuid,actor uuid,action text,ref text,recorded_at timestamptz);
create publication supabase_realtime;
-- Only effective plan itself is a fixture, while the inspected business role/feature functions are retained.
create function fieldhero_private.effective_plan(p_business uuid) returns text language sql stable security definer set search_path='' as $$select b.fixture_plan from public.businesses b where b.id=p_business$$;
create function fieldhero_private.has_feature(p_business uuid,p_feature text) returns boolean language sql stable security definer set search_path='' as $$select coalesce(case fieldhero_private.effective_plan(p_business) when 'trial' then p_feature in ('core','pro','enterprise') when 'enterprise' then p_feature in ('core','pro','enterprise') when 'pro' then p_feature in ('core','pro') when 'starter' then p_feature='core' else false end,false)$$;
create function public.is_business_member(target_business_id uuid) returns boolean language sql stable security definer set search_path='' as $$select exists(select 1 from public.business_members bm where bm.business_id=target_business_id and bm.user_id=(select auth.uid()))$$;
create function public.can_manage_business(target_business_id uuid) returns boolean language sql stable security definer set search_path='' as $$select fieldhero_private.has_feature(target_business_id,'core') and exists(select 1 from public.business_members m where m.business_id=target_business_id and m.user_id=auth.uid() and m.role in ('owner','admin','manager'))$$;
alter table public.leave_requests enable row level security;
grant select on public.leave_requests to authenticated;
CREATE OR REPLACE FUNCTION pilot.active_workspace()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
select s.bid from pilot.seats s cross join pilot.cohort w where s.uid=auth.uid() and s.enabled and now()>=w.opens and now()<w.opens+interval '480 hours'
$function$
;
CREATE OR REPLACE FUNCTION public.billing_feature_allowed(p_business uuid, p_feature text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$select coalesce(p_business=pilot.active_workspace() and p_feature='enterprise',false)$function$
;
CREATE OR REPLACE FUNCTION pilot.manages(b uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce(b=pilot.active_workspace() and exists(select 1 from public.business_members m
 where m.user_id=auth.uid() and m.business_id=b and m.role in ('owner','admin','manager')),false);
$function$
;
CREATE OR REPLACE FUNCTION pilot.audit(b uuid, ev text, ref text)
 RETURNS void
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 insert into pilot.action_log values(b,auth.uid(),ev,ref,now());
$function$
;
CREATE OR REPLACE FUNCTION public.request_leave(p_business uuid, p_employee uuid, p_start date, p_end date, p_type text, p_note text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result_id uuid;
begin
 if not pilot.manages(p_business) or not exists(select 1 from public.employees e where e.business_id=p_business and e.id=p_employee and e.active) then raise exception 'Access denied';end if;
 if p_start is null or p_end is null or p_start<current_date-interval '365 days' or length(coalesce(p_note,''))>1000 then raise exception 'Invalid dates or note';end if;
 perform 1 from public.employees e where e.id=p_employee and e.business_id=p_business for update;
 if exists(select 1 from public.leave_requests r where r.business_id=p_business and r.employee_id=p_employee and r.status in ('pending','approved') and r.start_date<=p_end and r.end_date>=p_start) then raise exception 'Overlapping leave request';end if;
 insert into public.leave_requests(business_id,employee_id,requested_by,start_date,end_date,leave_type,note) values(p_business,p_employee,auth.uid(),p_start,p_end,p_type,coalesce(p_note,'')) returning leave_requests.id into result_id;return result_id;
end$function$
;
CREATE OR REPLACE FUNCTION public.review_leave(p_business uuid, p_id uuid, p_action text, p_note text DEFAULT ''::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$begin
 if p_action not in ('approved','rejected','withdrawn') or length(coalesce(p_note,''))>1000 then raise exception 'Invalid action';end if;
 if p_action='withdrawn' then update public.leave_requests set status=p_action where business_id=p_business and id=p_id and requested_by=auth.uid() and status='pending' and pilot.manages(p_business);
 else if not pilot.manages(p_business) then raise exception 'Access denied';end if;
 update public.leave_requests set status=p_action,review_note=p_note,reviewed_by=auth.uid(),reviewed_at=now() where business_id=p_business and id=p_id and status='pending' and requested_by<>auth.uid();end if;
 if not found then raise exception 'Request unavailable';end if;perform pilot.audit(p_business,'leave.'||p_action,p_id::text);
end$function$
;
create policy active_seat_read on public.leave_requests for select to authenticated using (pilot.manages(business_id));
insert into businesses(id) values('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
insert into business_members(business_id,user_id,role) values
('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','owner'),('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','manager'),('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000003','admin'),('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000004','employee'),('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000006','employee'),('00000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000005','owner');
insert into employees(id,business_id,auth_user_id,active) values
('20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000004',true),('20000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000006',true),('20000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000005',true);
insert into pilot.cohort values(true,now()-interval '1 day');
insert into pilot.seats(n,uid,bid,enabled) values (1,'10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001',true),(2,'10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000001',true),(3,'10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000001',true),(4,'10000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000001',true),(5,'10000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-000000000002',true),(6,'10000000-0000-0000-0000-000000000006','00000000-0000-0000-0000-000000000001',true);
insert into employees(id,business_id,auth_user_id,active) values('20000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002',true);
