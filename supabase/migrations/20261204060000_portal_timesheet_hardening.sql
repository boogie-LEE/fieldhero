begin;
-- Only the original random secret, never the stored hash, can be used by a portal visitor.
create function public.customer_portal_view_token(p_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' then return null; end if;
 return public.customer_portal_view(pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_token,'UTF8')),'hex'));
end;
$$;
revoke all on function public.customer_portal_view(text) from anon,authenticated,public;
revoke all on function public.customer_portal_view_token(text) from public;
grant execute on function public.customer_portal_view_token(text) to anon,authenticated;
-- A manager can close a stranded entry even when an employee has been deactivated.
create or replace function public.clock_out_employee(p_business uuid,p_entry uuid,p_notes text default '')
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Access denied'; end if;
 if length(coalesce(p_notes,''))>2000 then raise exception 'Notes too long'; end if;
 update public.employee_timesheets t set ended_at=now(),status='submitted',notes=coalesce(p_notes,'')
 where t.business_id=p_business and t.id=p_entry and t.status='open'
 and (public.can_manage_business(t.business_id) or public.can_use_timesheet_employee(t.business_id,t.employee_id));
 if not found then raise exception 'Open timesheet not available'; end if;
end;
$$;
commit;
