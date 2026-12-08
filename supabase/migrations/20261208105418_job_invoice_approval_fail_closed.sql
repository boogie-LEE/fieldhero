CREATE OR REPLACE FUNCTION public.generate_job_invoice(p_business uuid, p_job uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j public.jobs%rowtype; existing_id uuid; sub numeric; tax_amount numeric; rate numeric; result_id uuid;
begin
 if auth.uid() is null or not public.can_manage_business(p_business) or not public.billing_feature_allowed(p_business,'core') then raise exception 'Access denied';end if;
 select * into j from public.jobs where business_id=p_business and id=p_job for update;
 if not found or j.status is distinct from 'completed' or j.approval_status is distinct from 'approved' then raise exception 'Complete and approve the job before invoicing';end if;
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
end$function$
