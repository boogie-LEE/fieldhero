-- Fictional database-only regression. Run as authorized database operator in a safe test environment.
-- All inserts/deletes and audit events roll back. Never substitute real account or workspace IDs.
begin;
do $test$
declare ua uuid:=gen_random_uuid();ub uuid:=gen_random_uuid();staff uuid:=gen_random_uuid();a uuid:=gen_random_uuid();b uuid:=gen_random_uuid();c uuid:=gen_random_uuid();other_customer uuid:=gen_random_uuid();q uuid:=gen_random_uuid();j uuid:=gen_random_uuid();inv uuid;snap jsonb;summary jsonb;denied boolean;
begin
insert into auth.users(id,email,raw_user_meta_data) values(ua,'fh-qa-'||ua||'@example.invalid','{"full_name":"Fictional QA A"}'),(ub,'fh-qa-'||ub||'@example.invalid','{"full_name":"Fictional QA B"}'),(staff,'fh-qa-'||staff||'@example.invalid','{"full_name":"Fictional QA staff"}');
insert into public.businesses(id,name,tax_rate) values(a,'FH rollback QA A',0),(b,'FH rollback QA B',0);
insert into public.business_members(business_id,user_id,role) values(a,ua,'owner'),(b,ub,'owner'),(a,staff,'employee');
insert into public.customers(id,business_id,user_id,name) values(other_customer,b,ub,'Fictional other customer');
perform set_config('request.jwt.claim.sub',ua::text,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',ua,'role','authenticated')::text,true);set local role authenticated;
insert into public.customers(id,business_id,user_id,name) values(c,a,ua,'Fictional customer');
-- A fixed repeat series uses one bulk insert. Check dates and the unassigned/no-invoice baseline.
insert into public.jobs(business_id,user_id,customer_id,title,status,scheduled_date,actual_hours,auto_invoice) values
(a,ua,c,'Fictional repeat series','scheduled','2027-01-31',0,false),
(a,ua,c,'Fictional repeat series','scheduled','2027-02-28',0,false);
if (select count(*) from public.jobs where business_id=a and title='Fictional repeat series' and assigned_employee_id is null and actual_hours=0 and auto_invoice=false)<>2 then raise exception 'Repeat series baseline failed';end if;
denied:=false;begin
 insert into public.jobs(business_id,user_id,customer_id,title,status,scheduled_date,auto_invoice) values
 (a,ua,c,'Fictional atomic series','scheduled','2027-03-01',false),
 (a,ua,other_customer,'Fictional atomic series','scheduled','2027-03-02',false);
exception when foreign_key_violation then denied:=true;end;
if not denied or exists(select 1 from public.jobs where business_id=a and title='Fictional atomic series') then raise exception 'Cross-tenant customer or partial series allowed';end if;
insert into public.quotes(id,business_id,user_id,customer_id,quote_number,line_items,subtotal,tax,total,status,valid_until) values(q,a,ua,c,'QA-001','[{"description":"Labour","qty":2,"rate":500}]',1000,0,1000,'sent',current_date+7);
select to_jsonb(x) into snap from public.quotes x where id=q;
perform public.accept_quote_in_person(a,q,'Fictional QA signer','data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',snap);
if not exists(select 1 from public.quotes where id=q and status='accepted') then raise exception 'Quote acceptance failed';end if;
insert into public.jobs(id,business_id,user_id,customer_id,title,status,approval_status,estimated_hours,actual_hours,labor_rate,auto_invoice) values(j,a,ua,c,'Fictional job','scheduled','pending',2,2,500,false);
denied:=false;begin perform public.generate_job_invoice(a,j);exception when others then if sqlerrm not like 'Complete and approve%' then raise;end if;denied:=true;end;if not denied then raise exception 'Unapproved invoice allowed';end if;
update public.jobs set status='completed',approval_status='approved' where id=j;
inv:=public.generate_job_invoice(a,j);
if inv is distinct from public.generate_job_invoice(a,j) then raise exception 'Duplicate invoice';end if;
if not exists(select 1 from public.invoices where id=inv and total=1000 and status='draft') then raise exception 'Incorrect invoice';end if;
update public.invoices set status='unpaid',amount_paid=250 where id=inv;
summary:=public.workspace_dashboard_summary(a);
if (summary->>'revenue')::numeric<>250 or (summary->>'outstanding')::numeric<>750 then raise exception 'Incorrect dashboard balance';end if;
reset role;
perform set_config('request.jwt.claim.sub',ub::text,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',ub,'role','authenticated')::text,true);set local role authenticated;
if exists(select 1 from public.jobs where business_id=a and title='Fictional repeat series') then raise exception 'Cross-tenant repeat series read';end if;
if exists(select 1 from public.customers where id=c) or exists(select 1 from public.invoices where id=inv) or exists(select 1 from public.quotes where id=q) or exists(select 1 from public.jobs where id=j) then raise exception 'Cross-tenant read';end if;
denied:=false;begin perform public.workspace_dashboard_summary(a);exception when others then if sqlerrm not like 'Access denied%' then raise;end if;denied:=true;end;if not denied then raise exception 'Cross-tenant dashboard';end if;
denied:=false;begin perform public.export_workspace_section(a,'customers');exception when others then if sqlerrm not like 'Access denied%' then raise;end if;denied:=true;end;if not denied then raise exception 'Cross-tenant export';end if;
reset role;
perform set_config('request.jwt.claim.sub',staff::text,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',staff,'role','authenticated')::text,true);set local role authenticated;
if exists(select 1 from public.invoices where id=inv) or exists(select 1 from public.quotes where id=q) or exists(select 1 from public.jobs where id=j) or exists(select 1 from public.jobs where business_id=a and title='Fictional repeat series') then raise exception 'Staff unauthorized read';end if;
denied:=false;begin insert into public.jobs(business_id,user_id,customer_id,title,status,scheduled_date,auto_invoice) values(a,staff,c,'Fictional staff repeat','scheduled','2027-04-01',false);exception when insufficient_privilege then denied:=true;end;
if not denied then raise exception 'Employee could create manager-only job';end if;
summary:=public.workspace_dashboard_summary(a);if (summary->>'revenue')::numeric<>0 or (summary->>'outstanding')::numeric<>0 then raise exception 'Staff financial exposure';end if;
reset role;
insert into auth.sessions(id,user_id,created_at,updated_at) values(gen_random_uuid(),staff,now(),now());
delete from auth.sessions where user_id=staff;delete from auth.users where id=staff;
if exists(select 1 from auth.sessions where user_id=staff) or exists(select 1 from public.profiles where id=staff) or exists(select 1 from public.business_members where user_id=staff) then raise exception 'Deletion incomplete';end if;
set local role authenticated;
if public.is_business_member(a) or exists(select 1 from public.businesses where id=a) then raise exception 'Simulated stale identity retained access';end if;
reset role;
if not exists(select 1 from public.invoices where id=inv) or not exists(select 1 from auth.users where id=ub) then raise exception 'Other records lost';end if;
end $test$;
select 'PASS: fictional quote/job/invoice, dashboard, tenant boundary and member erasure' as result;
rollback;
