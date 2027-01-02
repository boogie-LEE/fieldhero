do $$begin
 if current_database()<>'fh_reliability' then raise exception 'Disposable database required';end if;
 if (select count(*) from pg_indexes where schemaname='public' and indexname in ('leave_events_request_id_idx','leave_requests_workspace_start_idx','leave_requests_requester_review_idx','fh_beta_ann_reads_business_announcement','fh_beta_ann_reads_user','assistant_conversations_owner','fh_beta_assistant_actor','fh_beta_timesheet_business_job','fh_beta_checklist_business_job','fh_beta_checklist_business_template','fh_beta_leave_business_employee'))<>11 then raise exception 'Missing query indexes';end if;
 if exists(select 1 from pg_policies where schemaname='public' and tablename='leave_requests' and policyname='self_leave_read') or (select count(*) from pg_policies where schemaname='public' and tablename='leave_requests' and cmd='SELECT')<>1 then raise exception 'Duplicate leave-read policy remains';end if;
 if has_table_privilege('anon','public.assistant_conversations','SELECT') or has_table_privilege('authenticated','public.assistant_conversations','INSERT,UPDATE,DELETE') then raise exception 'Unexpected client grants';end if;
end$$;
set role authenticated;
do $$declare prev record; snap record;
begin
 for prev in select * from public.fixture_read_baseline loop
  perform set_config('request.jwt.claim.sub',prev.actor::text,true);
  select * into snap from public.fixture_snapshot();
  if snap.leave_ids is distinct from prev.leave_ids or snap.conv_ids is distinct from prev.conv_ids then raise exception 'Authorization changed for a fictional role';end if;
 end loop;
 -- Explicit outsider and employee assertions, rather than only comparing two empty results.
 perform set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000004',true);
 if (select count(*) from public.leave_requests)<>1 or exists(select from public.assistant_conversations) then raise exception 'Employee scope changed';end if;
 perform set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
 if (select count(*) from public.leave_requests)<2 or (select count(*) from public.assistant_conversations)<>1 then raise exception 'Manager scope changed';end if;
end$$;
reset role;
update pilot.seats set enabled=false where uid='10000000-0000-0000-0000-000000000004';
set role authenticated;
set request.jwt.claim.sub='10000000-0000-0000-0000-000000000004';
do $$begin if exists(select from public.leave_requests) or exists(select from public.assistant_conversations) then raise exception 'Disabled seat read data';end if;end$$;
reset role;
update pilot.seats set enabled=true where uid='10000000-0000-0000-0000-000000000004';
update pilot.cohort set opens=now()-interval '481 hours';
set role authenticated;
set request.jwt.claim.sub='10000000-0000-0000-0000-000000000002';
do $$begin if exists(select from public.leave_requests) or exists(select from public.assistant_conversations) then raise exception 'Expired seat read data';end if;end$$;
reset role;
select 'PASS: 11 indexes, exact pre/post RLS row equality for seven fictional identities, employee/manager, disabled and expired seat protection' as evidence;
