\set ON_ERROR_STOP on
set role authenticated;
set request.jwt.claim.sub='10000000-0000-0000-0000-000000000001';
do $$declare b uuid:='20000000-0000-0000-0000-000000000001'; i uuid:='30000000-0000-0000-0000-000000000001';o uuid:='40000000-0000-0000-0000-000000000001';begin
 if public.adjust_inventory(b,i,o,-10,'fixture withdrawal')<>38 then raise exception 'Balance wrong';end if;
 if public.adjust_inventory(b,i,o,-10,'fixture withdrawal')<>38 then raise exception 'Retry double counted';end if;
 if (select count(*) from public.inventory_movements)<>1 then raise exception 'Movement count wrong';end if;
 perform public.archive_inventory_item(b,'30000000-0000-0000-0000-000000000002',true);
 if not exists(select 1 from public.inventory_items where id='30000000-0000-0000-0000-000000000002' and archived_at is not null) then raise exception 'Archive failed';end if;
 begin perform public.adjust_inventory(b,i,'40000000-0000-0000-0000-000000000002',-39,'fixture');raise exception 'Negative accepted';exception when raise_exception then if sqlerrm<>'Check quantity and reason. Stock cannot go below zero.' then raise;end if;end;
 begin perform public.adjust_inventory(b,i,'40000000-0000-0000-0000-000000000002',-0.5,'fixture');raise exception 'Fractional crate accepted';exception when raise_exception then if sqlerrm<>'Use a whole number for this unit.' then raise;end if;end;
end$$;
set request.jwt.claim.sub='10000000-0000-0000-0000-000000000002';
do $$declare b uuid:='20000000-0000-0000-0000-000000000001'; i uuid:='30000000-0000-0000-0000-000000000001';begin
 if (select count(*) from public.inventory_items)<>0 or (select count(*) from public.inventory_movements)<>0 then raise exception 'Employee inventory leaked';end if;
 update public.inventory_items set quantity=9 where id=i;if found then raise exception 'Employee direct update allowed';end if;
 begin perform public.adjust_inventory(b,i,'40000000-0000-0000-0000-000000000003',-1,'fixture');raise exception 'Employee RPC allowed';exception when raise_exception then if sqlerrm<>'Management access required' then raise;end if;end;
 begin perform public.archive_inventory_item(b,'30000000-0000-0000-0000-000000000002',false);raise exception 'Employee archive allowed';exception when raise_exception then if sqlerrm<>'Management access required' then raise;end if;end;
end$$;
set request.jwt.claim.sub='10000000-0000-0000-0000-000000000003';
do $$begin
 if (select count(*) from public.inventory_items)<>0 then raise exception 'Cross-tenant read';end if;
 begin perform public.adjust_inventory('20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000003',-1,'fixture');raise exception 'Outsider allowed';exception when raise_exception then if sqlerrm<>'Inactive pilot' then raise;end if;end;
end$$;
set request.jwt.claim.sub='10000000-0000-0000-0000-000000000004';
do $$begin
 if (select count(*) from public.inventory_items)<>0 then raise exception 'Expired seat read';end if;
 begin perform public.adjust_inventory('20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000003',-1,'fixture');raise exception 'Expired allowed';exception when raise_exception then if sqlerrm<>'Inactive pilot' then raise;end if;end;
end$$;
reset role;
do $$begin
 if has_function_privilege('anon','public.adjust_inventory(uuid,uuid,uuid,numeric,text,uuid)','EXECUTE') or has_function_privilege('anon','public.archive_inventory_item(uuid,uuid,boolean)','EXECUTE') then raise exception 'Anonymous execute';end if;
 if (select quantity from public.inventory_items where id='30000000-0000-0000-0000-000000000001')<>38 or (select count(*) from public.inventory_movements)<>1 then raise exception 'Unexpected mutation';end if;
end$$;
select 'PASS: 48-10=38 exactly once; manager archive; negative/fractional denial; employee, expired, outsider and anonymous denied; direct RLS enforced';
