-- Run against a disposable copy of the beta schema only. Everything rolls back.
begin;
do $$
begin
 if to_regclass('public.business_subscriptions') is not null or to_regclass('pilot.seats') is null
   or (select count(*) from billing_sandbox.workspaces)<>3
   or exists(select from billing_sandbox.checkouts)
 then raise exception 'Requires empty isolated sandbox fixtures'; end if;
 if exists (select from pg_proc p cross join unnest(array['anon','authenticated']) as r
    where p.pronamespace='public'::regnamespace and p.proname like 'sandbox\_%'
    and has_function_privilege(r,p.oid,'execute')) then raise exception 'Browser grant';end if;
end $$;
-- Seed initial paid periods right at their renewal boundary.
insert into billing_sandbox.checkouts(reference,workspace_id,provider_plan,created_at,state,subscription_code,paid_at,period_end)
 select 'fh-test-'||replace(id::text,'-',''),id,'PLN_'||tier,now()-interval '30 days','paid','SUB_'||tier,
   now()-interval '30 days',now() from billing_sandbox.workspaces;
update billing_sandbox.workspaces set paid_until=now();
set local role service_role;
do $$
declare w billing_sandbox.workspaces; s text; plan text; ref text; inv text; until_at timestamptz:=now()+interval '30 days';
 a jsonb; blocked boolean;
begin
 for w in select * from billing_sandbox.workspaces loop
   s:='SUB_'||w.tier;plan:='PLN_'||w.tier;ref:='next-'||w.tier;inv:='INV_'||w.tier;
   if (public.sandbox_access(w.tier)->>'active')::boolean then raise exception 'Boundary not locked';end if;
   if not public.sandbox_record_event(s,w.id,plan,w.amount,'test','ZAR','failed',null,inv,now(),null)
     then raise exception 'Failure was ignored';end if;
   if (public.sandbox_access(w.tier)->>'billing_status') is distinct from 'past_due'
      or (public.sandbox_access(w.tier)->>'active')::boolean then raise exception 'Failure granted access';end if;
   blocked:=false;
   begin
     perform public.sandbox_record_event(s,w.id,plan,w.amount,'live','ZAR','renewed',ref,inv,now(),until_at);
   exception when raise_exception then blocked:=true;end;
   if not blocked then raise exception 'Wrong environment';end if;
   if not public.sandbox_record_event(s,w.id,plan,w.amount,'test','ZAR','renewed',ref,inv,now(),until_at)
      then raise exception 'Renewal not applied';end if;
   if public.sandbox_record_event(s,w.id,plan,w.amount,'test','ZAR','renewed',ref,inv,now(),until_at+interval '1 day')
      or public.sandbox_record_event(s,w.id,plan,w.amount,'test','ZAR','failed',null,inv,now(),null)
      then raise exception 'Duplicate or stale event applied';end if;
   if not public.sandbox_record_event(s,w.id,plan,w.amount,'test','ZAR','non-renewing',null,null,null,null)
      then raise exception 'Non-renewal ignored';end if;
   if public.sandbox_record_event(s,w.id,plan,w.amount,'test','ZAR','non-renewing',null,null,null,null)
      then raise exception 'Non-renewal not idempotent';end if;
   a:=public.sandbox_access(w.tier);
   if (a->>'active')::boolean is not true or a->>'plan' is distinct from w.tier
      or a->>'billing_status' is distinct from 'non-renewing' or (a->>'period_end')::timestamptz is distinct from until_at
      then raise exception 'Lost paid period';end if;
   if not public.sandbox_record_event(s,w.id,plan,w.amount,'test','ZAR','cancelled',null,null,null,null)
      or public.sandbox_record_event(s,w.id,plan,w.amount,'test','ZAR','non-renewing',null,null,null,null)
      then raise exception 'Out of order cancellation';end if;
   a:=public.sandbox_access(w.tier);
   if a->>'billing_status' is distinct from 'cancelled' or (a->>'period_end')::timestamptz is distinct from until_at
       or (a->>'active')::boolean is not true then raise exception 'Cancellation changed access';end if;
 end loop;
 if (select count(*) from billing_sandbox.renewals)<>3 then raise exception 'Ledger count';end if;
end $$;
reset role;
-- Move the fixture clock boundary to now and check the same entitlement query.
update billing_sandbox.workspaces set paid_until=now();
do $$
begin
 if exists(select from billing_sandbox.workspaces w where (public.sandbox_access(w.tier)->>'active')::boolean
      or public.sandbox_access(w.tier)->>'plan' is not null) then raise exception 'Access after expiry';end if;
end $$;
select tier,public.sandbox_access(tier)->>'billing_status' as status,
 public.sandbox_access(tier)->>'active' as active from billing_sandbox.workspaces order by amount;
rollback;
