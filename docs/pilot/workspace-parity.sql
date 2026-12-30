-- Private 20-seat project only. Port existing FieldHero workflows without account creation or checkout.
-- Fail closed in other environments. Neither the cohort clock nor existing records are reset.
do $$begin
 if to_regprocedure('pilot.active_workspace()') is null or (select count(*) from pilot.seats)<>20 then
   raise exception 'Expected isolated pilot';
 end if;
end$$;

create or replace function pilot.manages(b uuid) returns boolean
 language sql stable security definer set search_path='' as $$
 select coalesce(b=pilot.active_workspace() and exists(select 1 from public.business_members m
 where m.user_id=auth.uid() and m.business_id=b and m.role in ('owner','admin','manager')),false);
$$;
revoke all on function pilot.manages(uuid) from public, anon;
grant execute on function pilot.manages(uuid) to authenticated;
create table pilot.action_log(bid uuid not null, actor uuid, action text, ref text, recorded_at timestamptz default now());
alter table pilot.action_log enable row level security;
revoke all on pilot.action_log from public, anon, authenticated;
create function pilot.audit(b uuid,ev text,ref text) returns void language sql set search_path='' as $$
 insert into pilot.action_log values(b,auth.uid(),ev,ref,now());
$$;
revoke all on function pilot.audit(uuid,text,text) from public,anon,authenticated;

-- The beta has a private trigger-maintained payment journal.
create function pilot.payment_changes() returns table(id uuid,business_id uuid,invoice_id uuid,amount_change numeric,recorded_at timestamptz)
 language sql stable security definer set search_path='' as $$ 
 select id,bid as business_id,invoice as invoice_id,amount as amount_change,at_time as recorded_at
 from pilot.journal where pilot.manages(bid);
$$;
revoke all on function pilot.payment_changes() from public,anon;
grant execute on function pilot.payment_changes() to authenticated;
create view public.invoice_payment_history with (security_invoker=true,security_barrier=true) as select * from pilot.payment_changes();
revoke all on public.invoice_payment_history from public,anon,authenticated;
grant select on public.invoice_payment_history to authenticated;

grant update(name, email, phone, address, currency_code, tax_rate, tax_label, updated_at,bank_details) on public.businesses to authenticated;
create policy pilot_settings_guard on public.businesses as restrictive for update to authenticated
 using (pilot.manages(id)) with check(pilot.manages(id) and tax_rate between 0 and 100 and length(trim(name)) between 1 and 150 and currency_code ~ '^[A-Z]{3}$');
create unique index if not exists pilot_jobs_tenant on public.jobs(business_id,id);
create unique index if not exists pilot_employees_tenant on public.employees(business_id,id);
create unique index if not exists pilot_quotes_tenant on public.quotes(business_id,id);

create table public.company_announcements(
 id uuid not null default gen_random_uuid(), business_id uuid not null, title text not null, body text not null, category text not null, priority text not null default 'normal'::text, meeting_at timestamp with time zone, meeting_location text, created_by uuid not null, created_at timestamp with time zone not null default now(), archived_at timestamp with time zone,
 CHECK (((length(TRIM(BOTH FROM body)) >= 1) AND (length(TRIM(BOTH FROM body)) <= 4000))),
 CHECK (((length(TRIM(BOTH FROM title)) >= 1) AND (length(TRIM(BOTH FROM title)) <= 160))),
 CHECK ((category = ANY (ARRAY['meeting'::text, 'reminder'::text, 'update'::text, 'urgent'::text]))),
 CHECK ((length(meeting_location) <= 300)),
 CHECK ((priority = ANY (ARRAY['normal'::text, 'important'::text, 'urgent'::text]))),
 FOREIGN KEY (business_id) REFERENCES public.businesses(id) ON DELETE CASCADE,
 PRIMARY KEY (id),
 UNIQUE (business_id, id)
);
alter table public.company_announcements enable row level security;
revoke all on public.company_announcements from anon,public,authenticated;

create table public.announcement_reads(
 business_id uuid not null, announcement_id uuid not null, user_id uuid not null, read_at timestamp with time zone not null default now(),
 FOREIGN KEY (business_id, announcement_id) REFERENCES public.company_announcements(business_id, id) ON DELETE CASCADE,
 FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
 PRIMARY KEY (announcement_id, user_id)
);
alter table public.announcement_reads enable row level security;
revoke all on public.announcement_reads from anon,public,authenticated;

create table public.assistant_conversations(
 id uuid not null default gen_random_uuid(), business_id uuid not null, actor uuid not null, title text not null, messages jsonb not null, created_at timestamp with time zone not null default now(), updated_at timestamp with time zone not null default now(), revision integer not null default 1,
 CHECK (((jsonb_typeof(messages) = 'array'::text) AND ((jsonb_array_length(messages) >= 1) AND (jsonb_array_length(messages) <= 40)) AND (octet_length((messages)::text) <= 120000))),
 CHECK (((length(title) >= 1) AND (length(title) <= 120))),
 FOREIGN KEY (actor) REFERENCES auth.users(id) ON DELETE CASCADE,
 FOREIGN KEY (business_id) REFERENCES public.businesses(id) ON DELETE CASCADE,
 PRIMARY KEY (id)
);
alter table public.assistant_conversations enable row level security;
revoke all on public.assistant_conversations from anon,public,authenticated;
grant select on public.assistant_conversations to authenticated;
create policy active_seat_read on public.assistant_conversations for select to authenticated using(pilot.manages(business_id) and actor=auth.uid());

create table public.checklist_templates(
 id uuid not null default gen_random_uuid(), business_id uuid not null, name text not null, items jsonb not null, created_at timestamp with time zone not null default now(),
 CHECK (((length(TRIM(BOTH FROM name)) >= 1) AND (length(TRIM(BOTH FROM name)) <= 120))),
 FOREIGN KEY (business_id) REFERENCES public.businesses(id),
 PRIMARY KEY (id),
 UNIQUE (business_id, id)
);
alter table public.checklist_templates enable row level security;
revoke all on public.checklist_templates from anon,public,authenticated;
grant select on public.checklist_templates to authenticated;
create policy active_seat_read on public.checklist_templates for select to authenticated using(pilot.manages(business_id));

