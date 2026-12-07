CREATE OR REPLACE FUNCTION public.whatsapp_worker_claim(p_business uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare q fieldhero_private.whatsapp_outbox%rowtype; c public.customers%rowtype; j public.jobs%rowtype; i public.invoices%rowtype; b text; args jsonb; today date:=(now() at time zone 'Africa/Johannesburg')::date;
begin
 if not exists(select 1 from fieldhero_private.whatsapp_workspaces where business_id=p_business and enabled) or not fieldhero_private.has_feature(p_business,'core') then return null;end if;
 -- Stale uncertain sends require manual reconciliation; do not retry automatically.
 update fieldhero_private.whatsapp_outbox set state='review',updated_at=now() where business_id=p_business and state='processing' and updated_at<now()-interval '10 minutes';
 insert into fieldhero_private.whatsapp_outbox(business_id,customer_id,source_id,kind,event_key)
 select inv.business_id,inv.customer_id,inv.id,'invoice_overdue',inv.due_date::text from public.invoices inv join public.customers cust on cust.business_id=inv.business_id and cust.id=inv.customer_id
 where inv.business_id=p_business and inv.due_date<today and inv.due_date>=today-7 and inv.status not in ('draft','cancelled','void') and inv.total>coalesce(inv.amount_paid,0) and cust.whatsapp_opt_in and nullif(trim(cust.phone),'') is not null
 on conflict(business_id,kind,source_id,event_key) do nothing;
 for q in select * from fieldhero_private.whatsapp_outbox where business_id=p_business and state='queued' order by created_at for update skip locked limit 20 loop
 select * into c from public.customers where business_id=p_business and id=q.customer_id;
 args:=null;
 if c.whatsapp_opt_in and nullif(trim(c.phone),'') is not null and q.created_at>now()-interval '24 hours' then
 select name into b from public.businesses where id=p_business;
 if q.kind in ('appointment','job_completed') then
 select * into j from public.jobs where business_id=p_business and id=q.source_id and customer_id=q.customer_id;
 if q.kind='appointment' and j.status='scheduled' and j.scheduled_date>=today and q.event_key=j.scheduled_date::text||'T'||j.scheduled_time then args:=jsonb_build_array(b,j.title,j.scheduled_date::text,j.scheduled_time);end if;
 if q.kind='job_completed' and j.status='completed' then args:=jsonb_build_array(b,j.title);end if;
 else
 select * into i from public.invoices where business_id=p_business and id=q.source_id and customer_id=q.customer_id;
 if i.status not in ('draft','cancelled','void') and i.total>coalesce(i.amount_paid,0) and (q.kind='invoice_issued' or (i.due_date<today and q.event_key=i.due_date::text)) then args:=jsonb_build_array(b,coalesce(i.invoice_number,i.id::text));end if;
 end if;
 end if;
 if args is null then update fieldhero_private.whatsapp_outbox set state='cancelled',updated_at=now() where id=q.id;continue;end if;
 update fieldhero_private.whatsapp_outbox set state='processing',updated_at=now() where id=q.id;
 return jsonb_build_object('id',q.id,'kind',q.kind,'phone',c.phone,'parameters',args);
 end loop;return null;
end$function$
