begin;
create or replace function public.assign_checklist(p_business uuid,p_job uuid,p_template uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare result_id uuid;
begin
 if not public.can_manage_business(p_business) then raise exception 'Access denied';end if;
 perform 1 from public.jobs j where j.id=p_job and j.business_id=p_business and j.status<>'completed' and coalesce(j.approval_status,'')<>'approved' for update;if not found then raise exception 'Open job required';end if;
 insert into public.job_checklists(business_id,job_id,template_id,name,items) select p_business,p_job,t.id,t.name,t.items from public.checklist_templates t where t.business_id=p_business and t.id=p_template returning job_checklists.id into result_id;
 if result_id is null then raise exception 'Template unavailable';end if;return result_id;
end$$;
create or replace function public.can_use_timesheet_employee(p_business uuid,p_employee uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and public.billing_feature_allowed(p_business,'pro') and exists(select 1 from public.employees e where e.business_id=p_business and e.id=p_employee and e.active and (public.can_manage_business(p_business) or (e.auth_user_id=auth.uid() and fieldhero_private.employee_feature(p_business,'attendance','pro'))))
$$;
-- Audit selected administrative changes without including passwords, codes, message contents or coordinates.
create function fieldhero_private.audit_admin_change() returns trigger language plpgsql security definer set search_path='' as $$
declare b uuid; target text;
begin
 if tg_table_name='businesses' then b:=new.id;target:=new.id::text;
 elsif tg_table_name='business_members' then b:=case when tg_op='DELETE' then old.business_id else new.business_id end;target:=case when tg_op='DELETE' then old.user_id::text else new.user_id::text end;
 else b:=new.business_id;target:=case when tg_table_name='employee_recovery_codes' then new.employee_user_id::text else new.business_id::text end;
 end if;
 -- Avoid logging cascading tenant deletions.
 if exists(select 1 from public.businesses where id=b) then perform fieldhero_private.audit(b,tg_table_name||'.'||lower(tg_op),target);end if;
 if tg_op='DELETE' then return old;end if;return new;
end$$;
create trigger audit_members after insert or update or delete on public.business_members for each row execute function fieldhero_private.audit_admin_change();
create trigger audit_recovery after insert on public.employee_recovery_codes for each row execute function fieldhero_private.audit_admin_change();
create trigger audit_business after update on public.businesses for each row when (old.name is distinct from new.name or old.logo_url is distinct from new.logo_url or old.tax_rate is distinct from new.tax_rate or old.email is distinct from new.email or old.phone is distinct from new.phone) execute function fieldhero_private.audit_admin_change();
create trigger audit_subscription after update on public.business_subscriptions for each row when (old.status is distinct from new.status or old.plan_code is distinct from new.plan_code) execute function fieldhero_private.audit_admin_change();
create function public.save_company_logo(p_business uuid,p_logo text) returns void language plpgsql security definer set search_path='' as $$begin
 if not public.can_manage_business(p_business) then raise exception 'Access denied';end if;
 if p_logo is not null and (length(p_logo)>180000 or p_logo !~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$') then raise exception 'Invalid company logo';end if;
 update public.businesses set logo_url=p_logo where id=p_business;
end$$;
revoke all on function public.save_company_logo(uuid,text) from public,anon,authenticated;
grant execute on function public.save_company_logo(uuid,text) to authenticated;
do $$declare d text;begin
 select pg_get_functiondef('public.customer_portal_view(text)'::regprocedure) into d;
 if position('''logo''' in d)=0 then
 d:=replace(d,'''phone'',b.phone)','''phone'',b.phone,''logo'',case when length(b.logo_url)<=180000 and b.logo_url ~ ''^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$'' then b.logo_url else null end)');
 if position('''logo''' in d)=0 then raise exception 'Portal branding patch failed';end if;execute d;end if;
end$$;
commit;