set role authenticated;set request.jwt.claim.sub='10000000-0000-0000-0000-000000000001';
do $$declare b uuid:='20000000-0000-0000-0000-000000000001';c uuid:='30000000-0000-0000-0000-000000000001';r uuid:='40000000-0000-0000-0000-000000000001';line jsonb:='[{"description":"Part A","qty":"0.5","rate":"0.01"},{"description":"Part B","qty":"0.5","rate":"0.01"}]';a jsonb;again jsonb;begin
 a:=public.assistant_save_quote_v2(b,r,c,line,15,'fixture',null,'ZAR',true);
 if (a->>'subtotal')::numeric<>0.01 or (a->>'tax')::numeric<>0 or (a->>'total')::numeric<>0.01 then raise exception 'Aggregate rounding failed';end if;
 again:=public.assistant_save_quote_v2(b,r,c,line,15,'fixture',null,'ZAR',true);
 if a<>again then raise exception 'Retry returned different quote';end if;
 begin perform public.assistant_save_quote_v2(b,r,c,line,15,'changed',null,'ZAR',true);raise exception 'Conflicting request accepted';exception when raise_exception then if sqlerrm<>'Request ID already used' then raise;end if;end;
 begin perform public.assistant_save_quote_v2(b,gen_random_uuid(),c,line,15,'fixture',null,'ZAR',false);raise exception 'Unconfirmed save accepted';exception when raise_exception then if sqlerrm<>'Manager confirmation required' then raise;end if;end;
end$$;
set request.jwt.claim.sub='10000000-0000-0000-0000-000000000002';
do $$begin
 begin perform public.assistant_save_quote_v2('20000000-0000-0000-0000-000000000001',gen_random_uuid(),'30000000-0000-0000-0000-000000000001','[{"description":"Item","qty":"1","rate":"1"}]',0,'',null,'ZAR',true);raise exception 'Employee save accepted';exception when raise_exception then if sqlerrm<>'Manager confirmation required' then raise;end if;end;
end$$;
set request.jwt.claim.sub='10000000-0000-0000-0000-000000000003';
do $$begin
 begin perform public.assistant_save_quote_v2('20000000-0000-0000-0000-000000000001',gen_random_uuid(),'30000000-0000-0000-0000-000000000001','[{"description":"Item","qty":"1","rate":"1"}]',0,'',null,'ZAR',true);raise exception 'Cross-tenant save accepted';exception when raise_exception then if sqlerrm<>'Manager confirmation required' then raise;end if;end;
end$$;
reset role;
do $$begin if has_function_privilege('anon','public.assistant_save_quote_v2(uuid,uuid,uuid,jsonb,numeric,text,date,text,boolean)','EXECUTE') then raise exception 'Anonymous save allowed';end if;if (select count(*) from public.quotes)<>1 then raise exception 'Duplicate quote';end if;end$$;
select 'PASS: aggregate half-cent rounding, idempotent retry, confirmation and role gate';
-- Fixture-only test of legacy and canonical accepted quote conversion.
update public.quotes set status='accepted';
insert into public.quotes(id,user_id,business_id,customer_id,quote_number,line_items,subtotal,tax,total,status) select '50000000-0000-0000-0000-000000000001',user_id,business_id,customer_id,'LEGACY',line_items,0.02,0,0.02,'accepted' from public.quotes limit 1;
insert into public.quotes(id,user_id,business_id,customer_id,quote_number,line_items,subtotal,tax,total,status) select '50000000-0000-0000-0000-000000000002',user_id,business_id,customer_id,'INVALID',line_items,0.03,0,0.03,'accepted' from public.quotes limit 1;
set role authenticated;set request.jwt.claim.sub='10000000-0000-0000-0000-000000000001';
do $$declare b uuid:='20000000-0000-0000-0000-000000000001';q uuid;i uuid;begin
 select id into q from public.quotes where quote_number like 'Q-AI-%';
 i:=public.convert_accepted_quote(b,q);if (select total from public.invoices where id=i)<>0.01 then raise exception 'Canonical conversion mismatch';end if;
 if public.convert_accepted_quote(b,q)<>i then raise exception 'Duplicate invoice';end if;
 i:=public.convert_accepted_quote(b,'50000000-0000-0000-0000-000000000001');if (select total from public.invoices where id=i)<>0.02 then raise exception 'Legacy conversion mismatch';end if;
 begin perform public.convert_accepted_quote(b,'50000000-0000-0000-0000-000000000002');raise exception 'Invalid total converted';exception when raise_exception then if sqlerrm<>'Check customer and quote totals.' then raise;end if;end;
end$$;
reset role;select 'PASS: canonical and legacy accepted quote convert once; invalid amount denied';

set role authenticated;set request.jwt.claim.sub='10000000-0000-0000-0000-000000000002';
do $$begin begin perform public.convert_accepted_quote('20000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001');raise exception 'Employee conversion allowed';exception when raise_exception then if sqlerrm<>'Access denied' then raise;end if;end;end$$;
reset role;
select 'PASS: employee cannot convert accepted quotations';
