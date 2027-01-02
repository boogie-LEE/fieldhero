-- Isolated Beta only. Match Main's existing index coverage and retain every read authorization predicate.
begin;
set local lock_timeout='5s';
create index if not exists leave_events_request_id_idx on public.leave_update_events(request_id);
create index if not exists leave_requests_workspace_start_idx on public.leave_requests(business_id,start_date desc);
create index if not exists leave_requests_requester_review_idx on public.leave_requests(business_id,requested_by,reviewed_at desc);
create index if not exists fh_beta_ann_reads_business_announcement on public.announcement_reads(business_id,announcement_id);
create index if not exists fh_beta_ann_reads_user on public.announcement_reads(user_id);
create index if not exists assistant_conversations_owner on public.assistant_conversations(business_id,actor,updated_at desc);
create index if not exists fh_beta_assistant_actor on public.assistant_conversations(actor);
create index if not exists fh_beta_timesheet_business_job on public.employee_timesheets(business_id,job_id);
create index if not exists fh_beta_checklist_business_job on public.job_checklists(business_id,job_id);
create index if not exists fh_beta_checklist_business_template on public.job_checklists(business_id,template_id);
create index if not exists fh_beta_leave_business_employee on public.leave_requests(business_id,employee_id);
-- Original expressions: manages(workspace) OR requester=uid AND active workspace matches.
-- Keep the same OR, role, command and denies; cache only row-independent identity/seat.
alter policy active_seat_read on public.assistant_conversations
to authenticated using (pilot.manages(business_id) and actor=(select auth.uid()));
alter policy active_seat_read on public.leave_requests
to authenticated using (pilot.manages(business_id) or (requested_by=(select auth.uid()) and coalesce((select pilot.active_workspace())=business_id,false)));
drop policy self_leave_read on public.leave_requests;
commit;
