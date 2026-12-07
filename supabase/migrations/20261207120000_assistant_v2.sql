begin;
create table public.assistant_conversations(
 id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id) on delete cascade,actor uuid not null references auth.users(id) on delete cascade,
 title text not null check(length(title) between 1 and 120),messages jsonb not null check(jsonb_typeof(messages)='array' and jsonb_array_length(messages) between 1 and 40 and octet_length(messages::text)<=120000),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),revision integer not null default 1);
create index assistant_conversations_owner on public.assistant_conversations(business_id,actor,updated_at desc);
alter table public.assistant_conversations enable row level security;
revoke all on public.assistant_conversations from public,anon,authenticated;
grant select on public.assistant_conversations to authenticated;
create policy assistant_history_read on public.assistant_conversations for select to authenticated using(actor=auth.uid() and public.can_manage_business(business_id) and public.billing_feature_allowed(business_id,'enterprise'));
create function public.save_assistant_conversation(p_business uuid,p_id uuid,p_revision integer,p_title text,p_messages jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.assistant_conversations%rowtype;
begin
 if not public.can_manage_business(p_business) or not public.billing_feature_allowed(p_business,'enterprise') then raise exception 'Access denied';end if;
 if p_id is null or length(trim(coalesce(p_title,''))) not between 1 and 120 or jsonb_typeof(p_messages) is distinct from 'array' or jsonb_array_length(p_messages) not between 1 and 40 or octet_length(p_messages::text)>120000 then raise exception 'Invalid conversation';end if;
 if exists(select 1 from jsonb_array_elements(p_messages) m where jsonb_typeof(m) is distinct from 'object' or coalesce(m->>'role','') not in ('user','assistant') or jsonb_typeof(m->'text') is distinct from 'string' or length(m->>'text') not between 1 and 24000 or coalesce(m->>'source','') not in ('gemini','local','user') or (m - 'role' - 'text' - 'source')<>'{}'::jsonb) then raise exception 'Invalid message';end if;
 if p_revision=0 then
 perform 1 from public.businesses where id=p_business for update;
 if (select count(*) from public.assistant_conversations where business_id=p_business and actor=auth.uid())>=100 then raise exception 'History limit reached; delete an older conversation';end if;
 insert into public.assistant_conversations(id,business_id,actor,title,messages) values(p_id,p_business,auth.uid(),trim(p_title),p_messages) returning * into r;
 else update public.assistant_conversations set title=trim(p_title),messages=p_messages,revision=revision+1,updated_at=now() where id=p_id and business_id=p_business and actor=auth.uid() and revision=p_revision returning * into r;
 if not found then raise exception 'Conversation changed or unavailable; reload it';end if;end if;
 return jsonb_build_object('id',r.id,'revision',r.revision,'updated_at',r.updated_at);
end$$;
create function public.delete_assistant_conversation(p_business uuid,p_id uuid) returns void language plpgsql security definer set search_path='' as $$begin
 if not public.is_business_member(p_business) then raise exception 'Access denied';end if;
 delete from public.assistant_conversations where id=p_id and business_id=p_business and actor=auth.uid();end$$;
create function public.assistant_usage(p_business uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$declare n int;next_reset timestamptz;begin
 if not public.can_manage_business(p_business) or not public.billing_feature_allowed(p_business,'enterprise') then raise exception 'Access denied';end if;
 select count(*),min(created_at)+interval '24 hours' into n,next_reset from public.assistant_requests where business_id=p_business and created_at>now()-interval '24 hours';
 return jsonb_build_object('used',n,'limit',30,'remaining',greatest(0,30-n),'next_release_at',next_reset,'gemini_test',public.is_platform_admin());end$$;
create table public.assistant_quote_saves(business_id uuid not null references public.businesses(id) on delete cascade,request_id uuid not null,actor uuid not null,quote_id uuid not null,payload jsonb not null,primary key(business_id,request_id));
alter table public.assistant_quote_saves enable row level security;
revoke all on public.assistant_quote_saves from public,anon,authenticated;
create function public.assistant_save_quote(p_business uuid,p_request uuid,p_customer uuid,p_items jsonb,p_tax_rate numeric,p_notes text,p_valid_until date,p_currency text,p_confirm boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare v jsonb;qty numeric;rate numeric;sub numeric:=0;tax numeric;items jsonb:='[]';q uuid;old public.assistant_quote_saves%rowtype;payload jsonb;cc text;num text;
begin
 if not public.can_manage_business(p_business) or not public.billing_feature_allowed(p_business,'enterprise') or p_confirm is distinct from true then raise exception 'Manager confirmation required';end if;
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
 insert into public.assistant_quote_saves values(p_business,p_request,auth.uid(),q,payload);perform fieldhero_private.audit(p_business,'assistant.quote.saved',q::text);end if;
 return jsonb_build_object('id',q,'subtotal',sub,'tax',tax,'total',sub+tax,'status','draft');
end$$;
create function public.assistant_schedule(p_business uuid,p_job uuid,p_employee uuid,p_date date,p_time text,p_hours numeric,p_commit boolean default false,p_expected jsonb default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare j public.jobs%rowtype; snapshot jsonb; issues jsonb:='[]'; start_at timestamp;end_at timestamp;other record;os timestamp;oe timestamp;
begin
 if not public.can_manage_business(p_business) or not public.billing_feature_allowed(p_business,'enterprise') then raise exception 'Access denied';end if;
 if p_job is null or p_employee is null or p_date is null or p_time is null or p_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or p_hours is null or p_hours not between 0.25 and 12 or p_hours<>round(p_hours,2) then raise exception 'Invalid scheduling inputs';end if;
 if p_commit then perform pg_advisory_xact_lock(hashtextextended(p_business::text,20261207));end if;
 select * into j from public.jobs where id=p_job and business_id=p_business for update;
 if not found or coalesce(j.status,'') not in ('scheduled','in-progress') then raise exception 'Open job unavailable';end if;
 snapshot:=jsonb_build_object('employee',j.assigned_employee_id,'date',j.scheduled_date,'time',j.scheduled_time,'hours',j.estimated_hours,'status',j.status);
 if not exists(select 1 from public.employees where id=p_employee and business_id=p_business and active) then issues:=issues||jsonb_build_array('Employee is not active in this workspace');end if;
 start_at:=p_date+p_time::time;end_at:=start_at+make_interval(secs=>(p_hours*3600)::double precision);
 if start_at::time<time '08:00' or end_at::date<>p_date or end_at::time>time '17:00' then issues:=issues||jsonb_build_array('Outside assumed working hours (08:00–17:00)');end if;
 if exists(select 1 from public.leave_requests where business_id=p_business and employee_id=p_employee and status='approved' and start_date<=p_date and end_date>=p_date) then issues:=issues||jsonb_build_array('Employee has approved leave on this date');end if;
 for other in select id,title,scheduled_date,scheduled_time,estimated_hours from public.jobs where business_id=p_business and assigned_employee_id=p_employee and id<>p_job and coalesce(status,'') not in ('cancelled','completed') and scheduled_date between p_date-1 and p_date loop
 if other.scheduled_time is null or other.scheduled_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$' or coalesce(other.estimated_hours,0)<=0 or other.estimated_hours>24 then issues:=issues||jsonb_build_array('Cannot verify duration/time for existing job: '||other.title);
 else os:=other.scheduled_date+other.scheduled_time::time;oe:=os+make_interval(secs=>(other.estimated_hours*3600)::double precision);if os<end_at and oe>start_at then issues:=issues||jsonb_build_array('Overlapping job: '||other.title);end if;end if;
 end loop;
 if p_commit then
 if p_expected is distinct from snapshot then raise exception 'Job changed since preview; check again';end if;
 if jsonb_array_length(issues)>0 then raise exception 'Schedule conflict; check again';end if;
 update public.jobs set assigned_employee_id=p_employee,scheduled_date=p_date,scheduled_time=p_time,estimated_hours=p_hours where id=p_job and business_id=p_business;
 perform fieldhero_private.audit(p_business,'assistant.schedule.saved',p_job::text);
 end if;
 return jsonb_build_object('ok',jsonb_array_length(issues)=0,'issues',issues,'snapshot',snapshot,'start',start_at,'end',end_at,'saved',p_commit);
end$$;
create function public.assistant_financial_summary(p_business uuid,p_start date,p_end date) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare billed numeric;expenses_total numeric;collected numeric;jobs_count int;outstanding numeric;out_count int;
begin
 if not public.can_manage_business(p_business) or not public.billing_feature_allowed(p_business,'enterprise') then raise exception 'Access denied';end if;
 if p_start is null or p_end is null or p_end<p_start or p_end-p_start>366 then raise exception 'Choose a valid period of up to one year';end if;
 select coalesce(sum(subtotal),0) into billed from public.invoices where business_id=p_business and coalesce(status,'') not in ('draft','cancelled','void') and created_at>=p_start::timestamp at time zone 'Africa/Johannesburg' and created_at<(p_end+1)::timestamp at time zone 'Africa/Johannesburg';
 select coalesce(sum(amount),0) into expenses_total from public.expenses where business_id=p_business and incurred_on between p_start and p_end;
 select coalesce(sum(amount_change),0) into collected from public.invoice_payment_history where business_id=p_business and recorded_at>=p_start::timestamp at time zone 'Africa/Johannesburg' and recorded_at<(p_end+1)::timestamp at time zone 'Africa/Johannesburg';
 select count(*) into jobs_count from public.jobs where business_id=p_business and status='completed' and scheduled_date between p_start and p_end;
 select coalesce(sum(greatest(0,coalesce(total,0)-coalesce(amount_paid,0))),0),count(*) into outstanding,out_count from public.invoices where business_id=p_business and coalesce(status,'') not in ('draft','cancelled','void') and coalesce(total,0)>coalesce(amount_paid,0);
 return jsonb_build_object('billed_ex_tax',billed,'expenses',expenses_total,'billed_less_expenses',billed-expenses_total,'payment_changes',collected,'scheduled_completed_jobs',jobs_count,'outstanding_all_time',outstanding,'outstanding_count',out_count);
end$$;
do $$declare r record;begin for r in select p.oid::regprocedure fn from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and proname in ('save_assistant_conversation','delete_assistant_conversation','assistant_usage','assistant_save_quote','assistant_schedule','assistant_financial_summary') loop execute 'revoke all on function '||r.fn||' from public,anon,authenticated';execute 'grant execute on function '||r.fn||' to authenticated';end loop;end$$;
commit;