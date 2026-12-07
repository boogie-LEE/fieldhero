alter table public.customers add column if not exists whatsapp_opt_in boolean not null default false;
alter table public.jobs add column if not exists auto_invoice boolean not null default false;
create or replace function fieldhero_private.guard_job_schedule() returns trigger language plpgsql security definer set search_path='' as $$
declare ws time;we time;st timestamp;en timestamp;other record;os timestamp;oe timestamp;
begin
 if tg_op='UPDATE' then
   if row(new.assigned_employee_id,new.scheduled_date,new.scheduled_time,new.estimated_hours,new.status) is not distinct from row(old.assigned_employee_id,old.scheduled_date,old.scheduled_time,old.estimated_hours,old.status) then return new;end if;
   if row(new.assigned_employee_id,new.scheduled_date,new.scheduled_time,new.estimated_hours) is not distinct from row(old.assigned_employee_id,old.scheduled_date,old.scheduled_time,old.estimated_hours) and old.status in ('scheduled','in-progress') and new.status in ('scheduled','in-progress') then return new;end if;
 end if;
 if new.status not in ('scheduled','in-progress') or new.assigned_employee_id is null or new.scheduled_date is null then return new;end if;
 if new.business_id is null then raise exception 'Business workspace required';end if;
 perform pg_advisory_xact_lock(hashtextextended(new.business_id::text,20261207));
 select working_start,working_end into ws,we from public.employees where id=new.assigned_employee_id and business_id=new.business_id and active;
 if not found then raise exception 'Assign an active employee in this workspace';end if;
 if new.scheduled_time is null or new.scheduled_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$' or coalesce(new.estimated_hours,0)<=0 or new.estimated_hours>24 then raise exception 'An assigned scheduled job needs a valid time and positive estimated duration';end if;
 st:=new.scheduled_date+new.scheduled_time::time;en:=st+make_interval(secs=>(new.estimated_hours*3600)::double precision);
 if st::time<ws or en::date<>new.scheduled_date or en::time>we then raise exception 'Job is outside employee working hours';end if;
 if exists(select 1 from public.leave_requests where business_id=new.business_id and employee_id=new.assigned_employee_id and status='approved' and start_date<=new.scheduled_date and end_date>=new.scheduled_date) then raise exception 'Employee has approved leave';end if;
 for other in select id,scheduled_date,scheduled_time,estimated_hours from public.jobs where business_id=new.business_id and assigned_employee_id=new.assigned_employee_id and id<>new.id and coalesce(status,'') not in ('completed','cancelled') and scheduled_date between new.scheduled_date-1 and new.scheduled_date loop
   if other.scheduled_time is null or other.scheduled_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$' or coalesce(other.estimated_hours,0)<=0 or other.estimated_hours>24 then raise exception 'An existing job has unknown time or duration; correct it before assigning more work';end if;
   os:=other.scheduled_date+other.scheduled_time::time;oe:=os+make_interval(secs=>(other.estimated_hours*3600)::double precision);
   if os<en and oe>st then raise exception 'Employee already has an overlapping job';end if;
 end loop;
 return new;
end$$;
revoke all on function fieldhero_private.guard_job_schedule() from public,anon,authenticated;
create trigger zz_fieldhero_schedule_guard before insert or update on public.jobs for each row execute function fieldhero_private.guard_job_schedule();

create or replace function public.generate_job_invoice(p_business uuid,p_job uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare j public.jobs%rowtype; existing_id uuid; sub numeric; tax_amount numeric; rate numeric; result_id uuid;
begin
 if auth.uid() is null or not public.can_manage_business(p_business) or not public.billing_feature_allowed(p_business,'core') then raise exception 'Access denied';end if;
 select * into j from public.jobs where business_id=p_business and id=p_job for update;
 if not found or j.status<>'completed' or j.approval_status<>'approved' then raise exception 'Complete and approve the job before invoicing';end if;
 select id into existing_id from public.invoices where business_id=p_business and job_id=p_job and coalesce(status,'') not in ('cancelled','void') order by created_at,id limit 1;
 if existing_id is not null then return existing_id;end if;
 if j.customer_id is null or not exists(select 1 from public.customers where business_id=p_business and id=j.customer_id) then raise exception 'Customer unavailable';end if;
 if coalesce(j.actual_hours,0)<=0 or coalesce(j.labor_rate,0)<=0 then raise exception 'Record positive actual billable hours and agreed hourly rate first';end if;
 select tax_rate into rate from public.businesses where id=p_business;
 if rate is null or rate<0 or rate>100 then raise exception 'Review business tax settings';end if;
 sub:=round(j.actual_hours*j.labor_rate,2);tax_amount:=round(sub*rate/100,2);
 if sub<=0 then raise exception 'Invoice amount must be positive';end if;
 insert into public.invoices(business_id,user_id,customer_id,job_id,invoice_number,line_items,subtotal,tax,total,amount_paid,status,due_date)
 values(p_business,auth.uid(),j.customer_id,j.id,'INV-J-'||replace(j.id::text,'-',''),jsonb_build_array(jsonb_build_object('description',j.title||' – labour','qty',j.actual_hours,'rate',j.labor_rate)),sub,tax_amount,sub+tax_amount,0,'draft',((now() at time zone 'Africa/Johannesburg')::date+14)) returning id into result_id;
 perform fieldhero_private.audit(p_business,'job.invoice.draft',result_id::text);
 return result_id;
end$$;
revoke all on function public.generate_job_invoice(uuid,uuid) from public,anon,authenticated;
grant execute on function public.generate_job_invoice(uuid,uuid) to authenticated;
create or replace function fieldhero_private.auto_job_invoice() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.auto_invoice and new.status='completed' and new.approval_status='approved' and auth.uid() is not null and public.can_manage_business(new.business_id) and coalesce(new.actual_hours,0)>0 and coalesce(new.labor_rate,0)>0 then
   perform public.generate_job_invoice(new.business_id,new.id);
 end if;return new;
end$$;
revoke all on function fieldhero_private.auto_job_invoice() from public,anon,authenticated;
create trigger fieldhero_auto_job_invoice after insert or update of status,approval_status,auto_invoice,actual_hours,labor_rate on public.jobs for each row execute function fieldhero_private.auto_job_invoice();
create or replace function public.employee_performance_summary(p_business uuid,p_start date,p_end date) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or not public.can_manage_business(p_business) or not public.billing_feature_allowed(p_business,'core') then raise exception 'Access denied';end if;
 if p_start is null or p_end is null or p_end<p_start or p_end-p_start>366 then raise exception 'Select up to one year';end if;
 select coalesce(jsonb_agg(to_jsonb(t) order by t.name,t.id),'[]'::jsonb) into result from (
 select e.id,e.name,e.active,count(j.id) as assigned,count(j.id) filter(where j.status='completed') as completed,count(j.id) filter(where j.status='completed' and j.approval_status='approved') as approved,count(j.id) filter(where j.status='cancelled') as cancelled,
 coalesce(sum(j.actual_hours) filter(where j.status='completed' and j.actual_hours>0),0) as recorded_hours,
 count(j.id) filter(where j.status='completed' and coalesce(j.actual_hours,0)<=0) as missing_hours
 from public.employees e left join public.jobs j on j.business_id=e.business_id and j.assigned_employee_id=e.id and j.scheduled_date between p_start and p_end where e.business_id=p_business group by e.id,e.name,e.active
 )t;
 return result;
end$$;
revoke all on function public.employee_performance_summary(uuid,date,date) from public,anon,authenticated;
grant execute on function public.employee_performance_summary(uuid,date,date) to authenticated;