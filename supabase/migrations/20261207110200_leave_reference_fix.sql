begin;
create or replace function public.request_leave(p_business uuid,p_employee uuid,p_start date,p_end date,p_type text,p_note text) returns uuid language plpgsql security definer set search_path='' as $$
declare result_id uuid;
begin
 if not fieldhero_private.employee_feature(p_business,'leave','pro') or not exists(select 1 from public.employees e where e.business_id=p_business and e.id=p_employee and e.auth_user_id=auth.uid() and e.active) then raise exception 'Access denied';end if;
 if p_start is null or p_end is null or p_start<current_date-interval '365 days' or length(coalesce(p_note,''))>1000 then raise exception 'Invalid dates or note';end if;
 perform 1 from public.employees e where e.id=p_employee and e.business_id=p_business for update;
 if exists(select 1 from public.leave_requests r where r.business_id=p_business and r.employee_id=p_employee and r.status in ('pending','approved') and r.start_date<=p_end and r.end_date>=p_start) then raise exception 'Overlapping leave request';end if;
 insert into public.leave_requests(business_id,employee_id,requested_by,start_date,end_date,leave_type,note) values(p_business,p_employee,auth.uid(),p_start,p_end,p_type,coalesce(p_note,'')) returning leave_requests.id into result_id;return result_id;
end$$;
commit;