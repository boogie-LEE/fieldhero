-- Acceptance tests using only the fictional fixture. No hosted Supabase connection.
insert into jobs(business_id,assigned_employee_id,status,scheduled_date,scheduled_time,estimated_hours) values('00000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','scheduled',(now() at time zone 'Africa/Johannesburg')::date+25,'09:00',1);
grant insert on jobs to authenticated; -- exercise the trigger under the browser role, fixture only
set role authenticated;
do $test$
declare
 b uuid:='00000000-0000-0000-0000-000000000001'; other uuid:='00000000-0000-0000-0000-000000000002'; employee uuid:='10000000-0000-0000-0000-000000000004'; emp uuid:='20000000-0000-0000-0000-000000000001';
 manager uuid:='10000000-0000-0000-0000-000000000002'; owner_user uuid:='10000000-0000-0000-0000-000000000001'; admin_user uuid:='10000000-0000-0000-0000-000000000003';
 other_owner uuid:='10000000-0000-0000-0000-000000000005'; e2 uuid:='20000000-0000-0000-0000-000000000002';
 first_date date:=(now() at time zone 'Africa/Johannesburg')::date+12;
 req uuid; req2 uuid; req3 uuid; req4 uuid; req5 uuid; self_req uuid; n integer; d record;
begin
 perform set_config('request.jwt.claim.sub',employee::text,true);
 req:=public.request_leave(b,emp,first_date,first_date,'annual','Fictional personal note');
 if req is null then raise exception 'request was not created';end if;
 begin
  perform public.request_leave(b,emp,first_date,first_date,'annual','duplicate');
  raise exception 'TEST expected overlap denial';
 exception when others then if sqlerrm not like '%Overlapping leave%' then raise;end if;end;
 begin
  perform public.request_leave(b,e2,first_date,first_date,'annual','wrong employee');
  raise exception 'TEST expected wrong employee denial';
 exception when others then if sqlerrm not like '%Access denied%' then raise;end if;end;
 begin
  perform public.review_leave(b,req,'approved','');
  raise exception 'TEST expected employee review denial';
 exception when others then if sqlerrm not like '%Owner or manager required%' then raise;end if;end;
 select count(*) into n from leave_update_events where request_id=req;if n<>0 then raise exception 'Employee read manager-only pending alerts';end if;
 perform set_config('request.jwt.claim.sub',manager::text,true);
 select count(*) into n from leave_update_events where request_id=req and kind='pending';if n<>1 then raise exception 'Manager pending event missing or duplicated';end if;
 perform set_config('request.jwt.claim.sub',owner_user::text,true);
 select count(*) into n from leave_update_events where request_id=req and kind='pending';if n<>1 then raise exception 'Owner pending event missing or duplicated';end if;
 perform set_config('request.jwt.claim.sub',admin_user::text,true);
 select count(*) into n from leave_update_events where request_id=req;if n<>0 then raise exception 'Admin read private alerts';end if;
 begin
  perform public.review_leave(b,req,'approved','');
  raise exception 'TEST expected admin denial';
 exception when others then if sqlerrm not like '%Owner or manager required%' then raise;end if;end;
 perform set_config('request.jwt.claim.sub',other_owner::text,true);
 select count(*) into n from leave_update_events where request_id=req;if n<>0 then raise exception 'Cross-tenant alert leaked';end if;
 begin
  perform public.review_leave(b,req,'approved','');
  raise exception 'TEST expected cross-tenant denial';
 exception when others then if sqlerrm not like '%Access denied%' then raise;end if;end;
 perform set_config('request.jwt.claim.sub',manager::text,true);
 begin
  perform public.review_leave_alternative(b,req,first_date+2,first_date+2,'');
  raise exception 'TEST expected review note requirement';
 exception when others then if sqlerrm not like '%Alternative approval needs dates%' then raise;end if;end;
 begin
  perform public.review_leave_alternative(b,req,first_date+2,first_date+3,'wrong length');
  raise exception 'TEST expected duration denial';
 exception when others then if sqlerrm not like '%same duration%' then raise;end if;end;
 self_req:=public.request_leave(b,'20000000-0000-0000-0000-000000000004',first_date+30,first_date+30,'annual','self approval check');
 begin
  perform public.review_leave(b,self_req,'approved','');
  raise exception 'TEST expected self approval denial';
 exception when others then if sqlerrm not like '%Request unavailable%' then raise;end if;end;
 perform public.review_leave_alternative(b,req,first_date+2,first_date+2,'Fictional scheduling reason');
 select * into d from leave_requests where id=req;
 if d.status is distinct from 'approved' or d.original_start_date is distinct from first_date or d.original_end_date is distinct from first_date or d.start_date is distinct from first_date+2 or d.end_date is distinct from first_date+2 then raise exception 'Alternative changed duration or lost original date';end if;
 begin
  perform public.review_leave(b,req,'rejected','retry');
  raise exception 'TEST expected duplicate review denial';
 exception when others then if sqlerrm not like '%Request unavailable%' then raise;end if;end;
 begin
  insert into jobs(business_id,assigned_employee_id,status,scheduled_date,scheduled_time,estimated_hours) values(b,emp,'scheduled',first_date+2,'09:00',1);
  raise exception 'TEST expected approved leave scheduling denial';
 exception when others then if sqlerrm not like '%Employee has approved leave%' then raise;end if;end;
 perform set_config('request.jwt.claim.sub',employee::text,true);
 select count(*) into n from leave_update_events where request_id=req and kind='approved';if n<>1 then raise exception 'Employee decision event missing or duplicated';end if;
 select count(*) into n from leave_update_events where request_id=req and kind='pending';if n<>0 then raise exception 'Employee saw pending manager event';end if;
 begin
  insert into leave_update_events(business_id,request_id,recipient_id,kind) values(b,req,employee,'approved');
  raise exception 'TEST expected event insert permission denial';
 exception when insufficient_privilege then null;end;
 begin
  update leave_update_events set kind='rejected' where request_id=req;
  raise exception 'TEST expected event update permission denial';
 exception when insufficient_privilege then null;end;
 begin
  delete from leave_update_events where request_id=req;
  raise exception 'TEST expected event delete permission denial';
 exception when insufficient_privilege then null;end;
 req2:=public.request_leave(b,emp,first_date+3,first_date+3,'annual','decline');
 req3:=public.request_leave(b,emp,first_date+5,first_date+5,'annual','withdraw');
 perform public.review_leave(b,req3,'withdrawn','');
 req4:=public.request_leave(b,emp,first_date+6,first_date+6,'annual','alternative conflict');
 req5:=public.request_leave(b,emp,first_date+7,first_date+7,'annual','occupied date');
 perform set_config('request.jwt.claim.sub',owner_user::text,true);
 perform public.review_leave(b,req2,'rejected','Fictional reason');
 begin
  perform public.review_leave(b,req2,'approved','');
  raise exception 'TEST expected rejected review denial';
 exception when others then if sqlerrm not like '%Request unavailable%' then raise;end if;end;
 begin
  perform public.review_leave(b,req3,'approved','');
  raise exception 'TEST expected withdrawn review denial';
 exception when others then if sqlerrm not like '%Request unavailable%' then raise;end if;end;
 begin
  perform public.review_leave_alternative(b,req4,first_date+2,first_date+2,'conflict');
  raise exception 'TEST expected alternative overlap denial';
 exception when others then if sqlerrm not like '%Overlapping leave%' then raise;end if;end;
 begin
  perform public.review_leave_alternative(b,req5,(now() at time zone 'Africa/Johannesburg')::date+25,(now() at time zone 'Africa/Johannesburg')::date+25,'conflict');
  raise exception 'TEST expected job conflict denial';
 exception when others then if sqlerrm not like '%Reschedule the assigned jobs%' then raise;end if;end;
 perform public.review_leave(b,req4,'approved',''); -- normal owner approval
 perform set_config('request.jwt.claim.sub',employee::text,true);
 select count(*) into n from leave_update_events where request_id=req2 and kind='rejected';if n<>1 then raise exception 'Decline event missing or duplicated';end if;
