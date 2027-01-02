-- Main only: additive indexes for recipient events and calendar/reminder queries.
begin;
set local lock_timeout='5s';
create index if not exists leave_events_request_id_idx on public.leave_update_events(request_id);
create index if not exists leave_requests_workspace_start_idx on public.leave_requests(business_id,start_date desc);
create index if not exists leave_requests_requester_review_idx on public.leave_requests(business_id,requested_by,reviewed_at desc);
commit;
