
create table fieldhero_private.whatsapp_workspaces(business_id uuid primary key references public.businesses(id) on delete cascade,enabled boolean not null default false);
create table fieldhero_private.whatsapp_outbox(id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id) on delete cascade,customer_id uuid not null,source_id uuid not null,kind text not null check(kind in ('appointment','job_completed','invoice_issued','invoice_overdue')),event_key text not null,state text not null default 'queued' check(state in ('queued','processing','accepted','review','cancelled')),created_at timestamptz not null default now(),updated_at timestamptz not null default now(),provider_id text,unique(business_id,kind,source_id,event_key),foreign key(business_id,customer_id) references public.customers(business_id,id) on delete cascade);
alter table fieldhero_private.whatsapp_workspaces enable row level security;
alter table fieldhero_private.whatsapp_outbox enable row level security;
revoke all on fieldhero_private.whatsapp_workspaces,fieldhero_private.whatsapp_outbox from public,anon,authenticated;
create index whatsapp_outbox_queue on fieldhero_private.whatsapp_outbox(business_id,state,created_at);
create or replace function fieldhero_private.queue_whatsapp(p_business uuid,p_customer uuid,p_source uuid,p_kind text,p_key text) returns void language sql security definer set search_path='' as $$
 insert into fieldhero_private.whatsapp_outbox(business_id,customer_id,source_id,kind,event_key)
 select p_business,p_customer,p_source,p_kind,p_key
 where exists(select 1 from fieldhero_private.whatsapp_workspaces where business_id=p_business and enabled)
 and exists(select 1 from public.customers where business_id=p_business and id=p_customer and whatsapp_opt_in and nullif(trim(phone),'') is not null)
 on conflict(business_id,kind,source_id,event_key) do nothing
$$;
create or replace function fieldhero_private.whatsapp_job_event() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.customer_id is null then return new;end if;
 if new.status='scheduled' and new.scheduled_date is not null and nullif(new.scheduled_time,'') is not null then
 perform fieldhero_private.queue_whatsapp(new.business_id,new.customer_id,new.id,'appointment',new.scheduled_date::text||'T'||new.scheduled_time);end if;
 if new.status='completed' and (tg_op='INSERT' or old.status is distinct from new.status) then perform fieldhero_private.queue_whatsapp(new.business_id,new.customer_id,new.id,'job_completed','completed');end if;
 return new;
end$$;
create trigger whatsapp_job_event after insert or update of status,scheduled_date,scheduled_time,customer_id on public.jobs for each row execute function fieldhero_private.whatsapp_job_event();
create or replace function fieldhero_private.whatsapp_invoice_event() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.customer_id is not null and new.status not in ('draft','cancelled','void') and new.total>coalesce(new.amount_paid,0) and (tg_op='INSERT' or old.status='draft') then perform fieldhero_private.queue_whatsapp(new.business_id,new.customer_id,new.id,'invoice_issued','issued');end if;
 return new;
end$$;
create trigger whatsapp_invoice_event after insert or update of status on public.invoices for each row execute function fieldhero_private.whatsapp_invoice_event();
create or replace function public.whatsapp_queue_status(p_business uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.can_manage_business(p_business) then raise exception 'Access denied';end if;
 return jsonb_build_object('enabled',exists(select 1 from fieldhero_private.whatsapp_workspaces where business_id=p_business and enabled),'items',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (select id,kind,state,created_at,updated_at from fieldhero_private.whatsapp_outbox where business_id=p_business order by created_at desc limit 100)x),'[]'::jsonb));
end$$;
create or replace function public.whatsapp_worker_claim(p_business uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare q fieldhero_private.whatsapp_outbox%rowtype; c public.customers%rowtype; j public.jobs%rowtype; i public.invoices%rowtype; b text; args jsonb; today date:=(now() at time zone 'Africa/Johannesburg')::date;
begin
 if not exists(select 1 from fieldhero_private.whatsapp_workspaces where business_id=p_business and enabled) or not fieldhero_private.has_feature(p_business,'core') then return null;end if;
 -- Stale uncertain sends require manual reconciliation; do not retry automatically.
 update fieldhero_private.whatsapp_outbox set state='review',updated_at=now() where business_id=p_business and state='processing' and updated_at<now()-interval '10 minutes';
 insert into fieldhero_private.whatsapp_outbox(business_id,customer_id,source_id,kind,event_key)
 select i.business_id,i.customer_id,i.id,'invoice_overdue',i.due_date::text from public.invoices i join public.customers c on c.business_id=i.business_id and c.id=i.customer_id
 where i.business_id=p_business and i.due_date<today and i.due_date>=today-7 and i.status not in ('draft','cancelled','void') and i.total>coalesce(i.amount_paid,0) and c.whatsapp_opt_in and nullif(trim(c.phone),'') is not null
 on conflict(business_id,kind,source_id,event_key) do nothing;
 for q in select * from fieldhero_private.whatsapp_outbox where business_id=p_business and state='queued' order by created_at for update skip locked limit 20 loop
 select * into c from public.customers where business_id=p_business and id=q.customer_id;
 args:=null;
 if c.whatsapp_opt_in and nullif(trim(c.phone),'') is not null and q.created_at>now()-interval '24 hours' then
 select name into b from public.businesses where id=p_business;
 if q.kind in ('appointment','job_completed') then
 select * into j from public.jobs where business_id=p_business and id=q.source_id and customer_id=q.customer_id;
 if q.kind='appointment' and j.status='scheduled' and j.scheduled_date>=today and q.event_key=j.scheduled_date::text||'T'||j.scheduled_time then args:=jsonb_build_array(b,j.title,j.scheduled_date::text,j.scheduled_time);end if;
 if q.kind='job_completed' and j.status='completed' then args:=jsonb_build_array(b,j.title);end if;
 else
 select * into i from public.invoices where business_id=p_business and id=q.source_id and customer_id=q.customer_id;
 if i.status not in ('draft','cancelled','void') and i.total>coalesce(i.amount_paid,0) and (q.kind='invoice_issued' or (i.due_date<today and q.event_key=i.due_date::text)) then args:=jsonb_build_array(b,coalesce(i.invoice_number,i.id::text));end if;
 end if;
 end if;
 if args is null then update fieldhero_private.whatsapp_outbox set state='cancelled',updated_at=now() where id=q.id;continue;end if;
 update fieldhero_private.whatsapp_outbox set state='processing',updated_at=now() where id=q.id;
 return jsonb_build_object('id',q.id,'kind',q.kind,'phone',c.phone,'parameters',args);
 end loop;return null;
end$$;
create or replace function public.whatsapp_worker_finish(p_business uuid,p_id uuid,p_state text,p_provider_id text default null) returns void language plpgsql security definer set search_path='' as $$
begin if p_state not in ('accepted','review') then raise exception 'Invalid outcome';end if;
 update fieldhero_private.whatsapp_outbox set state=p_state,provider_id=left(p_provider_id,200),updated_at=now() where business_id=p_business and id=p_id and state='processing';
end$$;
revoke all on function fieldhero_private.queue_whatsapp(uuid,uuid,uuid,text,text),fieldhero_private.whatsapp_job_event(),fieldhero_private.whatsapp_invoice_event(),public.whatsapp_queue_status(uuid),public.whatsapp_worker_claim(uuid),public.whatsapp_worker_finish(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.whatsapp_queue_status(uuid) to authenticated;
grant execute on function public.whatsapp_worker_claim(uuid),public.whatsapp_worker_finish(uuid,uuid,text,text) to service_role;
