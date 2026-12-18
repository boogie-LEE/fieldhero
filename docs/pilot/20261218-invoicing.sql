-- Isolated pilot only. Never run against production.
alter table public.invoices add column quote_id uuid;
create unique index pilot_quote_draft on public.invoices(business_id,quote_id) where quote_id is not null;
create unique index pilot_job_draft on public.invoices(business_id,job_id) where job_id is not null;
create unique index pilot_linked_job on public.quotes(business_id,job_id) where job_id is not null;
create unique index pilot_invoice_number on public.invoices(business_id,lower(trim(invoice_number)));
create unique index pilot_quote_number on public.quotes(business_id,lower(trim(quote_number)));
alter table public.invoices add constraint pilot_amounts check (total is not null and subtotal>=0 and tax>=0 and total=round(subtotal+tax,2) and total<1000000000000 and amount_paid between 0 and total and (status<>'draft' or amount_paid=0) and (status<>'paid' or amount_paid=total));
create function public.quote_to_job(p_business uuid,p_quote uuid) returns uuid language plpgsql security invoker set search_path='' as $$
declare q public.quotes; result uuid;
begin
select * into strict q from public.quotes where business_id=p_business and id=p_quote and status='accepted' for update;
if q.job_id is not null then return q.job_id;end if;
if exists(select from public.invoices where business_id=p_business and quote_id=q.id) then raise exception 'Quote already invoiced. Open the invoice instead.';end if;
if not exists(select from public.customers where business_id=p_business and id=q.customer_id) then raise exception 'Customer unavailable';end if;
insert into public.jobs(business_id,user_id,customer_id,title,status,approval_status,auto_invoice) values(p_business,auth.uid(),q.customer_id,'Quote '||q.quote_number,'scheduled','pending',false) returning id into result;
update public.quotes set job_id=result where id=q.id;return result;end$$;
create function public.convert_accepted_quote(p_business uuid,p_quote uuid) returns uuid language plpgsql security invoker set search_path='' as $$
declare q public.quotes;result uuid;
begin
select * into strict q from public.quotes where business_id=p_business and id=p_quote and status='accepted' for update;
if q.job_id is not null and not exists(select from public.jobs where id=q.job_id and customer_id=q.customer_id and business_id=p_business and status='completed' and approval_status='approved') then raise exception 'Complete and approve the linked job with its original customer first.';end if;
select id into result from public.invoices where business_id=p_business and quote_id=q.id;
if found then return result;end if;
if not exists(select from public.customers where business_id=p_business and id=q.customer_id) or q.total is null or q.total<=0 or q.subtotal is distinct from (select round(sum(x.qty*x.rate),2) from jsonb_to_recordset(q.line_items) x(qty numeric,rate numeric)) then raise exception 'Check customer and quote totals.';end if;
insert into public.invoices(business_id,user_id,customer_id,invoice_number,quote_id,job_id,line_items,subtotal,tax,total,status,amount_paid,due_date)
values(p_business,auth.uid(),q.customer_id,'INV-Q-'||q.id,q.id,q.job_id,q.line_items,q.subtotal,q.tax,q.total,'draft',0,(now() at time zone 'Africa/Johannesburg')::date+14) returning id into result;
return result;end$$;
create function public.generate_job_invoice(p_business uuid,p_job uuid) returns uuid language plpgsql security invoker set search_path='' as $$
declare j public.jobs; qid uuid; result uuid; net numeric; vat numeric;
begin
select * into strict j from public.jobs where business_id=p_business and id=p_job and status='completed' and approval_status='approved' for update;
select id into result from public.invoices where business_id=p_business and job_id=j.id;
if found then return result;end if;
select id into qid from public.quotes where business_id=p_business and job_id=j.id;
if found then return public.convert_accepted_quote(p_business,qid);end if;
if not exists(select from public.customers where business_id=p_business and id=j.customer_id) or coalesce(j.actual_hours,0)<=0 or coalesce(j.labor_rate,0)<=0 then raise exception 'Check customer, actual hours and hourly rate.';end if;
net=round(j.actual_hours*j.labor_rate,2);
select round(net*coalesce(tax_rate,0)/100,2) into strict vat from public.businesses where id=p_business;
insert into public.invoices(business_id,user_id,customer_id,invoice_number,job_id,line_items,subtotal,tax,total,status,amount_paid,due_date)
values(p_business,auth.uid(),j.customer_id,'INV-J-'||j.id,j.id,jsonb_build_array(jsonb_build_object('description',j.title,'qty',j.actual_hours,'rate',j.labor_rate)),net,vat,net+vat,'draft',0,(now() at time zone 'Africa/Johannesburg')::date+14) returning id into result;return result;end$$;
create function pilot.approval_draft() returns trigger language plpgsql security invoker set search_path='' as $$
begin
if new.auto_invoice and new.status='completed' and new.approval_status='approved' and ((new.actual_hours>0 and new.labor_rate>0) or exists(select from public.quotes where business_id=new.business_id and job_id=new.id and status='accepted')) then perform public.generate_job_invoice(new.business_id,new.id);end if;return new;end$$;
create trigger pilot_approval after insert or update of status,approval_status,auto_invoice,actual_hours,labor_rate on public.jobs for each row execute function pilot.approval_draft();
revoke all on function public.generate_job_invoice(uuid,uuid),public.quote_to_job(uuid,uuid),public.convert_accepted_quote(uuid,uuid) from public,anon;
grant execute on function public.generate_job_invoice(uuid,uuid),public.quote_to_job(uuid,uuid),public.convert_accepted_quote(uuid,uuid) to authenticated;
notify pgrst,'reload schema';