end $test$;
reset role;
set role anon;
do $$begin
 begin
  perform public.review_leave('00000000-0000-0000-0000-000000000001',gen_random_uuid(),'approved','');
  raise exception 'TEST expected anonymous function permission denial';
 exception when insufficient_privilege then null;end;
end$$;
reset role;
do $$begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='leave_update_events') then raise exception 'Missing Realtime publication';end if;
end$$;
select 'PASS: fictional request, owner and manager approval, admin/employee/anonymous/cross-tenant denial, preserved dates, conflicts, private event RLS and publication' as result;
-- A disabled or expired pilot seat cannot read its own recipient event or review requests.
update pilot.seats set enabled=false where uid='10000000-0000-0000-0000-000000000004';
set role authenticated;
set request.jwt.claim.sub='10000000-0000-0000-0000-000000000004';
do $$begin if exists(select 1 from leave_update_events) then raise exception 'Disabled seat saw leave event';end if;end$$;
reset role;
update pilot.seats set enabled=true where uid='10000000-0000-0000-0000-000000000004';
update pilot.cohort set opens=now()-interval '481 hours';
set role authenticated;
set request.jwt.claim.sub='10000000-0000-0000-0000-000000000002';
do $$begin
 if exists(select 1 from leave_update_events) then raise exception 'Expired seat saw leave event';end if;
 begin
  perform public.review_leave('00000000-0000-0000-0000-000000000001',gen_random_uuid(),'approved','');
  raise exception 'TEST expected expired seat denial';
 exception when others then if sqlerrm not like '%Access denied%' then raise;end if;end;
end$$;
reset role;
update pilot.cohort set opens=now()-interval '1 day';
