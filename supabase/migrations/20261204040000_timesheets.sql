begin;
create table public.employee_timesheets(
 id uuid primary key default gen_random_uuid(), business_id uuid not null, employee_id uuid not null, job_id uuid,
 started_at timestamptz not null default now(), ended_at timestamptz, notes text not null default '',
 status text not null default 'open' check(status in ('open','submitted','approved','rejected')),
 reviewed_by uuid, reviewed_at timestamptz, review_note text,
 foreign key(business_id,employee_id) references public.employees(business_id,id) on delete restrict,
 foreign key(business_id,job_id) references public.jobs(business_id,id) on delete restrict,
 check(ended_at is null or ended_at>=started_at),check((status='open')=(ended_at is null)),check(length(notes)<=2000)
);
create unique index timesheet_one_open on public.employee_timesheets(business_id,employee_id) where ended_at is null;
create index timesheet_business_date on public.employee_timesheets(business_id,started_at desc);
alter table public.employee_timesheets enable row level security;
revoke all on public.employee_timesheets from anon,authenticated;
grant select on public.employee_timesheets to authenticated;
create function public.can_use_timesheet_employee(p_business uuid,p_employee uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.employees e where e.business_id=p_business and e.id=p_employee and e.active and (public.can_manage_business(p_business) or (e.auth_user_id=auth.uid() and public.is_business_member(p_business))));
$$;
revoke all on function public.can_use_timesheet_employee(uuid,uuid) from public;
grant execute on function public.can_use_timesheet_employee(uuid,uuid) to authenticated;
create policy timesheet_read on public.employee_timesheets for select to authenticated using(public.can_manage_business(business_id) or public.can_use_timesheet_employee(business_id,employee_id));
create function public.clock_in_employee(p_business uuid,p_employee uuid,p_job uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if not public.can_use_timesheet_employee(p_business,p_employee) then raise exception 'Access denied'; end if;
 if p_job is not null and not exists(select 1 from public.jobs j where j.business_id=p_business and j.id=p_job and (j.assigned_employee_id=p_employee or public.can_manage_business(p_business))) then raise exception 'Job unavailable'; end if;
 insert into public.employee_timesheets(business_id,employee_id,job_id) values(p_business,p_employee,p_job)
 on conflict(business_id,employee_id) where ended_at is null do nothing returning id into result;
 if result is null then raise exception 'Employee already clocked in'; end if;
 return result;
end;
$$;
create function public.clock_out_employee(p_business uuid,p_entry uuid,p_notes text default '')
returns void language plpgsql security definer set search_path='' as $$
begin
 if length(coalesce(p_notes,''))>2000 then raise exception 'Notes too long'; end if;
 update public.employee_timesheets t set ended_at=now(),status='submitted',notes=coalesce(p_notes,'')
 where t.business_id=p_business and t.id=p_entry and t.status='open' and public.can_use_timesheet_employee(t.business_id,t.employee_id);
 if not found then raise exception 'Open timesheet not available'; end if;
end;
$$;
create function public.review_timesheet(p_business uuid,p_entry uuid,p_approve boolean,p_note text default '')
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.can_manage_business(p_business) then raise exception 'Access denied'; end if;
 if p_approve is null or length(coalesce(p_note,''))>500 or (not p_approve and length(trim(coalesce(p_note,'')))=0) then raise exception 'Invalid review'; end if;
 update public.employee_timesheets set status=case when p_approve then 'approved' else 'rejected' end,reviewed_by=auth.uid(),reviewed_at=now(),review_note=coalesce(p_note,'')
 where business_id=p_business and id=p_entry and status='submitted';
 if not found then raise exception 'Timesheet already reviewed or unavailable'; end if;
end;
$$;
revoke all on function public.clock_in_employee(uuid,uuid,uuid),public.clock_out_employee(uuid,uuid,text),public.review_timesheet(uuid,uuid,boolean,text) from public;
grant execute on function public.clock_in_employee(uuid,uuid,uuid),public.clock_out_employee(uuid,uuid,text),public.review_timesheet(uuid,uuid,boolean,text) to authenticated;
commit;