create table public.job_checklists(
 id uuid not null default gen_random_uuid(), business_id uuid not null, job_id uuid not null, template_id uuid not null, name text not null, items jsonb not null, completed jsonb not null default '[]'::jsonb, status text not null default 'open'::text, notes text not null default ''::text, review_note text, submitted_by uuid, submitted_at timestamp with time zone, reviewed_by uuid, reviewed_at timestamp with time zone,
 CHECK ((status = ANY (ARRAY['open'::text, 'submitted'::text, 'approved'::text, 'rejected'::text]))),
 FOREIGN KEY (business_id, job_id) REFERENCES public.jobs(business_id, id) ON DELETE CASCADE,
 FOREIGN KEY (business_id, template_id) REFERENCES public.checklist_templates(business_id, id),
 PRIMARY KEY (id),
 UNIQUE (job_id, template_id)
);
alter table public.job_checklists enable row level security;
revoke all on public.job_checklists from anon,public,authenticated;
grant select on public.job_checklists to authenticated;
create policy active_seat_read on public.job_checklists for select to authenticated using(pilot.manages(business_id));

create table public.employee_timesheets(
 id uuid not null default gen_random_uuid(), business_id uuid not null, employee_id uuid not null, job_id uuid, started_at timestamp with time zone not null default now(), ended_at timestamp with time zone, notes text not null default ''::text, status text not null default 'open'::text, reviewed_by uuid, reviewed_at timestamp with time zone, review_note text,
 CHECK (((ended_at IS NULL) OR (ended_at >= started_at))),
 CHECK (((status = 'open'::text) = (ended_at IS NULL))),
 CHECK ((length(notes) <= 2000)),
 CHECK ((status = ANY (ARRAY['open'::text, 'submitted'::text, 'approved'::text, 'rejected'::text]))),
 FOREIGN KEY (business_id, employee_id) REFERENCES public.employees(business_id, id) ON DELETE RESTRICT,
 FOREIGN KEY (business_id, job_id) REFERENCES public.jobs(business_id, id) ON DELETE RESTRICT,
 PRIMARY KEY (id)
);
alter table public.employee_timesheets enable row level security;
revoke all on public.employee_timesheets from anon,public,authenticated;
grant select on public.employee_timesheets to authenticated;
create policy active_seat_read on public.employee_timesheets for select to authenticated using(pilot.manages(business_id));

create table public.leave_requests(
 id uuid not null default gen_random_uuid(), business_id uuid not null, employee_id uuid not null, requested_by uuid not null, start_date date not null, end_date date not null, leave_type text not null, note text not null default ''::text, status text not null default 'pending'::text, review_note text, reviewed_by uuid, reviewed_at timestamp with time zone, created_at timestamp with time zone not null default now(),
 CHECK (((end_date >= start_date) AND ((end_date - start_date) <= 365))),
 CHECK ((leave_type = ANY (ARRAY['annual'::text, 'sick'::text, 'family'::text, 'unpaid'::text, 'other'::text]))),
 CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text, 'withdrawn'::text]))),
 FOREIGN KEY (business_id, employee_id) REFERENCES public.employees(business_id, id),
 PRIMARY KEY (id)
);
alter table public.leave_requests enable row level security;
revoke all on public.leave_requests from anon,public,authenticated;
grant select on public.leave_requests to authenticated;
create policy active_seat_read on public.leave_requests for select to authenticated using(pilot.manages(business_id));

create table public.assistant_quote_saves(
 business_id uuid not null, request_id uuid not null, actor uuid not null, quote_id uuid not null, payload jsonb not null,
 FOREIGN KEY (business_id) REFERENCES public.businesses(id) ON DELETE CASCADE,
 PRIMARY KEY (business_id, request_id)
);
alter table public.assistant_quote_saves enable row level security;
revoke all on public.assistant_quote_saves from anon,public,authenticated;

create table public.quote_acceptances(
 id uuid not null default gen_random_uuid(), business_id uuid not null, quote_id uuid not null, signer_name text not null, signature_data text not null, quote_snapshot jsonb not null, consent_text text not null, recorded_by uuid not null, accepted_at timestamp with time zone not null default now(),
 FOREIGN KEY (business_id, quote_id) REFERENCES public.quotes(business_id, id) ON DELETE RESTRICT,
 PRIMARY KEY (id),
 UNIQUE (business_id, quote_id)
);
alter table public.quote_acceptances enable row level security;
revoke all on public.quote_acceptances from anon,public,authenticated;
create unique index pilot_one_running_shift on public.employee_timesheets(business_id,employee_id) where ended_at is null;

