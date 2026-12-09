-- SECURITY INVOKER: RLS and table grants remain in force.
create or replace function public.workspace_dashboard_summary(p_business uuid)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare member_role text; manager_access boolean; active_jobs bigint; customer_count bigint; received numeric:=0; outstanding numeric:=0; recent jsonb;
begin
 if auth.uid() is null then raise exception 'Access denied';end if;
 select m.role into member_role from public.business_members m where m.business_id=p_business and m.user_id=auth.uid();
 if not found then raise exception 'Access denied';end if;
 manager_access:=member_role in ('owner','admin','manager') and public.can_manage_business(p_business);
 select count(*) into active_jobs from public.jobs j where j.business_id=p_business and j.status in ('scheduled','in-progress');
 select count(*) into customer_count from public.customers c where c.business_id=p_business;
 if manager_access then
  select coalesce(sum(greatest(0,coalesce(i.amount_paid,0))),0),coalesce(sum(greatest(0,coalesce(i.total,0)-coalesce(i.amount_paid,0))),0)
  into received,outstanding from public.invoices i where i.business_id=p_business and coalesce(lower(i.status),'') not in ('draft','cancelled','void');
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',j.id,'title',j.title,'status',j.status,'scheduled_date',j.scheduled_date,'estimated_hours',case when manager_access then j.estimated_hours else null end,'labor_rate',case when manager_access then j.labor_rate else null end) order by j.created_at desc nulls last,j.id),'[]'::jsonb)
 into recent from (select id,title,status,scheduled_date,estimated_hours,labor_rate,created_at from public.jobs where business_id=p_business order by created_at desc nulls last,id limit 5) j;
 return jsonb_build_object('jobs',active_jobs,'customers',customer_count,'revenue',received,'outstanding',outstanding,'recentJobs',recent);
end $$;
revoke all on function public.workspace_dashboard_summary(uuid) from public,anon;
grant execute on function public.workspace_dashboard_summary(uuid) to authenticated;
