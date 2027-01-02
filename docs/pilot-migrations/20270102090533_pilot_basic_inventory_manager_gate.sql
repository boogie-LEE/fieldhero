-- Applied to isolated beta 2 January 2027 after successful PostgreSQL CI 53275967183.
begin;
CREATE OR REPLACE FUNCTION public.adjust_inventory(p_business uuid, p_item uuid, p_operation uuid, p_delta numeric, p_reason text, p_job uuid DEFAULT NULL::uuid)
 RETURNS numeric
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare i public.inventory_items; m public.inventory_movements;
begin
 if p_business is null or p_business is distinct from pilot.active_workspace() then raise exception 'Inactive pilot';end if;
 if not pilot.manages(p_business) then raise exception 'Management access required';end if;
 select * into strict i from public.inventory_items where business_id=p_business and id=p_item for update;
 select * into m from public.inventory_movements where business_id=p_business and operation=p_operation;
 if found then
 if m.item_id<>p_item or m.delta<>p_delta or m.reason<>p_reason or m.job_id is distinct from p_job then raise exception 'Conflicting operation';end if;
 return i.quantity;end if;
 if i.archived_at is not null or p_delta is null or p_delta=0 or p_delta<>round(p_delta,3) or i.quantity+p_delta<0 or coalesce(trim(p_reason),'')='' then raise exception 'Check quantity and reason. Stock cannot go below zero.';end if;
 if i.unit in ('crates','birds','bottles','each','cans') and p_delta<>trunc(p_delta) then raise exception 'Use a whole number for this unit.';end if;
 if p_job is not null and not exists(select from public.jobs where id=p_job and business_id=p_business) then raise exception 'Invalid job';end if;
 insert into public.inventory_movements(business_id,item_id,operation,delta,reason,job_id) values(p_business,p_item,p_operation,p_delta,p_reason,p_job);
 update public.inventory_items set quantity=quantity+p_delta where id=p_item returning quantity into i.quantity;return i.quantity;end$function$
 ;
CREATE OR REPLACE FUNCTION public.archive_inventory_item(p_business uuid, p_item uuid, p_archive boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin if not pilot.manages(p_business) then raise exception 'Management access required';end if; update public.inventory_items set archived_at=case when p_archive then now() end where id=p_item and business_id=p_business and business_id=pilot.active_workspace() and quantity=0;
if not found then raise exception 'Only zero-stock items can be archived or restored.';end if;end$function$
 ;
alter policy pilot_items on public.inventory_items using (business_id=pilot.active_workspace() and pilot.manages(business_id)) with check (business_id=pilot.active_workspace() and pilot.manages(business_id));
alter policy pilot_stock_log on public.inventory_movements using (business_id=pilot.active_workspace() and pilot.manages(business_id));
revoke all on function public.adjust_inventory(uuid,uuid,uuid,numeric,text,uuid) from public,anon;
revoke all on function public.archive_inventory_item(uuid,uuid,boolean) from public,anon;
grant execute on function public.adjust_inventory(uuid,uuid,uuid,numeric,text,uuid), public.archive_inventory_item(uuid,uuid,boolean) to authenticated;
commit;
