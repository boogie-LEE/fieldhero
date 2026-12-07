begin;
create function public.billing_staff_profiles(p_business uuid) returns table(id uuid,name text,email text,linked boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from public.business_members m where m.business_id=p_business and m.user_id=auth.uid() and m.role in ('owner','admin')) then raise exception 'Access denied';end if;
 return query select e.id,e.name,e.email,e.auth_user_id is not null from public.employees e where e.business_id=p_business and e.active is true order by e.name limit 1000;
end $$;
create function public.billing_deactivate_staff(p_business uuid,p_employee uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.business_members m where m.business_id=p_business and m.user_id=auth.uid() and m.role in ('owner','admin')) then raise exception 'Access denied';end if;
 update public.employees set active=false where business_id=p_business and id=p_employee and active is true;
 if not found then raise exception 'Employee unavailable';end if;
end $$;
revoke all on function public.billing_staff_profiles(uuid),public.billing_deactivate_staff(uuid,uuid) from public,anon,authenticated;
grant execute on function public.billing_staff_profiles(uuid),public.billing_deactivate_staff(uuid,uuid) to authenticated;
commit;