-- Runs the exact deployed industry operations source against fictional local workspaces.
begin;
set local role authenticated;
do $$
declare
 club uuid:='22000000-0000-0000-0000-000000000001'; farm uuid:='22000000-0000-0000-0000-000000000002';
 glass uuid:='44000000-0000-0000-0000-000000000001'; cans uuid:='44000000-0000-0000-0000-000000000002'; feed uuid:='44000000-0000-0000-0000-000000000003';
 b jsonb; buy jsonb; sale jsonb; result jsonb; product jsonb; stock jsonb; attempt jsonb;
begin
 perform set_config('request.jwt.claim.sub','11000000-0000-0000-0000-000000000001',true);
 b:=jsonb_build_object('business',club);
 perform public.pilot_desk(b||jsonb_build_object('kind','product','id',glass,'label','Black Label glass 330ml','sku','BLACK-LABEL-GLASS','size',24,'pack','crate','branch','Main','unit','bottle','price',1500,'packPrice',30000,'low',24));
 perform public.pilot_desk(b||jsonb_build_object('kind','product','id',cans,'label','Black Label cans 330ml','sku','BLACK-LABEL-CAN','size',24,'pack','case','branch','Main','unit','can','price',1500,'packPrice',30000,'low',24));
 buy:=b||jsonb_build_object('kind','buy','id',gen_random_uuid(),'lines',jsonb_build_array(jsonb_build_object('item',glass,'rev',0,'packs',48,'singles',0,'cost',960000)));
 perform public.pilot_desk(buy);perform public.pilot_desk(buy);
 perform public.pilot_desk(b||jsonb_build_object('kind','buy','id',gen_random_uuid(),'lines',jsonb_build_array(jsonb_build_object('item',cans,'rev',0,'packs',2,'singles',0,'cost',40000))));
 sale:=b||jsonb_build_object('kind','sale','id',gen_random_uuid(),'discount',0,'cash',300000,'card',0,'eft',0,'lines',jsonb_build_array(jsonb_build_object('item',glass,'rev',1,'packs',10,'singles',0)));
 result:=public.pilot_desk(sale);
 if (result->>'total')::bigint<>300000 or (result->>'cost')::bigint<>200000 then raise exception 'Club sale/cost failed';end if;
 if public.pilot_desk(sale) is distinct from result then raise exception 'Duplicate sale changed result';end if;
 stock:=public.pilot_desk(b||'{"kind":"read"}');
 select x into product from jsonb_array_elements(stock->'products') x where x->>'id'=glass::text;
 if product is null or (product->>'sealed')::int<>38 or (product->>'loose')::int<>0 or (product->>'value')::bigint<>760000 then raise exception 'Expected 38 crates and R7600 inventory cost';end if;
 select x into product from jsonb_array_elements(stock->'products') x where x->>'id'=cans::text;
 if product is null or (product->>'sealed')::int<>2 then raise exception 'Glass and can SKU balances mixed';end if;
 begin perform public.pilot_desk(b||jsonb_build_object('kind','withdraw','id',gen_random_uuid(),'emp','33000000-0000-0000-0000-000000000001','note','Fixture overdraw','lines',jsonb_build_array(jsonb_build_object('item',glass,'rev',2,'packs',39,'singles',0))));raise exception 'TEST negative stock allowed';
 exception when others then if sqlerrm not like '%Insufficient%' then raise;end if;end;
 perform set_config('request.jwt.claim.sub','11000000-0000-0000-0000-000000000002',true);
 begin perform public.pilot_desk(b||'{"kind":"read"}');raise exception 'TEST cross-tenant read allowed';
 exception when others then if sqlerrm not like '%Workspace unavailable%' then raise;end if;end;
 b:=jsonb_build_object('business',farm);
 perform public.pilot_desk(b||jsonb_build_object('kind','product','id',feed,'label','Fictional broiler feed','sku','BROILER-FEED-50KG','size',50,'pack','bag','branch','Farm','unit','kg','price',0,'packPrice',0,'low',100));
 buy:=b||jsonb_build_object('kind','buy','id',gen_random_uuid(),'lines',jsonb_build_array(jsonb_build_object('item',feed,'rev',0,'packs',20,'singles',5,'cost',201000)));
 perform public.pilot_desk(buy);
 attempt:=b||jsonb_build_object('kind','withdraw','id',gen_random_uuid(),'emp','33000000-0000-0000-0000-000000000002','note','Fictional feeding register','lines',jsonb_build_array(jsonb_build_object('item',feed,'rev',1,'packs',2,'singles',10)));
 result:=public.pilot_desk(attempt);
 if (result->>'cost')::bigint<>22000 or (result->'lines'->0->>'balance')::bigint<>895 then raise exception 'Poultry movement must leave 895kg and record R220 cost';end if;
 if public.pilot_desk(attempt) is distinct from result then raise exception 'Duplicate feed issue changed result';end if;
 stock:=public.pilot_desk(b||'{"kind":"read"}');
 select x into product from jsonb_array_elements(stock->'products') x where x->>'id'=feed::text;
 if product is null or (product->>'sealed')::int<>17 or (product->>'loose')::int<>45 or (product->>'value')::bigint<>179000 then raise exception 'Poultry physical stock or cost failed';end if;
 result:=public.pilot_desk(b||jsonb_build_object('kind','waste','id',gen_random_uuid(),'note','Fictional spoiled feed','lines',jsonb_build_array(jsonb_build_object('item',feed,'rev',2,'packs',0,'singles',5))));
 if (result->>'cost')::bigint<>1000 or (result->'lines'->0->>'balance')::bigint<>890 then raise exception 'Waste ledger failed';end if;
 result:=public.pilot_desk(b||jsonb_build_object('kind','count','id',gen_random_uuid(),'note','Fictional physical count','lines',jsonb_build_array(jsonb_build_object('item',feed,'rev',3,'packs',0,'singles',0,'cost',0))));
 if (result->>'cost')::bigint<>178000 or (result->'lines'->0->>'balance')::bigint<>0 then raise exception 'Zero stocktake failed';end if;
end$$;
reset role;
select 'PASS: 48 crates minus 10, distinct glass/can SKU, cost and replay, 1005kg minus 110kg, 895kg remaining, spoilage, zero stocktake and tenant isolation' as evidence;
rollback;
