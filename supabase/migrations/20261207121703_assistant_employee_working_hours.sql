alter table public.employees add column if not exists working_start time not null default '08:00', add column if not exists working_end time not null default '17:00';
alter table public.employees add constraint employee_working_hours_order check (working_start < working_end);
create or replace function public.assistant_schedule(p_business uuid,p_job uuid,p_employee uuid,p_date date,p_time text,p_hours numeric,p_commit boolean default false,p_expected jsonb default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare j public.jobs%rowtype; snapshot jsonb; issues jsonb:='[]'; start_at timestamp;end_at timestamp;other record;os timestamp;oe timestamp;work_start time;work_end time;
begin
 if not public.can_manage_business(p_business) or not public.billing_feature_allowed(p_business,'enterprise') then raise exception 'Access denied';end if;
 if p_job is null or p_employee is null or p_date is null or p_time is null or p_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or p_hours is null or p_hours not between 0.25 and 12 or p_hours<>round(p_hours,2) then raise exception 'Invalid scheduling inputs';end if;
 if p_commit then perform pg_advisory_xact_lock(hashtextextended(p_business::text,20261207));end if;
 select * into j from public.jobs where id=p_job and business_id=p_business for update;
 if not found or coalesce(j.status,'') not in ('scheduled','in-progress') then raise exception 'Open job unavailable';end if;
 snapshot:=jsonb_build_object('employee',j.assigned_employee_id,'date',j.scheduled_date,'time',j.scheduled_time,'hours',j.estimated_hours,'status',j.status);
 select working_start,working_end into work_start,work_end from public.employees where id=p_employee and business_id=p_business and active;
 if not found then issues:=issues||jsonb_build_array('Employee is not active in this workspace');end if;
 start_at:=p_date+p_time::time;end_at:=start_at+make_interval(secs=>(p_hours*3600)::double precision);
 if start_at::time<work_start or end_at::date<>p_date or end_at::time>work_end then issues:=issues||jsonb_build_array('Outside employee working hours ('||work_start::text||'–'||work_end::text||')');end if;
 if exists(select 1 from public.leave_requests where business_id=p_business and employee_id=p_employee and status='approved' and start_date<=p_date and end_date>=p_date) then issues:=issues||jsonb_build_array('Employee has approved leave on this date');end if;
 for other in select id,title,scheduled_date,scheduled_time,estimated_hours from public.jobs where business_id=p_business and assigned_employee_id=p_employee and id<>p_job and coalesce(status,'') not in ('cancelled','completed') and scheduled_date between p_date-1 and p_date loop
 if other.scheduled_time is null or other.scheduled_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$' or coalesce(other.estimated_hours,0)<=0 or other.estimated_hours>24 then issues:=issues||jsonb_build_array('Cannot verify duration/time for existing job: '||other.title);
 else os:=other.scheduled_date+other.scheduled_time::time;oe:=os+make_interval(secs=>(other.estimated_hours*3600)::double precision);if os<end_at and oe>start_at then issues:=issues||jsonb_build_array('Overlapping job: '||other.title);end if;end if;
 end loop;
 if p_commit then
 if p_expected is distinct from snapshot then raise exception 'Job changed since preview; check again';end if;
 if jsonb_array_length(issues)>0 then raise exception 'Schedule conflict; check again';end if;
 update public.jobs set assigned_employee_id=p_employee,scheduled_date=p_date,scheduled_time=p_time,estimated_hours=p_hours where id=p_job and business_id=p_business;
 perform fieldhero_private.audit(p_business,'assistant.schedule.saved',p_job::text);
 end if;
 return jsonb_build_object('ok',jsonb_array_length(issues)=0,'issues',issues,'snapshot',snapshot,'start',start_at,'end',end_at,'saved',p_commit);
end$$;

create or replace function public.assistant_set_working_hours(p_business uuid,p_employee uuid,p_start time,p_end time) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.can_manage_business(p_business) or not public.billing_feature_allowed(p_business,'enterprise') then raise exception 'Access denied';end if;
 if p_start is null or p_end is null or p_start>=p_end then raise exception 'Start must precede end';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_business::text,20261207));
 update public.employees set working_start=p_start,working_end=p_end where id=p_employee and business_id=p_business and active;
 if not found then raise exception 'Active employee unavailable';end if;
 perform fieldhero_private.audit(p_business,'assistant.hours.saved',p_employee::text);
end$$;
create or replace function public.assistant_suggest_employees(p_business uuid,p_job uuid,p_date date,p_time text,p_hours numeric) returns jsonb language plpgsql security definer set search_path='' as $$
declare e record; checked jsonb; results jsonb:='[]';
begin
 if not public.can_manage_business(p_business) or not public.billing_feature_allowed(p_business,'enterprise') then raise exception 'Access denied';end if;
 for e in select em.id,em.name,(select count(*) from public.jobs j where j.business_id=p_business and j.assigned_employee_id=em.id and j.scheduled_date=p_date and j.id<>p_job and coalesce(j.status,'') not in ('cancelled','completed')) as workload from public.employees em where em.business_id=p_business and em.active order by workload,em.name,em.id limit 100 loop
 checked:=public.assistant_schedule(p_business,p_job,e.id,p_date,p_time,p_hours,false,null);
 if (checked->>'ok')::boolean then results:=results||jsonb_build_array(jsonb_build_object('id',e.id,'name',e.name,'jobs',e.workload));end if;
 exit when jsonb_array_length(results)>=10;
 end loop;
 return results;
end$$;
revoke all on function public.assistant_set_working_hours(uuid,uuid,time,time),public.assistant_suggest_employees(uuid,uuid,date,text,numeric) from public,anon,authenticated;
grant execute on function public.assistant_set_working_hours(uuid,uuid,time,time),public.assistant_suggest_employees(uuid,uuid,date,text,numeric) to authenticated;