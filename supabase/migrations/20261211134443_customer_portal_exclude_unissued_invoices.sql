CREATE OR REPLACE FUNCTION public.customer_portal_view(p_hash text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare l public.customer_portal_links%rowtype;
begin
 if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then return null; end if;
 select * into l from public.customer_portal_links where token_hash=p_hash and revoked_at is null and expires_at>now();
 if not found or not fieldhero_private.has_feature(l.business_id,'pro') then return null; end if;
 return jsonb_build_object(
 'business',(select jsonb_build_object('name',b.name,'currency',b.currency_code,'email',b.email,'phone',b.phone,'logo',case when length(b.logo_url)<=180000 and b.logo_url ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$' then b.logo_url else null end) from public.businesses b where b.id=l.business_id),
 'customer',(select c.name from public.customers c where c.business_id=l.business_id and c.id=l.customer_id),
 'quotes',coalesce((select jsonb_agg(to_jsonb(x)) from (select quote_number,status,total,valid_until,line_items,subtotal,tax from public.quotes where business_id=l.business_id and customer_id=l.customer_id and status in ('sent','accepted','declined') order by created_at desc limit 100)x),'[]'::jsonb),
 'invoices',coalesce((select jsonb_agg(to_jsonb(x)) from (select invoice_number,status,total,amount_paid,due_date,line_items,subtotal,tax from public.invoices where business_id=l.business_id and customer_id=l.customer_id and status in ('unpaid','partial','overdue','paid','void','cancelled') order by created_at desc limit 100)x),'[]'::jsonb),
 'jobs',coalesce((select jsonb_agg(to_jsonb(x)) from (select title,status,scheduled_date,scheduled_time from public.jobs where business_id=l.business_id and customer_id=l.customer_id order by created_at desc limit 100)x),'[]'::jsonb));
end;
$function$;
revoke execute on function public.customer_portal_view(text) from public,anon,authenticated;
DO $check$ BEGIN
 IF has_function_privilege('anon','public.customer_portal_view(text)','EXECUTE') OR has_function_privilege('authenticated','public.customer_portal_view(text)','EXECUTE') OR NOT has_function_privilege('anon','public.customer_portal_view_token(text)','EXECUTE') THEN RAISE EXCEPTION 'Portal grants changed unexpectedly'; END IF;
 IF public.customer_portal_view_token('invalid') IS NOT NULL THEN RAISE EXCEPTION 'Invalid token accepted'; END IF;
END $check$;
