create or replace function public.convert_accepted_quote(p_business uuid,p_quote uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
declare q public.quotes%rowtype; invoice_id uuid; ref text;
begin
 if auth.uid() is null or not public.can_manage_business(p_business) or not public.billing_feature_allowed(p_business,'core') then raise exception 'Access denied';end if;
 select * into q from public.quotes where business_id=p_business and id=p_quote for update;
 if not found or q.status is distinct from 'accepted' then raise exception 'An accepted quotation is required';end if;
 ref:='INV-Q-'||q.id::text;
 select id into invoice_id from public.invoices where business_id=p_business and invoice_number=ref;
 if found then return invoice_id;end if;
 if q.total is null or q.total<=0 or q.subtotal is null or q.tax is null or q.subtotal<0 or q.tax<0 or round(q.subtotal+q.tax,2)<>round(q.total,2) or jsonb_typeof(q.line_items) is distinct from 'array' or jsonb_array_length(q.line_items)=0 then raise exception 'Review quotation amounts before conversion';end if;
 insert into public.invoices(business_id,user_id,customer_id,job_id,invoice_number,line_items,subtotal,tax,total,amount_paid,status,due_date)
 values(p_business,auth.uid(),q.customer_id,q.job_id,ref,q.line_items,q.subtotal,q.tax,q.total,0,'draft',current_date+14)
 on conflict (business_id,invoice_number) where invoice_number like 'INV-Q-%' do nothing returning id into invoice_id;
 if invoice_id is null then select id into invoice_id from public.invoices where business_id=p_business and invoice_number=ref;end if;
 if invoice_id is null then raise exception 'Invoice conversion unavailable';end if;
 return invoice_id;
end $$;
revoke all on function public.convert_accepted_quote(uuid,uuid) from public,anon;
grant execute on function public.convert_accepted_quote(uuid,uuid) to authenticated;
create or replace function fieldhero_private.lock_accepted_quote()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.status='accepted' and (new.status,new.customer_id,new.business_id,new.quote_number,new.line_items,new.subtotal,new.tax,new.total,new.notes,new.valid_until,new.user_id) is distinct from (old.status,old.customer_id,old.business_id,old.quote_number,old.line_items,old.subtotal,old.tax,old.total,old.notes,old.valid_until,old.user_id) then raise exception 'Accepted quotation is locked. Create a new revision instead.';end if;
 return new;
end $$;
revoke all on function fieldhero_private.lock_accepted_quote() from public,anon,authenticated;
drop trigger if exists zz_lock_accepted_quote on public.quotes;
create trigger zz_lock_accepted_quote before update on public.quotes for each row execute function fieldhero_private.lock_accepted_quote();
create or replace function public.workspace_monthly_analytics(p_business uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare first_month date:=(date_trunc('month',now() at time zone 'Africa/Johannesburg')-interval '5 months')::date; result jsonb;
begin
 if auth.uid() is null or not public.can_manage_business(p_business) or not public.billing_feature_allowed(p_business,'pro') then raise exception 'Access denied';end if;
 with months as (select (first_month+g*interval '1 month')::date m from generate_series(0,5) g),
 bounds as (select m,m::timestamp at time zone 'Africa/Johannesburg' lo,(m+interval '1 month') at time zone 'Africa/Johannesburg' hi from months),
 rows as (select m,
 (select coalesce(sum(i.total),0) from public.invoices i where i.business_id=p_business and i.created_at>=lo and i.created_at<hi and coalesce(lower(i.status),'') not in ('draft','cancelled','void')) invoices,
 (select coalesce(sum(i.amount_paid),0) from public.invoices i where i.business_id=p_business and i.created_at>=lo and i.created_at<hi and coalesce(lower(i.status),'') not in ('draft','cancelled','void')) paid,
 (select count(*) from public.jobs j where j.business_id=p_business and j.created_at>=lo and j.created_at<hi) jobs,
 (select count(*) from public.customers c where c.business_id=p_business and c.created_at>=lo and c.created_at<hi) customers,
 (select coalesce(sum(e.amount),0) from public.expenses e where e.business_id=p_business and e.incurred_on>=m and e.incurred_on<(m+interval '1 month')::date) expenses from bounds)
 select jsonb_agg(to_jsonb(rows) order by m) into result from rows;
 return result;
end $$;
revoke all on function public.workspace_monthly_analytics(uuid) from public,anon;
grant execute on function public.workspace_monthly_analytics(uuid) to authenticated;
