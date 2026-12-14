-- Read-only authorization regression; no customer contents or user IDs returned.
begin read only;
select set_config('request.jwt.claim.sub','',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000000","role":"authenticated","aal":"aal2","session_id":"00000000-0000-0000-0000-000000000000"}',true);
set local role authenticated;
do $check$
declare t text; visible_rows bigint;
begin
 foreach t in array array['businesses','business_members','customers','employees','jobs','quotes','invoices','expenses','employee_timesheets','inventory_items','inventory_movements','invoice_payment_history','quote_acceptances','company_announcements','announcement_reads'] loop
  if not has_table_privilege(current_user,'public.'||t,'SELECT') then raise exception 'Expected SELECT grant missing for %; inspect separately',t;end if;
  execute format('select count(*) from (select 1 from public.%I limit 1)x',t) into visible_rows;
  if visible_rows<>0 then raise exception 'Non-member can read %',t;end if;
 end loop;
 if public.is_platform_admin_member() or public.is_platform_admin() then raise exception 'Non-member platform access';end if;
end $check$;
select 'PASS: authenticated non-member cannot read any of 15 business tables, including all 13 restrictive billing-policy tables' as result;
rollback;
