-- Fictional test only, run against a safe isolated test database with the migration applied.
begin;
do $test$
declare ua uuid:=gen_random_uuid(); ub uuid:=gen_random_uuid(); a uuid; b uuid; c uuid:=gen_random_uuid(); otherc uuid:=gen_random_uuid(); bc uuid:=gen_random_uuid(); token text:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-',''); digest text; link uuid; snap jsonb;
begin
 insert into auth.users(id,email,raw_user_meta_data) values(ua,'fh-portal-qa-'||ua||'@example.invalid','{"full_name":"Fictional portal QA A"}'),(ub,'fh-portal-qa-'||ub||'@example.invalid','{"full_name":"Fictional portal QA B"}');
 select business_id into strict a from public.business_members where user_id=ua and role='owner';
 select business_id into strict b from public.business_members where user_id=ub and role='owner';
 perform set_config('request.jwt.claim.sub',ua::text,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',ua,'role','authenticated')::text,true);
 set local role authenticated;
 insert into public.customers(id,business_id,user_id,name,whatsapp_opt_in) values(c,a,ua,'Fictional portal customer',false),(otherc,a,ua,'Fictional other customer',false);
 insert into public.invoices(business_id,user_id,customer_id,invoice_number,status,total,subtotal,tax,amount_paid) values(a,ua,c,'QA-DRAFT','draft',100,100,0,0),(a,ua,c,'QA-ISSUED','unpaid',100,100,0,0),(a,ua,otherc,'QA-OTHER','unpaid',100,100,0,0);
 digest:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(token,'UTF8')),'hex');
 link:=public.create_customer_portal_link(a,c,digest);
 reset role;
 perform set_config('request.jwt.claim.sub',ub::text,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',ub,'role','authenticated')::text,true);
 set local role authenticated;
 insert into public.customers(id,business_id,user_id,name,whatsapp_opt_in) values(bc,b,ub,'Fictional other tenant',false);
 insert into public.invoices(business_id,user_id,customer_id,invoice_number,status,total,subtotal,tax,amount_paid) values(b,ub,bc,'QA-TENANT-B','unpaid',100,100,0,0);
 reset role;
 perform set_config('request.jwt.claim.sub','',true);perform set_config('request.jwt.claims','{"role":"anon"}',true);
 set local role anon;
 snap:=public.customer_portal_view_token(token);
 if snap is null or jsonb_array_length(snap->'invoices')<>1 or snap->'invoices'->0->>'invoice_number' is distinct from 'QA-ISSUED' then raise exception 'Customer portal invoice visibility failed';end if;
 if public.customer_portal_view_token(digest) is not null or public.customer_portal_view_token('invalid') is not null then raise exception 'Invalid token accepted';end if;
 if has_function_privilege('anon','public.customer_portal_view(text)','EXECUTE') then raise exception 'Hash RPC exposed';end if;
 reset role;
 update public.customer_portal_links set expires_at=now()-interval '1 second' where id=link;
 set local role anon;
 if public.customer_portal_view_token(token) is not null then raise exception 'Expired token accepted';end if;
 reset role;
 update public.customer_portal_links set expires_at=now()+interval '1 day',revoked_at=now() where id=link;
 set local role anon;
 if public.customer_portal_view_token(token) is not null then raise exception 'Revoked token accepted';end if;
 reset role;
end $test$;
select 'PASS: draft hidden, issued invoice visible, other customer and tenant excluded, invalid/hash/expired/revoked tokens denied' as result;
rollback;
