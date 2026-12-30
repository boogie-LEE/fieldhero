-- Run only on an empty, disconnected local restore as postgres.
-- The runner must explicitly set fieldhero.isolated_test to 'yes' for this session.
-- Supabase user rows are synthetic. No API, external service or real credentials are used.
begin;
set local search_path = public, pg_catalog;
set local statement_timeout = '30s';
do $guard$
begin
  if current_setting('fieldhero.isolated_test',true) is distinct from 'yes'
    or exists(select from auth.users) or exists(select from public.businesses)
    or exists(select from public.subscription_payment_ledger) then
    raise exception 'Requires a marked, empty local database';
  end if;
end $guard$;

do $workflow$
declare
  founder uuid := gen_random_uuid();
  worker uuid := gen_random_uuid();
  neighbour uuid := gen_random_uuid();
  org uuid; org2 uuid; client uuid; person uuid; invite uuid;
  quotation uuid; work uuid; template uuid; checklist uuid; bill uuid; link uuid;
  snapshot jsonb; summary jsonb; portal jsonb;
  token text := replace(gen_random_uuid()::text || gen_random_uuid()::text,'-','');
begin
  -- Exercise the registration trigger for two owners, then the separate invitation path.
  insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
    (founder,'a@example.invalid',now(),'{"business_name":"Fictional Alpha"}'),
    (neighbour,'b@example.invalid',now(),'{"business_name":"Fictional Beta"}');
  select business_id into strict org from business_members where user_id=founder and role='owner';
  select business_id into strict org2 from business_members where user_id=neighbour and role='owner';
  if org=org2 then raise exception 'Registration isolation'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',founder,'role','authenticated')::text,true);
  set local role authenticated;
  insert into customers(business_id,user_id,name,notes) values(org,founder,'Test customer','Private job notes') returning id into client;
  insert into employees(business_id,user_id,name,email) values(org,founder,'Test employee','staff@example.invalid') returning id into person;
  reset role;
  perform set_config('request.jwt.claims','{}',true);
  insert into business_invites(business_id,email,invited_by) values(org,'staff@example.invalid',founder) returning id into invite;
  insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
    (worker,'staff@example.invalid',now(),jsonb_build_object('fieldhero_invite_id',invite));
  if (select count(*) from businesses)<>2 or not exists(
     select from employees where id=person and auth_user_id=worker and business_id=org
  ) then raise exception 'Invitation did not link the employee'; end if;

  perform set_config('request.jwt.claims',jsonb_build_object('sub',founder,'role','authenticated')::text,true);
  set local role authenticated;
  insert into quotes(business_id,user_id,customer_id,quote_number,line_items,subtotal,tax,total,status)
    values(org,founder,client,'QA-01','[{"description":"Service","qty":2,"rate":500}]',1000,150,1150,'sent')
    returning id,to_jsonb(quotes.*) into quotation,snapshot;
  perform accept_quote_in_person(org,quotation,'Fictional test','data:image/png;base64,VEVTVA==',snapshot);
  work := quote_to_job(org,quotation);
  if quote_to_job(org,quotation) is distinct from work then raise exception 'Job replay'; end if;
  update jobs set assigned_employee_id=person,scheduled_date=current_date+1,scheduled_time='09:00',
    estimated_hours=2,actual_hours=2,labor_rate=500,auto_invoice=true where id=work;
  begin
    insert into jobs(business_id,user_id,customer_id,title,assigned_employee_id,scheduled_date,scheduled_time,estimated_hours)
      values(org,founder,client,'Overlapping job',person,current_date+1,'10:00',1);
    raise exception 'Scheduling conflict accepted';
  exception when raise_exception then
    if sqlerrm<>'Employee already has an overlapping job' then raise; end if;
  end;
  template := create_checklist_template(org,'Test checklist','["Secure area","Check work"]');
  checklist := assign_checklist(org,work,template);
  -- A different owner is not a member of this workspace.
  perform set_config('request.jwt.claims',jsonb_build_object('sub',neighbour,'role','authenticated')::text,true);
  insert into customers(business_id,user_id,name) values(org2,neighbour,'Other business customer');
  if exists(select from customers where id=client) or exists(select from jobs where id=work)
    or exists(select from quotes where id=quotation) then raise exception 'Workspace visibility'; end if;
  update jobs set title='Wrong workspace' where id=work;
  if found then raise exception 'Cross-workspace edit'; end if;
  begin
    perform workspace_financial_summary(org);
    raise exception 'Cross-workspace report';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims',jsonb_build_object('sub',worker,'role','authenticated')::text,true);
  if not exists(select from jobs where id=work) or exists(select from quotes where id=quotation)
    then raise exception 'Employee visibility'; end if;
  perform employee_update_job_status(work,'in-progress');
  begin
    perform employee_update_job_status(work,'completed');
    raise exception 'Unfinished checklist';
  exception when raise_exception then
    if sqlerrm<>'Complete and submit all job checklists first' then raise; end if;
  end;
  perform submit_checklist(org,checklist,'[0,1]','Done');
  perform employee_update_job_status(work,'completed');
  perform set_config('request.jwt.claims',jsonb_build_object('sub',founder,'role','authenticated')::text,true);
  begin
    update jobs set approval_status='approved' where id=work;
    raise exception 'Unreviewed checklist';
  exception when raise_exception then
    if sqlerrm<>'Approve all job checklists first' then raise; end if;
  end;
  if exists(select from invoices where job_id=work) then raise exception 'Early invoice'; end if;
  perform review_checklist(org,checklist,true,'Approved');
  update jobs set approval_status='approved' where id=work;
  select id into strict bill from invoices where job_id=work and status='draft' and total=1150 and tax=150;
  if generate_job_invoice(org,work) is distinct from bill or (select count(*) from invoices where job_id=work)<>1 then
    raise exception 'Duplicate invoice';
  end if;
  if (workspace_financial_summary(org)->>'invoiced')::numeric is distinct from 0 then raise exception 'Draft revenue'; end if;
  update invoices set status='partial',amount_paid=400 where id=bill;
  insert into expenses(business_id,description,category,amount) values(org,'Test costs','Materials',175);
  summary := workspace_financial_summary(org);
  if (summary @> '{"invoice_count":1,"quote_count":1,"completed_jobs":1,"invoiced":1150,"received":400,"outstanding":750,"recorded_payments":400,"expenses":175,"affected_invoices":0}') is not true
    then raise exception 'Partial payment mismatch %',summary; end if;
  update invoices set amount_paid=350 where id=bill;
  if not exists(select from invoice_payment_history where invoice_id=bill and amount_change=-50) then raise exception 'Adjustment missing'; end if;
  update invoices set amount_paid=1150,status='paid',paid_at=now() where id=bill;
  update invoices set amount_paid=1150 where id=bill;
  summary := workspace_financial_summary(org);
  if (summary @> '{"invoiced":1150,"received":1150,"outstanding":0,"payment_count":3,"recorded_payments":1150,"reconciliation_absolute":0}') is not true
    then raise exception 'Final payment mismatch %',summary; end if;

  link := create_customer_portal_link(org,client,encode(sha256(convert_to(token,'UTF8')),'hex'));
  perform set_config('request.jwt.claims',jsonb_build_object('sub',worker,'role','authenticated')::text,true);
  if exists(select from invoices where id=bill) then raise exception 'Employee saw invoice'; end if;
  reset role;
  perform set_config('request.jwt.claims','{}',true);
  set local role anon;
  portal := customer_portal_view_token(token);
  if portal->>'customer' is distinct from 'Test customer' or portal#>>'{business,name}' is distinct from 'Fictional Alpha'
    or portal#>>'{invoices,0,status}' is distinct from 'paid' or portal#>>'{quotes,0,status}' is distinct from 'accepted'
    or portal#>>'{jobs,0,status}' is distinct from 'completed' or portal::text like '%Private job notes%'
    or portal::text like '%Other business customer%' then raise exception 'Portal scope'; end if;
  reset role;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',founder,'role','authenticated')::text,true);
  set local role authenticated;
  perform revoke_customer_portal_link(org,link);
  reset role;
  perform set_config('request.jwt.claims','{}',true);
  set local role anon;
  if customer_portal_view_token(token) is not null then raise exception 'Revocation failed'; end if;
  reset role;
end $workflow$;
select 'passed' as workflow, count(*) as invoices, sum(total) as issued, sum(amount_paid) as received,
  (select sum(amount_change) from invoice_payment_history) as ledger, (select sum(amount) from expenses) as expenses
from invoices;
rollback;
