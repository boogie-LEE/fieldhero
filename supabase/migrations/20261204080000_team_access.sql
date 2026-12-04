begin;
-- Deny unauthenticated execution of private routines, including explicit grants made by default privileges.
do $$ declare f record; begin
 for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef and p.proname in ('accept_quote_in_person','add_platform_support_note','adjust_inventory','archive_inventory_item','assign_fieldhero_business','can_access_job_photo','can_manage_business','can_use_timesheet_employee','clock_in_employee','clock_out_employee','create_customer_portal_link','current_business_ids','employee_set_job_photo','employee_update_job_status','handle_new_fieldhero_user','handle_new_user','is_business_member','is_platform_admin','list_customer_portal_links','list_platform_support_notes','platform_business_directory','platform_business_usage','platform_statistics','platform_usage_summary','record_invoice_payment_change','record_workspace_activity','review_timesheet','revoke_customer_portal_link') loop
 execute format('revoke execute on function %s from public,anon',f.sig);
 end loop;
end $$;
revoke execute on function public.assign_fieldhero_business(),public.handle_new_fieldhero_user(),public.handle_new_user(),public.record_invoice_payment_change() from authenticated;
alter policy fieldhero_tenant_select on public.employees using(public.can_manage_business(business_id) or (auth_user_id=auth.uid() and public.is_business_member(business_id)));
create function public.list_team_access(p_business uuid)
returns table(user_id uuid,email text,role text,joined_at timestamptz)
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.business_members m where m.business_id=p_business and m.user_id=auth.uid() and m.role in ('owner','admin')) then raise exception 'Access denied'; end if;
 return query select m.user_id,u.email::text,m.role,m.created_at from public.business_members m join auth.users u on u.id=m.user_id where m.business_id=p_business order by m.created_at limit 1000;
end; $$;
create function public.manage_team_access(p_business uuid,p_user uuid,p_role text)
returns void language plpgsql security definer set search_path='' as $$
declare caller_role text; target_role text; target_email text;
begin
 if auth.uid() is null or p_user=auth.uid() or p_role is null or p_role not in ('employee','manager','revoke') then raise exception 'Invalid team access request'; end if;
 -- Serialize membership changes within a business.
 perform 1 from public.businesses where id=p_business for update;
 select m.role into caller_role from public.business_members m where m.business_id=p_business and m.user_id=auth.uid();
 select m.role into target_role from public.business_members m where m.business_id=p_business and m.user_id=p_user for update;
 if caller_role is null or caller_role not in ('owner','admin') or target_role is null or target_role not in ('employee','manager') then raise exception 'Access denied'; end if;
 if p_role='revoke' then
  select email into target_email from auth.users where id=p_user;
  update public.employees set active=false where business_id=p_business and auth_user_id=p_user;
  delete from public.business_invites where business_id=p_business and lower(email)=lower(target_email) and accepted_at is null;
  delete from public.business_members where business_id=p_business and user_id=p_user;
 else
  update public.business_members set role=p_role where business_id=p_business and user_id=p_user;
 end if;
end; $$;
revoke all on function public.list_team_access(uuid),public.manage_team_access(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.list_team_access(uuid),public.manage_team_access(uuid,uuid,text) to authenticated;
commit;