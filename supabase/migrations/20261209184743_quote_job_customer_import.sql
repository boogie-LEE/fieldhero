create unique index if not exists invoices_active_job_unique on public.invoices(business_id,job_id) where job_id is not null and coalesce(status,'') not in ('void','cancelled');
create unique index if not exists quotes_accepted_job_unique on public.quotes(business_id,job_id) where job_id is not null and status='accepted';
create or replace function public.quote_to_job(p_business uuid,p_quote uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
declare q public.quotes%rowtype; c public.customers%rowtype; result uuid; details text;
begin
 if auth.uid() is null or not public.can_manage_business(p_business) or not public.billing_feature_allowed(p_business,'core') then raise exception 'Access denied';end if;
 select * into q from public.quotes where business_id=p_business and id=p_quote for update;
 if not found or q.status is distinct from 'accepted' then raise exception 'An accepted quotation is required';end if;
 if q.job_id is not null then return q.job_id;end if;
 if exists(select 1 from public.invoices where business_id=p_business and invoice_number='INV-Q-'||q.id::text) then raise exception 'Quotation already invoiced';end if;
 select * into c from public.customers where business_id=p_business and id=q.customer_id;
 if not found then raise exception 'Customer unavailable';end if;
 if jsonb_typeof(q.line_items) is distinct from 'array' or jsonb_array_length(q.line_items)=0 then raise exception 'Quotation has no work items';end if;
 select string_agg(left(coalesce(x->>'description','Work item'),500)||' × '||left(coalesce(x->>'qty',''),30),chr(10)) into details from jsonb_array_elements(q.line_items) x;
 insert into public.jobs(business_id,user_id,customer_id,title,description,address,status,approval_status,auto_invoice)
 values(p_business,auth.uid(),c.id,'Quote '||left(coalesce(q.quote_number,q.id::text),100),left('Accepted quotation work:'||chr(10)||coalesce(details,'')||chr(10)||coalesce(q.notes,''),8000),c.address,'scheduled','pending',false) returning id into result;
 update public.quotes set job_id=result where business_id=p_business and id=q.id;
 return result;
end $$;
revoke all on function public.quote_to_job(uuid,uuid) from public,anon;
grant execute on function public.quote_to_job(uuid,uuid) to authenticated;
CREATE OR REPLACE FUNCTION public.convert_accepted_quote(p_business uuid, p_quote uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare q public.quotes%rowtype; invoice_id uuid; ref text;
begin
 if auth.uid() is null or not public.can_manage_business(p_business) or not public.billing_feature_allowed(p_business,'core') then raise exception 'Access denied';end if;
 select * into q from public.quotes where business_id=p_business and id=p_quote for update;
 if not found or q.status is distinct from 'accepted' then raise exception 'An accepted quotation is required';end if;
 ref:='INV-Q-'||q.id::text;
 select id into invoice_id from public.invoices where business_id=p_business and invoice_number=ref;
 if found then return invoice_id;end if;
 if q.job_id is not null then raise exception 'This quotation is linked to a job. Complete and approve the job before invoicing from Jobs';end if;
 if q.total is null or q.total<=0 or q.subtotal is null or q.tax is null or q.subtotal<0 or q.tax<0 or round(q.subtotal+q.tax,2)<>round(q.total,2) or jsonb_typeof(q.line_items) is distinct from 'array' or jsonb_array_length(q.line_items)=0 then raise exception 'Review quotation amounts before conversion';end if;
 insert into public.invoices(business_id,user_id,customer_id,job_id,invoice_number,line_items,subtotal,tax,total,amount_paid,status,due_date)
 values(p_business,auth.uid(),q.customer_id,q.job_id,ref,q.line_items,q.subtotal,q.tax,q.total,0,'draft',current_date+14)
 on conflict (business_id,invoice_number) where invoice_number like 'INV-Q-%' do nothing returning id into invoice_id;
 if invoice_id is null then select id into invoice_id from public.invoices where business_id=p_business and invoice_number=ref;end if;
 if invoice_id is null then raise exception 'Invoice conversion unavailable';end if;
 return invoice_id;
end $function$;
CREATE OR REPLACE FUNCTION public.generate_job_invoice(p_business uuid, p_job uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j public.jobs%rowtype; existing_id uuid; q public.quotes%rowtype; sub numeric; tax_amount numeric; rate numeric; result_id uuid;
begin
 if auth.uid() is null or not public.can_manage_business(p_business) or not public.billing_feature_allowed(p_business,'core') then raise exception 'Access denied';end if;
 select * into j from public.jobs where business_id=p_business and id=p_job for update;
 if not found or j.status is distinct from 'completed' or j.approval_status is distinct from 'approved' then raise exception 'Complete and approve the job before invoicing';end if;
 select id into existing_id from public.invoices where business_id=p_business and job_id=p_job and coalesce(status,'') not in ('cancelled','void') order by created_at,id limit 1;
 if existing_id is not null then return existing_id;end if;
 if j.customer_id is null or not exists(select 1 from public.customers where business_id=p_business and id=j.customer_id) then raise exception 'Customer unavailable';end if;
 select * into q from public.quotes where business_id=p_business and job_id=p_job and status='accepted';
 if found then
  if q.customer_id is distinct from j.customer_id or q.total is null or q.total<=0 or q.subtotal is null or q.tax is null or q.subtotal<0 or q.tax<0 or round(q.subtotal+q.tax,2)<>round(q.total,2) or jsonb_typeof(q.line_items) is distinct from 'array' or jsonb_array_length(q.line_items)=0 then raise exception 'Review accepted quotation before invoicing';end if;
  if exists(select 1 from public.invoices where business_id=p_business and invoice_number='INV-Q-'||q.id::text) then raise exception 'Quotation already invoiced; review existing invoice';end if;
  insert into public.invoices(business_id,user_id,customer_id,job_id,invoice_number,line_items,subtotal,tax,total,amount_paid,status,due_date)
  values(p_business,auth.uid(),j.customer_id,j.id,'INV-Q-'||q.id::text,q.line_items,q.subtotal,q.tax,q.total,0,'draft',((now() at time zone 'Africa/Johannesburg')::date+14)) returning id into result_id;
  perform fieldhero_private.audit(p_business,'job.invoice.draft',result_id::text);return result_id;
 end if;
 if coalesce(j.actual_hours,0)<=0 or coalesce(j.labor_rate,0)<=0 then raise exception 'Record positive actual billable hours and agreed hourly rate first';end if;
 select tax_rate into rate from public.businesses where id=p_business;
 if rate is null or rate<0 or rate>100 then raise exception 'Review business tax settings';end if;
 sub:=round(j.actual_hours*j.labor_rate,2);tax_amount:=round(sub*rate/100,2);
 if sub<=0 then raise exception 'Invoice amount must be positive';end if;
 insert into public.invoices(business_id,user_id,customer_id,job_id,invoice_number,line_items,subtotal,tax,total,amount_paid,status,due_date)
 values(p_business,auth.uid(),j.customer_id,j.id,'INV-J-'||replace(j.id::text,'-',''),jsonb_build_array(jsonb_build_object('description',j.title||' – labour','qty',j.actual_hours,'rate',j.labor_rate)),sub,tax_amount,sub+tax_amount,0,'draft',((now() at time zone 'Africa/Johannesburg')::date+14)) returning id into result_id;
 perform fieldhero_private.audit(p_business,'job.invoice.draft',result_id::text);
 return result_id;
end$function$;
create or replace function public.import_workspace_customers(p_business uuid,p_rows jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare item jsonb; n text; em text; ph text; ad text; normalized_phone text; pos int:=0; inserted int:=0; skipped jsonb:='[]'::jsonb;
begin
 if auth.uid() is null or not public.can_manage_business(p_business) or not public.billing_feature_allowed(p_business,'core') then raise exception 'Access denied';end if;
 if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 200 or octet_length(p_rows::text)>300000 then raise exception 'Import must contain 1 to 200 rows';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_business::text,2026120919));
 for item in select value from jsonb_array_elements(p_rows) loop
  pos:=pos+1;n:=trim(coalesce(item->>'name',''));em:=lower(trim(coalesce(item->>'email','')));ph:=trim(coalesce(item->>'phone',''));ad:=trim(coalesce(item->>'address',''));
  if jsonb_typeof(item)<>'object' or length(n) not between 1 and 150 or length(em)>254 or length(ph)>50 or length(ad)>500 or (em<>'' and em !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') then raise exception 'Invalid customer data in row %',pos;end if;
  normalized_phone:=regexp_replace(ph,'[^0-9]','','g');
  if normalized_phone like '27%' and length(normalized_phone)=11 then normalized_phone:='0'||substr(normalized_phone,3);end if;
  if ph<>'' and length(normalized_phone)<7 then raise exception 'Invalid phone in row %',pos;end if;
  if exists(select 1 from public.customers c where c.business_id=p_business and ((em<>'' and lower(trim(c.email))=em) or (normalized_phone<>'' and regexp_replace(regexp_replace(coalesce(c.phone,''),'[^0-9]','','g'),'^27([0-9]{9})$','0'||chr(92)||'1')=normalized_phone) or (em='' and normalized_phone='' and lower(trim(c.name))=lower(n)))) then skipped:=skipped||jsonb_build_array(pos);
  else insert into public.customers(business_id,user_id,name,email,phone,address,whatsapp_opt_in) values(p_business,auth.uid(),n,nullif(em,''),nullif(ph,''),nullif(ad,''),false);inserted:=inserted+1;end if;
 end loop;
 return jsonb_build_object('inserted',inserted,'skipped_rows',skipped);
end $$;
revoke all on function public.import_workspace_customers(uuid,jsonb) from public,anon;
grant execute on function public.import_workspace_customers(uuid,jsonb) to authenticated;