CREATE OR REPLACE FUNCTION public.workspace_dashboard_summary(p_business uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare member_role text; manager_access boolean; active_jobs bigint; customer_count bigint; received numeric:=0; outstanding numeric:=0; recent jsonb;
begin
 if auth.uid() is null or p_business is distinct from pilot.active_workspace() then raise exception 'Access denied';end if;
 select m.role into member_role from public.business_members m where m.business_id=p_business and m.user_id=auth.uid();
 if not found then raise exception 'Access denied';end if;
 manager_access:=member_role in ('owner','admin','manager') and pilot.manages(p_business);
 select count(*) into active_jobs from public.jobs j where j.business_id=p_business and j.status in ('scheduled','in-progress');
 select count(*) into customer_count from public.customers c where c.business_id=p_business;
 if manager_access then
  select coalesce(sum(greatest(0,coalesce(i.amount_paid,0))),0),coalesce(sum(greatest(0,coalesce(i.total,0)-coalesce(i.amount_paid,0))),0)
  into received,outstanding from public.invoices i where i.business_id=p_business and coalesce(lower(i.status),'') not in ('draft','cancelled','void');
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',j.id,'title',j.title,'status',j.status,'scheduled_date',j.scheduled_date,'estimated_hours',case when manager_access then j.estimated_hours else null end,'labor_rate',case when manager_access then j.labor_rate else null end) order by j.created_at desc nulls last,j.id),'[]'::jsonb)
 into recent from (select id,title,status,scheduled_date,estimated_hours,labor_rate,created_at from public.jobs where business_id=p_business order by created_at desc nulls last,id limit 5) j;
 return jsonb_build_object('jobs',active_jobs,'customers',customer_count,'revenue',received,'outstanding',outstanding,'recentJobs',recent);
end $function$;
revoke all on function public.workspace_dashboard_summary(uuid) from public,anon,authenticated;
grant execute on function public.workspace_dashboard_summary(uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.workspace_financial_summary(p_business uuid, p_from date DEFAULT NULL::date, p_to date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE result jsonb; cutoff_start timestamptz; cutoff_end timestamptz;
BEGIN
  IF NOT pilot.manages(p_business) THEN
    RAISE EXCEPTION 'Financial reports require manager access and an eligible plan' USING ERRCODE='42501';
  END IF;
  IF p_from IS NOT NULL AND p_to IS NOT NULL AND p_from > p_to THEN RAISE EXCEPTION 'Invalid reporting dates'; END IF;
  cutoff_start := p_from::timestamp AT TIME ZONE 'Africa/Johannesburg';
  cutoff_end := (p_to + 1)::timestamp AT TIME ZONE 'Africa/Johannesburg';
  WITH issued AS (
    SELECT i.id, i.total, i.amount_paid FROM public.invoices i
    WHERE i.business_id=p_business AND i.status NOT IN ('draft','void','cancelled')
    AND (cutoff_start IS NULL OR i.created_at>=cutoff_start) AND (cutoff_end IS NULL OR i.created_at<cutoff_end)
  ), inv AS (
    SELECT count(*) AS invoice_count, coalesce(sum(total),0) AS invoiced, coalesce(sum(amount_paid),0) AS received,
      coalesce(sum(greatest(total-amount_paid,0)),0) AS outstanding FROM issued
  ), quo AS (
    SELECT count(*) AS quote_count, coalesce(sum(total),0) AS quoted FROM public.quotes
    WHERE business_id=p_business AND (cutoff_start IS NULL OR created_at>=cutoff_start) AND (cutoff_end IS NULL OR created_at<cutoff_end)
  ), job AS (
    SELECT count(*) AS job_count, count(*) FILTER(WHERE status IN ('scheduled','in-progress')) AS active_jobs,
      count(*) FILTER(WHERE status='completed') AS completed_jobs, coalesce(sum(estimated_hours*labor_rate),0) AS estimated_revenue,
      coalesce(sum(material_cost),0) AS materials FROM public.jobs
    WHERE business_id=p_business AND (cutoff_start IS NULL OR created_at>=cutoff_start) AND (cutoff_end IS NULL OR created_at<cutoff_end)
  ), pay AS (
    SELECT count(*) AS payment_count, coalesce(sum(amount_change),0) AS recorded_payments FROM public.invoice_payment_history
    WHERE business_id=p_business AND (cutoff_start IS NULL OR recorded_at>=cutoff_start) AND (cutoff_end IS NULL OR recorded_at<cutoff_end)
  ), exp AS (
    SELECT count(*) AS expense_count, coalesce(sum(amount),0) AS expenses FROM public.expenses
    WHERE business_id=p_business AND (p_from IS NULL OR incurred_on>=p_from) AND (p_to IS NULL OR incurred_on<=p_to)
  ), journals AS (
    SELECT invoice_id, sum(amount_change) AS recorded FROM public.invoice_payment_history WHERE business_id=p_business GROUP BY invoice_id
  ), gaps AS (
    SELECT i.invoice_number, round(coalesce(i.amount_paid,0)-coalesce(j.recorded,0),2) AS difference
    FROM public.invoices i LEFT JOIN journals j ON i.id=j.invoice_id
    WHERE i.business_id=p_business AND i.status NOT IN ('draft','void','cancelled')
  ), recon AS (
    SELECT count(*) FILTER(WHERE difference<>0) AS affected_invoices,
      coalesce(sum(difference),0) AS reconciliation_net, coalesce(sum(abs(difference)),0) AS reconciliation_absolute
    FROM gaps
  )
  SELECT to_jsonb(inv)||to_jsonb(quo)||to_jsonb(job)||to_jsonb(pay)||to_jsonb(exp)||to_jsonb(recon) INTO result
  FROM inv,quo,job,pay,exp,recon;
  RETURN result;
END $function$;
revoke all on function public.workspace_financial_summary(uuid, date, date) from public,anon,authenticated;
grant execute on function public.workspace_financial_summary(uuid, date, date) to authenticated;

CREATE OR REPLACE FUNCTION public.workspace_monthly_analytics(p_business uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare first_month date:=(date_trunc('month',now() at time zone 'Africa/Johannesburg')-interval '5 months')::date; result jsonb;
begin
 if auth.uid() is null or not pilot.manages(p_business) then raise exception 'Access denied';end if;
 with months as (select (first_month+g*interval '1 month')::date m from generate_series(0,5) g),
 bounds as (select m,m::timestamp at time zone 'Africa/Johannesburg' lo,(m+interval '1 month') at time zone 'Africa/Johannesburg' hi from months),
 rows as (select m,
 (select coalesce(sum(i.total),0) from public.invoices i where i.business_id=p_business and i.created_at>=lo and i.created_at<hi and coalesce(lower(i.status),'') not in ('draft','cancelled','void')) invoices,
 (select coalesce(sum(i.amount_paid),0) from public.invoices i where i.business_id=p_business and i.created_at>=lo and i.created_at<hi and coalesce(lower(i.status),'') not in ('draft','cancelled','void')) paid,
 (select count(*) from public.jobs j where j.business_id=p_business and j.created_at>=lo and j.created_at<hi) jobs,
 (select count(*) from public.customers c where c.business_id=p_business and c.created_at>=lo and c.created_at<hi) customers,
 (select coalesce(sum(e.amount),0) from public.expenses e where e.business_id=p_business and e.incurred_on>=m and e.incurred_on<(m+interval '1 month')::date) expenses from bounds)
 select jsonb_agg(to_jsonb(rows) order by m) into result from rows;
 return result;
end $function$;
revoke all on function public.workspace_monthly_analytics(uuid) from public,anon,authenticated;
grant execute on function public.workspace_monthly_analytics(uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.employee_performance_summary(p_business uuid, p_start date, p_end date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb;
begin
 if auth.uid() is null or not pilot.manages(p_business) then raise exception 'Access denied';end if;
 if p_start is null or p_end is null or p_end<p_start or p_end-p_start>366 then raise exception 'Select up to one year';end if;
 select coalesce(jsonb_agg(to_jsonb(t) order by t.name,t.id),'[]'::jsonb) into result from (
 select e.id,e.name,e.active,count(j.id) as assigned,count(j.id) filter(where j.status='completed') as completed,count(j.id) filter(where j.status='completed' and j.approval_status='approved') as approved,count(j.id) filter(where j.status='cancelled') as cancelled,
 coalesce(sum(j.actual_hours) filter(where j.status='completed' and j.actual_hours>0),0) as recorded_hours,
 count(j.id) filter(where j.status='completed' and coalesce(j.actual_hours,0)<=0) as missing_hours
 from public.employees e left join public.jobs j on j.business_id=e.business_id and j.assigned_employee_id=e.id and j.scheduled_date between p_start and p_end where e.business_id=p_business group by e.id,e.name,e.active
 )t;
 return result;
end$function$;
revoke all on function public.employee_performance_summary(uuid, date, date) from public,anon,authenticated;
grant execute on function public.employee_performance_summary(uuid, date, date) to authenticated;

CREATE OR REPLACE FUNCTION public.import_workspace_customers(p_business uuid, p_rows jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare item jsonb; n text; em text; ph text; ad text; normalized_phone text; pos int:=0; inserted int:=0; skipped jsonb:='[]'::jsonb;
begin
 if auth.uid() is null or not pilot.manages(p_business) then raise exception 'Access denied';end if;
 if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 200 or octet_length(p_rows::text)>300000 then raise exception 'Import must contain 1 to 200 rows';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_business::text,2026120919));
 for item in select value from jsonb_array_elements(p_rows) loop
  pos:=pos+1;n:=trim(coalesce(item->>'name',''));em:=lower(trim(coalesce(item->>'email','')));ph:=trim(coalesce(item->>'phone',''));ad:=trim(coalesce(item->>'address',''));
  if jsonb_typeof(item)<>'object' or length(n) not between 1 and 150 or length(em)>254 or length(ph)>50 or length(ad)>500 or (em<>'' and em !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') then raise exception 'Invalid customer data in row %',pos;end if;
  normalized_phone:=regexp_replace(ph,'[^0-9]','','g');
  if normalized_phone like '27%' and length(normalized_phone)=11 then normalized_phone:='0'||substr(normalized_phone,3);end if;
  if ph<>'' and length(normalized_phone)<7 then raise exception 'Invalid phone in row %',pos;end if;
  if exists(select 1 from public.customers c where c.business_id=p_business and ((em<>'' and lower(trim(c.email))=em) or (normalized_phone<>'' and regexp_replace(regexp_replace(coalesce(c.phone,''),'[^0-9]','','g'),'^27([0-9]{9})$','0'||chr(92)||'1')=normalized_phone) or (em='' and normalized_phone='' and lower(trim(c.name))=lower(n)))) then skipped:=skipped||jsonb_build_array(pos);
  else insert into public.customers(business_id,user_id,name,email,phone,address,whatsapp_opt_in) values(p_business,auth.uid(),n,nullif(em,''),nullif(ph,''),nullif(ad,''),false);inserted:=inserted+1;end if;
 end loop;
 return jsonb_build_object('inserted',inserted,'skipped_rows',skipped);
end $function$;
revoke all on function public.import_workspace_customers(uuid, jsonb) from public,anon,authenticated;
grant execute on function public.import_workspace_customers(uuid, jsonb) to authenticated;

CREATE OR REPLACE FUNCTION public.create_checklist_template(p_business uuid, p_name text, p_items jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$declare id uuid;begin
 if not pilot.manages(p_business) then raise exception 'Access denied';end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 50 or exists(select 1 from jsonb_array_elements(p_items) x where jsonb_typeof(x)<>'string' or length(trim(x#>>'{}')) not between 1 and 200) then raise exception 'Invalid checklist items';end if;
 insert into public.checklist_templates(business_id,name,items) values(p_business,trim(p_name),p_items) returning checklist_templates.id into id;return id;
end$function$;
revoke all on function public.create_checklist_template(uuid, text, jsonb) from public,anon,authenticated;
grant execute on function public.create_checklist_template(uuid, text, jsonb) to authenticated;

CREATE OR REPLACE FUNCTION public.assign_checklist(p_business uuid, p_job uuid, p_template uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result_id uuid;
begin
 if not pilot.manages(p_business) then raise exception 'Access denied';end if;
 perform 1 from public.jobs j where j.id=p_job and j.business_id=p_business and j.status<>'completed' and coalesce(j.approval_status,'')<>'approved' for update;if not found then raise exception 'Open job required';end if;
 insert into public.job_checklists(business_id,job_id,template_id,name,items) select p_business,p_job,t.id,t.name,t.items from public.checklist_templates t where t.business_id=p_business and t.id=p_template returning job_checklists.id into result_id;
 if result_id is null then raise exception 'Template unavailable';end if;return result_id;
end$function$;
revoke all on function public.assign_checklist(uuid, uuid, uuid) from public,anon,authenticated;
grant execute on function public.assign_checklist(uuid, uuid, uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.review_checklist(p_business uuid, p_id uuid, p_approve boolean, p_note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$begin
 if not pilot.manages(p_business) or length(coalesce(p_note,''))>1000 or (not p_approve and length(trim(coalesce(p_note,'')))=0) then raise exception 'Access denied or review note required';end if;
 update public.job_checklists set status=case when p_approve then 'approved' else 'rejected' end,review_note=p_note,reviewed_by=auth.uid(),reviewed_at=now() where business_id=p_business and id=p_id and status='submitted' and submitted_by<>auth.uid();if not found then raise exception 'Submitted checklist from another user required';end if;perform pilot.audit(p_business,'checklist.reviewed',p_id::text);
end$function$;
revoke all on function public.review_checklist(uuid, uuid, boolean, text) from public,anon,authenticated;
grant execute on function public.review_checklist(uuid, uuid, boolean, text) to authenticated;

CREATE OR REPLACE FUNCTION public.submit_checklist(p_business uuid, p_id uuid, p_completed jsonb, p_notes text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$declare c public.job_checklists%rowtype;begin
 select * into c from public.job_checklists where business_id=p_business and id=p_id for update;
 if not found or not pilot.manages(p_business) or c.status not in ('open','rejected') then raise exception 'Checklist unavailable';end if;
 if p_completed is null or p_completed<>(select jsonb_agg(i order by i) from generate_series(0,jsonb_array_length(c.items)-1)i) or length(coalesce(p_notes,''))>2000 then raise exception 'Complete every checklist item';end if;
 update public.job_checklists set completed=p_completed,notes=coalesce(p_notes,''),status='submitted',submitted_by=auth.uid(),submitted_at=now(),review_note=null where id=p_id;perform pilot.audit(p_business,'checklist.submitted',p_id::text);
end$function$;
revoke all on function public.submit_checklist(uuid, uuid, jsonb, text) from public,anon,authenticated;
grant execute on function public.submit_checklist(uuid, uuid, jsonb, text) to authenticated;

CREATE OR REPLACE FUNCTION public.request_leave(p_business uuid, p_employee uuid, p_start date, p_end date, p_type text, p_note text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result_id uuid;
begin
 if not pilot.manages(p_business) or not exists(select 1 from public.employees e where e.business_id=p_business and e.id=p_employee and e.active) then raise exception 'Access denied';end if;
 if p_start is null or p_end is null or p_start<current_date-interval '365 days' or length(coalesce(p_note,''))>1000 then raise exception 'Invalid dates or note';end if;
 perform 1 from public.employees e where e.id=p_employee and e.business_id=p_business for update;
 if exists(select 1 from public.leave_requests r where r.business_id=p_business and r.employee_id=p_employee and r.status in ('pending','approved') and r.start_date<=p_end and r.end_date>=p_start) then raise exception 'Overlapping leave request';end if;
 insert into public.leave_requests(business_id,employee_id,requested_by,start_date,end_date,leave_type,note) values(p_business,p_employee,auth.uid(),p_start,p_end,p_type,coalesce(p_note,'')) returning leave_requests.id into result_id;return result_id;
end$function$;
revoke all on function public.request_leave(uuid, uuid, date, date, text, text) from public,anon,authenticated;
grant execute on function public.request_leave(uuid, uuid, date, date, text, text) to authenticated;

CREATE OR REPLACE FUNCTION public.review_leave(p_business uuid, p_id uuid, p_action text, p_note text DEFAULT ''::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$begin
 if p_action not in ('approved','rejected','withdrawn') or length(coalesce(p_note,''))>1000 then raise exception 'Invalid action';end if;
 if p_action='withdrawn' then update public.leave_requests set status=p_action where business_id=p_business and id=p_id and requested_by=auth.uid() and status='pending' and pilot.manages(p_business);
 else if not pilot.manages(p_business) then raise exception 'Access denied';end if;
 update public.leave_requests set status=p_action,review_note=p_note,reviewed_by=auth.uid(),reviewed_at=now() where business_id=p_business and id=p_id and status='pending' and requested_by<>auth.uid();end if;
 if not found then raise exception 'Request unavailable';end if;perform pilot.audit(p_business,'leave.'||p_action,p_id::text);
end$function$;
revoke all on function public.review_leave(uuid, uuid, text, text) from public,anon,authenticated;
grant execute on function public.review_leave(uuid, uuid, text, text) to authenticated;

CREATE OR REPLACE FUNCTION public.save_assistant_conversation(p_business uuid, p_id uuid, p_revision integer, p_title text, p_messages jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r public.assistant_conversations%rowtype;
begin
 if not pilot.manages(p_business) or not public.billing_feature_allowed(p_business,'enterprise') then raise exception 'Access denied';end if;
 if p_id is null or length(trim(coalesce(p_title,''))) not between 1 and 120 or jsonb_typeof(p_messages) is distinct from 'array' or jsonb_array_length(p_messages) not between 1 and 40 or octet_length(p_messages::text)>120000 then raise exception 'Invalid conversation';end if;
 if exists(select 1 from jsonb_array_elements(p_messages) m where jsonb_typeof(m) is distinct from 'object' or coalesce(m->>'role','') not in ('user','assistant') or jsonb_typeof(m->'text') is distinct from 'string' or length(m->>'text') not between 1 and 24000 or coalesce(m->>'source','') not in ('gemini','local','user') or (m - 'role' - 'text' - 'source')<>'{}'::jsonb) then raise exception 'Invalid message';end if;
 if p_revision=0 then
 perform 1 from public.businesses where id=p_business for update;
 if (select count(*) from public.assistant_conversations where business_id=p_business and actor=auth.uid())>=100 then raise exception 'History limit reached; delete an older conversation';end if;
 insert into public.assistant_conversations(id,business_id,actor,title,messages) values(p_id,p_business,auth.uid(),trim(p_title),p_messages) returning * into r;
 else update public.assistant_conversations set title=trim(p_title),messages=p_messages,revision=revision+1,updated_at=now() where id=p_id and business_id=p_business and actor=auth.uid() and revision=p_revision returning * into r;
 if not found then raise exception 'Conversation changed or unavailable; reload it';end if;end if;
 return jsonb_build_object('id',r.id,'revision',r.revision,'updated_at',r.updated_at);
end$function$;
revoke all on function public.save_assistant_conversation(uuid, uuid, integer, text, jsonb) from public,anon,authenticated;
grant execute on function public.save_assistant_conversation(uuid, uuid, integer, text, jsonb) to authenticated;

CREATE OR REPLACE FUNCTION public.delete_assistant_conversation(p_business uuid, p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$begin
 if not pilot.manages(p_business) then raise exception 'Access denied';end if;
 delete from public.assistant_conversations where id=p_id and business_id=p_business and actor=auth.uid();end$function$;
revoke all on function public.delete_assistant_conversation(uuid, uuid) from public,anon,authenticated;
grant execute on function public.delete_assistant_conversation(uuid, uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.assistant_financial_summary(p_business uuid, p_start date, p_end date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare billed numeric;expenses_total numeric;collected numeric;jobs_count int;outstanding numeric;out_count int;
begin
 if not pilot.manages(p_business) or not public.billing_feature_allowed(p_business,'enterprise') then raise exception 'Access denied';end if;
 if p_start is null or p_end is null or p_end<p_start or p_end-p_start>366 then raise exception 'Choose a valid period of up to one year';end if;
 select coalesce(sum(subtotal),0) into billed from public.invoices where business_id=p_business and coalesce(status,'') not in ('draft','cancelled','void') and created_at>=p_start::timestamp at time zone 'Africa/Johannesburg' and created_at<(p_end+1)::timestamp at time zone 'Africa/Johannesburg';
 select coalesce(sum(amount),0) into expenses_total from public.expenses where business_id=p_business and incurred_on between p_start and p_end;
 select coalesce(sum(amount_change),0) into collected from public.invoice_payment_history where business_id=p_business and recorded_at>=p_start::timestamp at time zone 'Africa/Johannesburg' and recorded_at<(p_end+1)::timestamp at time zone 'Africa/Johannesburg';
 select count(*) into jobs_count from public.jobs where business_id=p_business and status='completed' and scheduled_date between p_start and p_end;
 select coalesce(sum(greatest(0,coalesce(total,0)-coalesce(amount_paid,0))),0),count(*) into outstanding,out_count from public.invoices where business_id=p_business and coalesce(status,'') not in ('draft','cancelled','void') and coalesce(total,0)>coalesce(amount_paid,0);
 return jsonb_build_object('billed_ex_tax',billed,'expenses',expenses_total,'billed_less_expenses',billed-expenses_total,'payment_changes',collected,'scheduled_completed_jobs',jobs_count,'outstanding_all_time',outstanding,'outstanding_count',out_count);
end$function$;
revoke all on function public.assistant_financial_summary(uuid, date, date) from public,anon,authenticated;
grant execute on function public.assistant_financial_summary(uuid, date, date) to authenticated;

CREATE OR REPLACE FUNCTION public.assistant_save_quote(p_business uuid, p_request uuid, p_customer uuid, p_items jsonb, p_tax_rate numeric, p_notes text, p_valid_until date, p_currency text, p_confirm boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v jsonb;qty numeric;rate numeric;sub numeric:=0;tax numeric;items jsonb:='[]';q uuid;old public.assistant_quote_saves%rowtype;payload jsonb;cc text;num text;
begin
 if not pilot.manages(p_business) or not public.billing_feature_allowed(p_business,'enterprise') or p_confirm is distinct from true then raise exception 'Manager confirmation required';end if;
 if p_request is null or p_customer is null or p_tax_rate is null or p_tax_rate not between 0 and 100 or p_tax_rate<>round(p_tax_rate,2) or length(coalesce(p_notes,''))>10000 or jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 50 then raise exception 'Invalid quote';end if;
 select currency_code into cc from public.businesses where id=p_business for update;
 if cc is distinct from p_currency then raise exception 'Workspace currency changed; reload';end if;
 if not exists(select 1 from public.customers where id=p_customer and business_id=p_business) then raise exception 'Customer unavailable';end if;
 for v in select value from jsonb_array_elements(p_items) loop
 if jsonb_typeof(v) is distinct from 'object' or length(trim(coalesce(v->>'description',''))) not between 1 and 300 or coalesce(v->>'qty','') !~ '^[0-9]{1,6}(\.[0-9]{1,3})?$' or coalesce(v->>'rate','') !~ '^[0-9]{1,8}(\.[0-9]{1,2})?$' then raise exception 'Invalid line item';end if;
 qty:=(v->>'qty')::numeric;rate:=(v->>'rate')::numeric;if qty<=0 then raise exception 'Quantity must be positive';end if;
 sub:=sub+round(qty*rate,2);items:=items||jsonb_build_array(jsonb_build_object('description',trim(v->>'description'),'qty',qty,'rate',rate));
 end loop;
 tax:=round(sub*p_tax_rate/100,2);if sub+tax>100000000 then raise exception 'Quote amount exceeds limit';end if;
 payload:=jsonb_build_object('customer',p_customer,'items',items,'tax_rate',p_tax_rate,'notes',coalesce(p_notes,''),'valid_until',p_valid_until,'currency',cc);
 select * into old from public.assistant_quote_saves where business_id=p_business and request_id=p_request;
 if found then if old.actor<>auth.uid() or old.payload<>payload then raise exception 'Request ID already used';end if; q:=old.quote_id;if not exists(select 1 from public.quotes where id=q and business_id=p_business) then raise exception 'Previously saved quote was deleted';end if;
 else q:=gen_random_uuid();num:='Q-AI-'||replace(q::text,'-','');insert into public.quotes(id,user_id,business_id,customer_id,quote_number,line_items,subtotal,tax,total,status,notes,valid_until) values(q,auth.uid(),p_business,p_customer,num,items,sub,tax,sub+tax,'draft',coalesce(p_notes,''),p_valid_until);
 insert into public.assistant_quote_saves values(p_business,p_request,auth.uid(),q,payload);perform pilot.audit(p_business,'assistant.quote.saved',q::text);end if;
 return jsonb_build_object('id',q,'subtotal',sub,'tax',tax,'total',sub+tax,'status','draft');
end$function$;
revoke all on function public.assistant_save_quote(uuid, uuid, uuid, jsonb, numeric, text, date, text, boolean) from public,anon,authenticated;
grant execute on function public.assistant_save_quote(uuid, uuid, uuid, jsonb, numeric, text, date, text, boolean) to authenticated;

CREATE OR REPLACE FUNCTION public.assistant_schedule(p_business uuid, p_job uuid, p_employee uuid, p_date date, p_time text, p_hours numeric, p_commit boolean DEFAULT false, p_expected jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare j public.jobs%rowtype; snapshot jsonb; issues jsonb:='[]'; start_at timestamp;end_at timestamp;other record;os timestamp;oe timestamp;work_start time;work_end time;
begin
 if not pilot.manages(p_business) or not public.billing_feature_allowed(p_business,'enterprise') then raise exception 'Access denied';end if;
 if p_job is null or p_employee is null or p_date is null or p_time is null or p_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or p_hours is null or p_hours not between 0.25 and 12 or p_hours<>round(p_hours,2) then raise exception 'Invalid scheduling inputs';end if;
 if p_commit then perform pg_advisory_xact_lock(hashtextextended(p_business::text,20261207));end if;
 select * into j from public.jobs where id=p_job and business_id=p_business for update;
 if not found or coalesce(j.status,'') not in ('scheduled','in-progress') then raise exception 'Open job unavailable';end if;
 snapshot:=jsonb_build_object('employee',j.assigned_employee_id,'date',j.scheduled_date,'time',j.scheduled_time,'hours',j.estimated_hours,'status',j.status);
 select working_start,working_end into work_start,work_end from public.employees where id=p_employee and business_id=p_business and active;
 if not found then issues:=issues||jsonb_build_array('Employee is not active in this workspace');end if;
 start_at:=p_date+p_time::time;end_at:=start_at+make_interval(secs=>(p_hours*3600)::double precision);
 if start_at::time<work_start or end_at::date<>p_date or end_at::time>work_end then issues:=issues||jsonb_build_array('Outside employee working hours ('||work_start::text||'–'||work_end::text||')');end if;
 if exists(select 1 from public.leave_requests where business_id=p_business and employee_id=p_employee and status='approved' and start_date<=p_date and end_date>=p_date) then issues:=issues||jsonb_build_array('Employee has approved leave on this date');end if;
 for other in select id,title,scheduled_date,scheduled_time,estimated_hours from public.jobs where business_id=p_business and assigned_employee_id=p_employee and id<>p_job and coalesce(status,'') not in ('cancelled','completed') and scheduled_date between p_date-1 and p_date loop
 if other.scheduled_time is null or other.scheduled_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$' or coalesce(other.estimated_hours,0)<=0 or other.estimated_hours>24 then issues:=issues||jsonb_build_array('Cannot verify duration/time for existing job: '||other.title);
 else os:=other.scheduled_date+other.scheduled_time::time;oe:=os+make_interval(secs=>(other.estimated_hours*3600)::double precision);if os<end_at and oe>start_at then issues:=issues||jsonb_build_array('Overlapping job: '||other.title);end if;end if;
 end loop;
 if p_commit then
 if p_expected is distinct from snapshot then raise exception 'Job changed since preview; check again';end if;
 if jsonb_array_length(issues)>0 then raise exception 'Schedule conflict; check again';end if;
 update public.jobs set assigned_employee_id=p_employee,scheduled_date=p_date,scheduled_time=p_time,estimated_hours=p_hours where id=p_job and business_id=p_business;
 perform pilot.audit(p_business,'assistant.schedule.saved',p_job::text);
 end if;
 return jsonb_build_object('ok',jsonb_array_length(issues)=0,'issues',issues,'snapshot',snapshot,'start',start_at,'end',end_at,'saved',p_commit);
end$function$;
revoke all on function public.assistant_schedule(uuid, uuid, uuid, date, text, numeric, boolean, jsonb) from public,anon,authenticated;
grant execute on function public.assistant_schedule(uuid, uuid, uuid, date, text, numeric, boolean, jsonb) to authenticated;

CREATE OR REPLACE FUNCTION public.assistant_set_working_hours(p_business uuid, p_employee uuid, p_start time without time zone, p_end time without time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not pilot.manages(p_business) or not public.billing_feature_allowed(p_business,'enterprise') then raise exception 'Access denied';end if;
 if p_start is null or p_end is null or p_start>=p_end then raise exception 'Start must precede end';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_business::text,20261207));
 update public.employees set working_start=p_start,working_end=p_end where id=p_employee and business_id=p_business and active;
 if not found then raise exception 'Active employee unavailable';end if;
 perform pilot.audit(p_business,'assistant.hours.saved',p_employee::text);
end$function$;
revoke all on function public.assistant_set_working_hours(uuid, uuid, time without time zone, time without time zone) from public,anon,authenticated;
grant execute on function public.assistant_set_working_hours(uuid, uuid, time without time zone, time without time zone) to authenticated;

CREATE OR REPLACE FUNCTION public.assistant_suggest_employees(p_business uuid, p_job uuid, p_date date, p_time text, p_hours numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare e record; checked jsonb; results jsonb:='[]';
begin
 if not pilot.manages(p_business) or not public.billing_feature_allowed(p_business,'enterprise') then raise exception 'Access denied';end if;
 for e in select em.id,em.name,(select count(*) from public.jobs j where j.business_id=p_business and j.assigned_employee_id=em.id and j.scheduled_date=p_date and j.id<>p_job and coalesce(j.status,'') not in ('cancelled','completed')) as workload from public.employees em where em.business_id=p_business and em.active order by workload,em.name,em.id limit 100 loop
 checked:=public.assistant_schedule(p_business,p_job,e.id,p_date,p_time,p_hours,false,null);
 if (checked->>'ok')::boolean then results:=results||jsonb_build_array(jsonb_build_object('id',e.id,'name',e.name,'jobs',e.workload));end if;
 exit when jsonb_array_length(results)>=10;
 end loop;
 return results;
end$function$;
revoke all on function public.assistant_suggest_employees(uuid, uuid, date, text, numeric) from public,anon,authenticated;
grant execute on function public.assistant_suggest_employees(uuid, uuid, date, text, numeric) to authenticated;

CREATE OR REPLACE FUNCTION public.accept_quote_in_person(p_business uuid, p_quote uuid, p_signer text, p_signature text, p_expected jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare q public.quotes%rowtype; acceptance_id uuid;
begin
 if auth.uid() is null or not pilot.manages(p_business) then raise exception 'Access denied'; end if;
 if length(trim(coalesce(p_signer,''))) not between 2 and 120 or p_signature is null or length(p_signature)>250000 or p_signature !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' then raise exception 'Invalid signature'; end if;
 select * into q from public.quotes where business_id=p_business and id=p_quote for update;
 if not found or q.status not in ('draft','sent') then raise exception 'Quote unavailable or already finalized'; end if;
 if q.valid_until is not null and q.valid_until<current_date then raise exception 'Quote has expired'; end if;
 if to_jsonb(q) is distinct from p_expected then raise exception 'Quote changed; review the updated version and sign again'; end if;
 insert into public.quote_acceptances(business_id,quote_id,signer_name,signature_data,quote_snapshot,consent_text,recorded_by)
 values(p_business,p_quote,trim(p_signer),p_signature,to_jsonb(q),'I have reviewed and accept this quotation. My signature is captured in person.',auth.uid()) returning id into acceptance_id;
 update public.quotes set status='accepted' where business_id=p_business and id=p_quote;
 return acceptance_id;
end;
$function$;
revoke all on function public.accept_quote_in_person(uuid, uuid, text, text, jsonb) from public,anon,authenticated;
grant execute on function public.accept_quote_in_person(uuid, uuid, text, text, jsonb) to authenticated;

CREATE OR REPLACE FUNCTION public.clock_in_employee(p_business uuid, p_employee uuid, p_job uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result uuid;
begin
 if not (pilot.manages(p_business) and exists(select 1 from public.employees where id=p_employee and business_id=p_business and active)) then raise exception 'Access denied'; end if;
 if p_job is not null and not exists(select 1 from public.jobs j where j.business_id=p_business and j.id=p_job and (j.assigned_employee_id=p_employee or pilot.manages(p_business))) then raise exception 'Job unavailable'; end if;
 insert into public.employee_timesheets(business_id,employee_id,job_id) values(p_business,p_employee,p_job)
 on conflict(business_id,employee_id) where ended_at is null do nothing returning id into result;
 if result is null then raise exception 'Employee already clocked in'; end if;
 return result;
end;
$function$;
revoke all on function public.clock_in_employee(uuid, uuid, uuid) from public,anon,authenticated;
grant execute on function public.clock_in_employee(uuid, uuid, uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.clock_out_employee(p_business uuid, p_entry uuid, p_notes text DEFAULT ''::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or not pilot.manages(p_business) then raise exception 'Access denied'; end if;
 if length(coalesce(p_notes,''))>2000 then raise exception 'Notes too long'; end if;
 update public.employee_timesheets t set ended_at=now(),status='submitted',notes=coalesce(p_notes,'')
 where t.business_id=p_business and t.id=p_entry and t.status='open'
 and pilot.manages(t.business_id);
 if not found then raise exception 'Open timesheet not available'; end if;
end;
$function$;
revoke all on function public.clock_out_employee(uuid, uuid, text) from public,anon,authenticated;
grant execute on function public.clock_out_employee(uuid, uuid, text) to authenticated;

CREATE OR REPLACE FUNCTION public.review_timesheet(p_business uuid, p_entry uuid, p_approve boolean, p_note text DEFAULT ''::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or not pilot.manages(p_business) then raise exception 'Access denied'; end if;
 if p_approve is null or length(coalesce(p_note,''))>500 or (not p_approve and length(trim(coalesce(p_note,'')))=0) then raise exception 'Invalid review'; end if;
 update public.employee_timesheets set status=case when p_approve then 'approved' else 'rejected' end,reviewed_by=auth.uid(),reviewed_at=now(),review_note=coalesce(p_note,'')
 where business_id=p_business and id=p_entry and status='submitted';
 if not found then raise exception 'Timesheet already reviewed or unavailable'; end if;
end;
$function$;
revoke all on function public.review_timesheet(uuid, uuid, boolean, text) from public,anon,authenticated;
grant execute on function public.review_timesheet(uuid, uuid, boolean, text) to authenticated;

CREATE OR REPLACE FUNCTION public.announcement_inbox(p_business uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not pilot.manages(p_business) or auth.uid() is null or not pilot.manages(p_business) then raise exception 'Access denied';end if;
 return jsonb_build_object('unread',(select count(*) from public.company_announcements a where a.business_id=p_business and a.archived_at is null and not exists(select 1 from public.announcement_reads r where r.announcement_id=a.id and r.user_id=auth.uid())),
 'items',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (select a.id,a.title,a.body,a.category,a.priority,a.meeting_at,a.meeting_location,a.created_at,exists(select 1 from public.announcement_reads r where r.announcement_id=a.id and r.user_id=auth.uid()) as is_read,
 case when pilot.manages(p_business) then (select count(*) from public.announcement_reads r join public.business_members m on m.business_id=r.business_id and m.user_id=r.user_id where r.announcement_id=a.id) else null end as read_count
 from public.company_announcements a where a.business_id=p_business and a.archived_at is null order by a.created_at desc limit 100)x),'[]'::jsonb));
end $function$;
revoke all on function public.announcement_inbox(uuid) from public,anon,authenticated;
grant execute on function public.announcement_inbox(uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.publish_announcement(p_business uuid, p_title text, p_body text, p_category text, p_priority text, p_meeting_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_location text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result uuid;
begin
 if auth.uid() is null or not pilot.manages(p_business) then raise exception 'Access denied';end if;
 perform 1 from public.businesses where id=p_business for update;
 if (select count(*) from public.company_announcements where business_id=p_business and created_at>now()-interval '1 hour')>=20 then raise exception 'Hourly announcement limit reached';end if;
 if p_category='meeting' and p_meeting_at is null then raise exception 'Meeting date and time are required';end if;
 insert into public.company_announcements(business_id,title,body,category,priority,meeting_at,meeting_location,created_by)
 values(p_business,trim(p_title),trim(p_body),p_category,p_priority,p_meeting_at,nullif(trim(p_location),''),auth.uid()) returning id into result;
 insert into public.announcement_reads(business_id,announcement_id,user_id) values(p_business,result,auth.uid());
 return result;
end $function$;
revoke all on function public.publish_announcement(uuid, text, text, text, text, timestamp with time zone, text) from public,anon,authenticated;
grant execute on function public.publish_announcement(uuid, text, text, text, text, timestamp with time zone, text) to authenticated;

CREATE OR REPLACE FUNCTION public.archive_announcement(p_business uuid, p_announcement uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or not pilot.manages(p_business) then raise exception 'Access denied';end if;
 update public.company_announcements set archived_at=now() where business_id=p_business and id=p_announcement and archived_at is null;
 if not found then raise exception 'Announcement unavailable';end if;
end $function$;
revoke all on function public.archive_announcement(uuid, uuid) from public,anon,authenticated;
grant execute on function public.archive_announcement(uuid, uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.read_announcement(p_business uuid, p_announcement uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or not pilot.manages(p_business) or not exists(select 1 from public.company_announcements where business_id=p_business and id=p_announcement and archived_at is null) then raise exception 'Announcement unavailable';end if;
 insert into public.announcement_reads(business_id,announcement_id,user_id) values(p_business,p_announcement,auth.uid()) on conflict do nothing;
end $function$;
revoke all on function public.read_announcement(uuid, uuid) from public,anon,authenticated;
grant execute on function public.read_announcement(uuid, uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.export_workspace_section(p_business uuid, p_section text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb; total int; actor uuid:=auth.uid();
begin
 if not (pilot.manages(p_business) and exists(select 1 from public.business_members where business_id=p_business and user_id=auth.uid() and role in ('owner','admin'))) then raise exception 'Access denied';end if;
 if p_section='business' then
 select jsonb_build_array(to_jsonb(b)) into result from public.businesses b where id=p_business;
 elsif p_section=any(array['customers','employees','jobs','quotes','invoices','expenses','inventory_items','inventory_movements','employee_timesheets','company_announcements','invoice_payment_history','quote_acceptances']) then
 execute format('select count(*) from (select 1 from public.%I where business_id=$1 limit 5001)x',p_section) into total using p_business;
 if total>5000 then raise exception 'Section too large for self-service export; request a secure assisted export';end if;
 execute format('select coalesce(jsonb_agg(to_jsonb(x)),''[]''::jsonb) from (select * from public.%I where business_id=$1)x',p_section) into result using p_business;
 else raise exception 'Invalid export section';end if;
 if pg_column_size(result)>12000000 then raise exception 'Export section exceeds the safe download limit';end if;
 perform pilot.audit(p_business,'workspace.export',p_section);
 return result;
end $function$;
revoke all on function public.export_workspace_section(uuid, text) from public,anon,authenticated;
grant execute on function public.export_workspace_section(uuid, text) to authenticated;

CREATE OR REPLACE FUNCTION public.save_company_logo(p_business uuid, p_logo text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$begin
 if not pilot.manages(p_business) then raise exception 'Access denied';end if;
 if p_logo is not null and (length(p_logo)>180000 or p_logo !~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$') then raise exception 'Invalid company logo';end if;
 update public.businesses set logo_url=p_logo where id=p_business;
end$function$;
revoke all on function public.save_company_logo(uuid, text) from public,anon,authenticated;
grant execute on function public.save_company_logo(uuid, text) to authenticated;

-- Only the built-in assistant is enabled. No outside model calls or quota debits.
create function public.assistant_usage(p_business uuid) returns jsonb language sql stable set search_path='' as $$
select jsonb_build_object('used',0,'limit',0,'remaining',0,'next_release_at',null,'gemini_test',false,'gemini_pilot',false)
where pilot.manages(p_business);
$$;
revoke all on function public.assistant_usage(uuid) from public,anon;
grant execute on function public.assistant_usage(uuid) to authenticated;
notify pgrst,'reload schema';
