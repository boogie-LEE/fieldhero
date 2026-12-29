-- Disposable fixtures only. Run as one transaction and leave the cohort clock untouched.
begin;
do $test$
declare
 s record; b uuid; u uuid; other uuid; emp uuid; job uuid; item uuid:=gen_random_uuid(); reply jsonb;
 base jsonb; stock jsonb; sale jsonb; staff jsonb; link jsonb; token text:=encode(sha256(convert_to(gen_random_uuid()::text,'UTF8')),'hex');
 cashier text:=encode(sha256(convert_to(gen_random_uuid()::text,'UTF8')),'hex');
 attempt jsonb; bad boolean; main jsonb; tgt jsonb; ticket jsonb; before_count int;
begin
 if has_table_privilege('authenticated','fh_ops.products','INSERT') or has_table_privilege('anon','fh_ops.entries','SELECT')
 or has_function_privilege('authenticated','fh_ops.move(uuid,text,jsonb,jsonb)','EXECUTE') then raise exception 'Unexpected grant';end if;
 for s in select * from pilot.seats where enabled loop
   perform set_config('request.jwt.claim.sub',s.uid::text,true);
   if public.pilot_desk(jsonb_build_object('kind','read','business',s.bid))->>'role' is distinct from 'owner'
     then raise exception 'Seat scope failed';end if;
 end loop;
 select bid,uid into b,u from pilot.seats where enabled order by n limit 1;
 select bid into other from pilot.seats where bid<>b limit 1;
 perform set_config('request.jwt.claim.sub',u::text,true);
 insert into public.employees(business_id,name,active,hourly_rate) values(b,'Fixture',true,40) returning id into emp;
 select id into strict job from public.jobs where business_id=b limit 1;
 base:=jsonb_build_object('business',b);
 select count(*) into before_count from fh_ops.entries where bid=b;
 foreach attempt in array array[
    jsonb_build_object('kind','read','business',other),
    base||jsonb_build_object('kind','clockIn','id',gen_random_uuid(),'emp',gen_random_uuid()),
    base||jsonb_build_object('kind','ticket','id',gen_random_uuid(),'event',gen_random_uuid())]
 loop
   bad:=false;begin perform public.pilot_desk(attempt);exception when others then bad:=true;end;
   if not bad then raise exception 'Workspace or employee scope failed';end if;
 end loop;
 perform public.pilot_desk(base||jsonb_build_object('kind','product','id',item,'label','Black Label · Glass 330 ml',
    'sku',item,'size',24,'pack','crate','branch','Main','unit','bottle','price',1500,'packPrice',30000,'low',24));
 stock:=base||jsonb_build_object('kind','buy','id',gen_random_uuid(),'lines',jsonb_build_array(jsonb_build_object('item',item,'rev',0,'packs',48,'singles',0,'cost',960000)));
 perform public.pilot_desk(stock);perform public.pilot_desk(stock);
 sale:=base||jsonb_build_object('kind','sale','id',gen_random_uuid(),'discount',0,'cash',100000,'card',120000,'eft',80000,
   'lines',jsonb_build_array(jsonb_build_object('item',item,'rev',1,'packs',10,'singles',0)));
 foreach attempt in array array[
   stock||jsonb_build_object('kind','waste','note','x'),stock||jsonb_build_object('id',gen_random_uuid()),
   sale||'{"cash":0}',sale||jsonb_build_object('lines',jsonb_build_array(jsonb_build_object('item',item,'rev',1,'packs',49,'singles',1)))]
 loop
   bad:=false;begin perform public.pilot_desk(attempt);exception when others then bad:=true;end;
   if not bad then raise exception 'Retry, revision, payment or quantity check failed';end if;
 end loop;
 reply:=public.pilot_desk(sale);
 if (reply->>'total')::bigint<>300000 or (reply->>'cost')::bigint<>200000 or
   (select sealed<>38 or loose<>0 or value<>760000 from fh_ops.products where bid=b and id=item)
   then raise exception '48 minus 10 failed';end if;
 perform public.pilot_desk(base||jsonb_build_object('id',gen_random_uuid(),'kind','refund','ref',sale->>'id','note','Return'));
 bad:=false;begin perform public.pilot_desk(base||jsonb_build_object('id',gen_random_uuid(),'kind','refund','ref',sale->>'id','note','Return'));exception when others then bad:=true;end;
 if not bad then raise exception 'Duplicate refund';end if;
 staff:=base||jsonb_build_object('id',gen_random_uuid(),'kind','staff','emp',emp,'scope','cashier','hash',encode(sha256(convert_to(cashier,'UTF8')),'hex'));
 perform public.pilot_desk(staff);
 perform public.pilot_desk(base||jsonb_build_object('kind','shift','id',gen_random_uuid(),'emp',emp,'start',now()-interval '1 hour','end',now()+interval '1 hour','commission',500));
 perform set_config('request.jwt.claim.sub','',true);
 bad:=false;begin perform public.pilot_desk(base||'{"kind":"read"}');exception when others then bad:=true;end;
 if not bad then raise exception 'Missing session';end if;
 if public.pilot_desk('{"kind":"read"}',cashier) ? 'entries' then raise exception 'Staff privacy';end if;
 perform public.pilot_desk(jsonb_build_object('kind','clockIn','id',gen_random_uuid()),cashier);
 attempt:=jsonb_build_object('kind','withdraw','id',gen_random_uuid(),'note','Used on shift',
    'lines',jsonb_build_array(jsonb_build_object('item',item,'rev',3,'packs',0,'singles',3)));
 perform public.pilot_desk(attempt,cashier);
 if public.pilot_desk(attempt,cashier) ? 'cost' then raise exception 'Retry leaked costs';end if;
 perform public.pilot_desk(jsonb_build_object('kind','sale','id',gen_random_uuid(),'discount',0,'cash',39000,'card',0,'eft',0,
    'lines',jsonb_build_array(jsonb_build_object('item',item,'rev',4,'packs',1,'singles',6))),cashier);
 perform public.pilot_desk(jsonb_build_object('kind','clockOut','id',gen_random_uuid()),cashier);
 bad:=false;begin perform public.pilot_desk(stock,cashier);exception when others then bad:=true;end;
 if not bad then raise exception 'Cashier privilege';end if;
 perform set_config('request.jwt.claim.sub',u::text,true);
 if (select sealed<>46 or loose<>15 from fh_ops.products where bid=b and id=item)
   then raise exception 'Pack arithmetic';end if;
 perform public.pilot_desk(base||jsonb_build_object('kind','revoke','id',gen_random_uuid(),'ref',staff->>'id'));
 bad:=false;begin perform public.pilot_desk('{"kind":"read"}',cashier);exception when others then bad:=true;end;
 if not bad then raise exception 'Revocation failed';end if;
 perform public.pilot_desk(base||jsonb_build_object('kind','transfer','id',gen_random_uuid(),
    'lines',jsonb_build_array(jsonb_build_object('item',item,'rev',5,'target','Annex','packs',1,'singles',2))));
 if (select sum(sealed*size+loose) from fh_ops.products where bid=b and sku=upper(item::text))<>1119 then raise exception 'Transfer';end if;
 reply:=public.pilot_desk(base||jsonb_build_object('kind','cashup','id',gen_random_uuid(),'amount',39000));
 if (reply->>'difference')::int<>0 then raise exception 'Reconciliation failed';end if;
 link:=base||jsonb_build_object('kind','invite','id',gen_random_uuid(),'event',job,'terms','Sample terms','fee',90000,'hash',encode(sha256(convert_to(token,'UTF8')),'hex'));
 perform public.pilot_desk(link);
 if public.pilot_desk('{"kind":"read"}',token) ? 'products' then raise exception 'Contract privacy';end if;
 perform public.pilot_desk(jsonb_build_object('kind','accept','id',gen_random_uuid()),token);
 bad:=false;begin perform public.pilot_desk(jsonb_build_object('kind','decline','id',gen_random_uuid()),token);exception when others then bad:=true;end;
 if not bad then raise exception 'Duplicate answer';end if;
 perform public.pilot_desk(base||jsonb_build_object('kind','deposit','event',job,'ref',link->>'id','amount',30000,'id',gen_random_uuid()));
 ticket:=public.pilot_desk(base||jsonb_build_object('kind','ticket','event',job,'id',gen_random_uuid(),'name','Test guest','type','ticket','amount',2000));
 attempt:=base||jsonb_build_object('kind','admit','event',job,'code',ticket->>'code','id',gen_random_uuid());
 perform public.pilot_desk(attempt);
 bad:=false;begin perform public.pilot_desk(attempt||jsonb_build_object('id',gen_random_uuid()));exception when others then bad:=true;end;
 if not bad then raise exception 'Duplicate admission';end if;
 if (select count(*) from fh_ops.entries where bid=b)<=before_count then raise exception 'Missing audit';end if;
 update pilot.seats set enabled=false where bid=b;
 bad:=false;begin perform public.pilot_desk(base||'{"kind":"read"}');exception when others then bad:=true;end;
 if not bad then raise exception 'Disabled seat';end if;
end $test$;
select 'PASS: seat access, isolation, checkout, stock, refunds, staff, links, ticket and cash-up' as evidence;
rollback;
