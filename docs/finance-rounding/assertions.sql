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
