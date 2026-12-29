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
  work uuid; item uuid; evt uuid; thread uuid; msg uuid; ticket uuid;
  entry uuid; sharing uuid; leave_id uuid; op uuid; disc uuid; note_id uuid;
  info jsonb; staff_pin text; ref text; currency text;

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

  -- Owner controls and staff entitlements are scoped to this fictional team.
  if (select count(*) from list_team_access(org))<>2
    or (select count(*) from billing_staff_profiles(org))<>1
    or (select count(*) from employee_invitation_status(org))<>1
    or (select count(*) from current_business_ids())<>1
    or (select count(*) from list_customer_portal_links(org))<>0
    or not is_business_member(org) or not can_manage_business(org)
    then raise exception 'Expected one invited employee and one owner'; end if;
  if jsonb_array_length(export_workspace_section(org,'customers')) is distinct from 1
    or subscription_owner_overview(org)->>'status' is distinct from 'trial'
    or workspace_billing_status(org)->>'active' is distinct from 'true'
    then raise exception 'Owner workspace details'; end if;
  perform record_workspace_activity();
  perform save_company_logo(org,null);
  perform whatsapp_queue_status(org);
  insert into jobs(business_id,user_id,customer_id,title,status,assigned_employee_id,scheduled_date,scheduled_time,estimated_hours)
    values(org,founder,client,'Fictional pump visit','scheduled',person,current_date+1,'09:00',1) returning id into work;
  perform set_job_site(org,work,0,0,100);
  insert into inventory_items(business_id,name,sku) values(org,'Pump seal','TEST-01') returning id into item;
  op:=gen_random_uuid();
  perform adjust_inventory(org,item,op,2,'Create test stock');
  perform adjust_inventory(org,item,op,2,'Create test stock');
  if (select quantity from inventory_items where id=item) is distinct from 2 then raise exception 'Repeated stock movement';end if;
  perform adjust_inventory(org,item,gen_random_uuid(),-2,'Use test stock',work);
  perform archive_inventory_item(org,item,true);
  if not exists(select from inventory_items where id=item and quantity=0 and archived_at is not null)
    then raise exception 'Inventory archive';end if;

  -- A support ticket, chat message and attachment stay inside the local transaction.
  evt:=publish_announcement(org,'Fictional update','Training day','update','normal');
  if (select count(*) from chat_directory(org))<1 then raise exception 'Empty team directory';end if;
  thread:=create_chat(org,'Test',array[worker]);
  perform chat_send(org,thread,'Sample note','sample.txt','text/plain','dGVzdA==');
  perform set_employee_feature(org,worker,'leave',false);
  staff_pin:=issue_employee_recovery_code(org,worker)->>'code';
  perform set_config('request.jwt.claims',jsonb_build_object('sub',worker,'role','authenticated')::text,true);
  if redeem_employee_recovery_code(staff_pin) is not true then raise exception 'Employee self-service';end if;
  staff_pin:=null;
  if employee_module_allowed(org,'leave') is not false or not employee_module_allowed(org,'chat')
    then raise exception 'Optional modules must remain independent';end if;
  if can_manage_business(org) or is_business_member(org2) or billing_feature_allowed(org2,'core')
    or can_access_job_photo(org2,work) or can_use_timesheet_employee(org2,person)
    then raise exception 'Employee scope';end if;
  begin
    perform list_team_access(org);
    raise exception 'Team directory is restricted to owners and admins';
  exception when raise_exception then if sqlerrm<>'Access denied' then raise;end if; end;
  begin
    perform subscription_owner_overview(org);
    raise exception 'Billing overview is restricted to owners and admins';
  exception when raise_exception then if sqlerrm<>'Access denied' then raise;end if; end;
  begin
    perform export_workspace_section(org,'customers');
    raise exception 'Workspace exports are restricted to owners and admins';
  exception when raise_exception then if sqlerrm<>'Access denied' then raise;end if; end;
  if announcement_inbox(org)->>'unread' is distinct from '1' then raise exception 'Announcement not visible';end if;
  perform read_announcement(org,evt);
  if announcement_inbox(org)->>'unread' is distinct from '0' then raise exception 'Announcement read state';end if;
  if jsonb_array_length(chat_inbox(org)) is distinct from 1 then raise exception 'Missing chat';end if;
  info:=chat_read(org,thread);
  msg:=(info#>>'{0,id}')::uuid;
  if chat_attachment(org,msg)->>'data' is distinct from 'dGVzdA==' then raise exception 'Chat attachment';end if;
  ticket:=create_support_ticket(org,'Sample ticket','technical','Example support request');
  perform reply_support_ticket(ticket,'More sample information');

  -- This fixture uses invented coordinates and a path only, with no external storage.
  if can_access_job_photo(org,work) is not true or can_use_timesheet_employee(org,person) is not true
    then raise exception 'Assigned job or timesheet unavailable';end if;
  perform employee_set_job_photo(work,'before',org::text||'/'||work::text||'/sample.jpg');
  perform employee_update_job_status(work,'in-progress');
  entry:=clock_in_employee(org,person,work);
  sharing:=live_shift_start(org);
  perform live_shift_point(org,sharing,0,0,10);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',founder,'role','authenticated')::text,true);
  if jsonb_array_length(live_shift_team(org))<>1 then raise exception 'Open shift';end if;
  perform set_employee_feature(org,worker,'leave',true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',worker,'role','authenticated')::text,true);
  perform live_shift_stop(org,sharing);
  perform clock_out_employee(org,entry,'Finished');
  op:=gps_clock(org,person,work,null,0,0,10);
  perform gps_clock(org,person,work,op,0,0,10);
  leave_id:=request_leave(org,person,current_date+10,current_date+11,'annual','Sample leave');
  perform set_config('request.jwt.claims',jsonb_build_object('sub',founder,'role','authenticated')::text,true);
  if jsonb_array_length(live_shift_team(org))<>0 then raise exception 'Shift remained visible';end if;
  perform review_timesheet(org,entry,true,'Accepted');
  perform review_leave(org,leave_id,'approved','Accepted');
  perform employee_performance_summary(org,current_date-1,current_date+14);
  perform archive_announcement(org,evt);
  if not exists(select from employee_timesheets where id=entry and status='approved')
    or not exists(select from leave_requests where id=leave_id and status='approved')
    then raise exception 'Review results';end if;

  -- Only the employee's own account can request leave. The other owner has
  -- no role in this business, including no access to team reports or chat.
  perform set_config('request.jwt.claims',jsonb_build_object('sub',neighbour,'role','authenticated')::text,true);
  if can_manage_business(org) or is_business_member(org) or employee_module_allowed(org,'chat')
    or assistant_pilot_allowed(org) or can_use_timesheet_employee(org,person)
    then raise exception 'Unrelated membership';end if;
  begin
    perform chat_read(org,thread);
    raise exception 'Conversation must stay private';
  exception when raise_exception then if sqlerrm<>'Access denied' then raise;end if; end;
  begin
    perform employee_performance_summary(org,current_date-1,current_date+1);
    raise exception 'Employee performance must stay private';
  exception when raise_exception then if sqlerrm<>'Access denied' then raise;end if; end;
  begin
    perform reply_support_ticket(ticket,'Sample reply');
    raise exception 'Reply requires requester or platform support';
  exception when raise_exception then if sqlerrm<>'Access denied' then raise;end if; end;

  -- An offline edit retried with the original operation is applied only once.
  perform set_config('request.jwt.claims',jsonb_build_object('sub',founder,'role','authenticated')::text,true);
  op:=gen_random_uuid();
  info:=sync_offline_edit(org,op,'customer_name',client,'{"name":"Test customer"}','{"name":"Sample workshop"}');
  if info->>'saved' is distinct from 'true' then raise exception 'Offline save';end if;
  info:=sync_offline_edit(org,op,'customer_name',client,'{"name":"Test customer"}','{"name":"Sample workshop"}');
  if info->>'alreadySaved' is distinct from 'true' or
    (select name from customers where id=client) is distinct from 'Sample workshop' then raise exception 'Offline retry';end if;
  begin
    perform sync_offline_edit(org,gen_random_uuid(),'customer_name',client,'{"name":"Test customer"}','{"name":"Stale value"}');
    raise exception 'Stale draft replaced current data';
  exception when raise_exception then if sqlerrm<>'Conflict: customer changed online' then raise;end if; end;

  -- Local assistant functions only. No model, external calls or quota consumption outside this transaction.
  if assistant_pilot_allowed(org) is not false then raise exception 'Assistant pilot default';end if;
  begin
    perform reserve_assistant_request(org);
    raise exception 'Pilot approval required';
  exception when raise_exception then if sqlerrm<>'AI testing access required' then raise;end if; end;
  reset role;
  insert into fieldhero_private.assistant_pilot_workspaces(business_id) values(org);
  set local role authenticated;
  perform reserve_assistant_request(org);
  if assistant_usage(org)->>'used' is distinct from '1' then raise exception 'Pilot usage';end if;
  disc:=gen_random_uuid();
  info:=save_assistant_conversation(org,disc,0,'Fictional work','[{"role":"user","text":"Check the job","source":"user"}]');
  if info->>'id' is distinct from disc::text then raise exception 'Conversation owner';end if;
  perform delete_assistant_conversation(org,disc);
  perform assistant_set_working_hours(org,person,'08:00','17:00');
  info:=assistant_schedule(org,work,person,current_date+2,'10:00',1,false);
  if info->>'saved' is distinct from 'false' then raise exception 'Preview changed the calendar';end if;
  perform assistant_suggest_employees(org,work,current_date+2,'10:00',1);
  select currency_code into strict currency from businesses where id=org;
  info:=assistant_save_quote(org,gen_random_uuid(),client,'[{"description":"Service","qty":2,"rate":100}]',
    15,'Example',current_date+14,currency,true);
  if (info @> '{"total":230,"status":"draft"}') is not true then raise exception 'Assistant draft';end if;
  perform assistant_financial_summary(org,current_date-1,current_date+1);

  -- Manager privileges must fall away after demotion. Removing staff must also disable their profile.
  perform manage_team_access(org,worker,'manager');
  perform set_config('request.jwt.claims',jsonb_build_object('sub',worker,'role','authenticated')::text,true);
  if can_manage_business(org) is not true or can_manage_business(org2) then raise exception 'Manager scope';end if;
  begin
    perform billing_staff_profiles(org);
    raise exception 'Manager must not administer staff billing';
  exception when raise_exception then if sqlerrm<>'Access denied' then raise;end if; end;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',founder,'role','authenticated')::text,true);
  perform manage_team_access(org,worker,'employee');
  perform set_config('request.jwt.claims',jsonb_build_object('sub',worker,'role','authenticated')::text,true);
  if can_manage_business(org) or not is_business_member(org) then raise exception 'Demotion';end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',founder,'role','authenticated')::text,true);
  perform billing_deactivate_staff(org,person);
  if exists(select from billing_staff_profiles(org)) then raise exception 'Deactivated profile';end if;
  perform manage_team_access(org,worker,'revoke');
  perform set_config('request.jwt.claims',jsonb_build_object('sub',worker,'role','authenticated')::text,true);
  if is_business_member(org) or exists(select from current_business_ids()) or exists(select from customers where id=client)
    then raise exception 'Revoked staff access';end if;

  -- Upgrade requests require a linked plan. Settlement uses invented references in the disposable DB.
  reset role;
  perform set_config('request.jwt.claims','{}',true);
  update business_subscriptions set trial_started_at=now()-interval '8 days',
    trial_ends_at=now()-interval '1 day',period_end=now()-interval '1 day' where business_id=org2;
  ref:='fh-sub-'||gen_random_uuid()::text;
  set local role service_role;
  perform reserve_subscription_checkout(neighbour,org2,'starter','PLN_teststarter',ref);
  perform settle_subscription_payment(ref,org2,'starter','PLN_teststarter','SUB_teststarter',
    'CUS_teststarter',19900,now(),now()+interval '30 days',true);
  reset role;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',neighbour,'role','authenticated')::text,true);
  set local role authenticated;
  perform request_subscription_change(org2,'pro');
  if subscription_owner_overview(org2)#>>'{change,plan}' is distinct from 'pro'
    or billing_feature_allowed(org2,'pro') is not false then raise exception 'Request must not unlock Pro';end if;

  -- Test the separate platform role first without and then with a simulated verified session.
  reset role;
  insert into platform_admins(user_id) values(founder);
  insert into auth.sessions(id,user_id,aal) values(invite,founder,'aal1');
  perform set_config('request.jwt.claims',jsonb_build_object('sub',founder,'role','authenticated','aal','aal1','session_id',invite)::text,true);
  set local role authenticated;
  if not is_platform_admin_member() or is_platform_admin() then raise exception 'Second factor required';end if;
  begin
    perform platform_revenue_summary();
    raise exception 'Unverified administrator';
  exception when raise_exception then if sqlerrm<>'Access denied' then raise;end if; end;
  reset role;
  update auth.sessions set aal='aal2' where id=invite;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',founder,'role','authenticated','aal','aal2','session_id',invite)::text,true);
  set local role authenticated;
  if is_platform_admin() is not true then raise exception 'Verified administrator';end if;
  perform hq_operations_summary();
  perform hq_record_recovery_evidence('backup_checked','database',now(),null,true);
  note_id:=add_platform_support_note(org,'Fictional owner check');
  if list_platform_support_notes(org)#>>'{0,id}' is distinct from note_id::text then raise exception 'Operator notes';end if;
  perform platform_business_directory();
  perform platform_business_usage(org);
  perform platform_revenue_summary();
  perform platform_statistics();
  perform platform_usage_summary();
  reset role;
  delete from auth.sessions where id=invite;
  set local role authenticated;
  if is_platform_admin() then raise exception 'Ended session still active';end if;
  begin
    perform hq_operations_summary();
    raise exception 'Session must be current';
  exception when raise_exception then if sqlerrm<>'Access denied' then raise;end if; end;
  reset role;
end $workflow$;
select 'passed' as workspace_role_checks;
rollback;
