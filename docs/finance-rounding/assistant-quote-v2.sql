-- Staged for isolated verification only; preserve legacy RPC for already-open clients.
begin;
CREATE OR REPLACE FUNCTION public.assistant_save_quote_v2(p_business uuid, p_request uuid, p_customer uuid, p_items jsonb, p_tax_rate numeric, p_notes text, p_valid_until date, p_currency text, p_confirm boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v jsonb;qty numeric;rate numeric;sub numeric:=0;tax numeric;items jsonb:='[]';q uuid;old public.assistant_quote_saves%rowtype;payload jsonb;cc text;num text;saved public.quotes%rowtype;
begin
 if auth.uid() is null or not coalesce(pilot.manages(p_business),false) or not coalesce(public.billing_feature_allowed(p_business,'enterprise'),false) or p_confirm is distinct from true then raise exception 'Manager confirmation required';end if;
 if p_request is null or p_customer is null or p_tax_rate is null or p_tax_rate not between 0 and 100 or p_tax_rate<>round(p_tax_rate,2) or length(coalesce(p_notes,''))>10000 or jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 50 then raise exception 'Invalid quote';end if;
 select currency_code into cc from public.businesses where id=p_business for update;
 if cc is distinct from p_currency then raise exception 'Workspace currency changed; reload';end if;
 if not exists(select 1 from public.customers where id=p_customer and business_id=p_business) then raise exception 'Customer unavailable';end if;
 for v in select value from jsonb_array_elements(p_items) loop
 if jsonb_typeof(v) is distinct from 'object' or length(trim(coalesce(v->>'description',''))) not between 1 and 300 or coalesce(v->>'qty','') !~ '^[0-9]{1,6}(\.[0-9]{1,3})?$' or coalesce(v->>'rate','') !~ '^[0-9]{1,8}(\.[0-9]{1,2})?$' then raise exception 'Invalid line item';end if;
 qty:=(v->>'qty')::numeric;rate:=(v->>'rate')::numeric;if qty<=0 then raise exception 'Quantity must be positive';end if;
 sub:=sub+qty*rate;items:=items||jsonb_build_array(jsonb_build_object('description',trim(v->>'description'),'qty',qty,'rate',rate));
 end loop;
 sub:=round(sub,2);tax:=round(sub*p_tax_rate/100,2);if sub+tax>100000000 then raise exception 'Quote amount exceeds limit';end if;
 payload:=jsonb_build_object('customer',p_customer,'items',items,'tax_rate',p_tax_rate,'notes',coalesce(p_notes,''),'valid_until',p_valid_until,'currency',cc);
 select * into old from public.assistant_quote_saves where business_id=p_business and request_id=p_request;
 if found then if old.actor<>auth.uid() or old.payload<>payload then raise exception 'Request ID already used';end if; q:=old.quote_id;select * into saved from public.quotes where id=q and business_id=p_business; if not found then raise exception 'Previously saved quote was deleted';end if; return jsonb_build_object('id',q,'subtotal',saved.subtotal,'tax',saved.tax,'total',saved.total,'status',saved.status);
 else q:=gen_random_uuid();num:='Q-AI-'||replace(q::text,'-','');insert into public.quotes(id,user_id,business_id,customer_id,quote_number,line_items,subtotal,tax,total,status,notes,valid_until) values(q,auth.uid(),p_business,p_customer,num,items,sub,tax,sub+tax,'draft',coalesce(p_notes,''),p_valid_until);
 insert into public.assistant_quote_saves values(p_business,p_request,auth.uid(),q,payload);perform pilot.audit(p_business,'assistant.quote.saved',q::text);end if;
 return jsonb_build_object('id',q,'subtotal',sub,'tax',tax,'total',sub+tax,'status','draft');
end$function$
;
revoke all on function public.assistant_save_quote_v2(uuid,uuid,uuid,jsonb,numeric,text,date,text,boolean) from public,anon,authenticated;
grant execute on function public.assistant_save_quote_v2(uuid,uuid,uuid,jsonb,numeric,text,date,text,boolean) to authenticated;
CREATE OR REPLACE FUNCTION public.convert_accepted_quote(p_business uuid, p_quote uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare q public.quotes;result uuid;
begin
if auth.uid() is null or not coalesce(pilot.manages(p_business),false) then raise exception 'Access denied';end if;
select * into strict q from public.quotes where business_id=p_business and id=p_quote and status='accepted' for update;
if q.job_id is not null and not exists(select from public.jobs where id=q.job_id and customer_id=q.customer_id and business_id=p_business and status='completed' and approval_status='approved') then raise exception 'Complete and approve the linked job with its original customer first.';end if;
select id into result from public.invoices where business_id=p_business and quote_id=q.id;
if found then return result;end if;
if not exists(select from public.customers where business_id=p_business and id=q.customer_id) or q.total is null or q.total<=0 or q.tax is null or q.tax<0 or q.subtotal is null or q.subtotal<0 or q.total is distinct from round(q.subtotal+q.tax,2) or jsonb_typeof(q.line_items) is distinct from 'array' or jsonb_array_length(q.line_items)=0 or exists(select from jsonb_to_recordset(q.line_items) x(qty numeric,rate numeric) where qty is null or qty<=0 or rate is null or rate<0 or qty::text in ('NaN','Infinity','-Infinity') or rate::text in ('NaN','Infinity','-Infinity')) or (q.subtotal is distinct from (select round(sum(x.qty*x.rate),2) from jsonb_to_recordset(q.line_items) x(qty numeric,rate numeric)) and q.subtotal is distinct from (select sum(round(x.qty*x.rate,2)) from jsonb_to_recordset(q.line_items) x(qty numeric,rate numeric))) then raise exception 'Check customer and quote totals.';end if;
insert into public.invoices(business_id,user_id,customer_id,invoice_number,quote_id,job_id,line_items,subtotal,tax,total,status,amount_paid,due_date)
values(p_business,auth.uid(),q.customer_id,'INV-Q-'||q.id,q.id,q.job_id,q.line_items,q.subtotal,q.tax,q.total,'draft',0,(now() at time zone 'Africa/Johannesburg')::date+14) returning id into result;
return result;end$function$
;
commit;
