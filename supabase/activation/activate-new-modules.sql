-- FieldHero one-time activation bundle. Only for databases with the tenant foundation installed
-- and NONE of the eight December 4 module migrations installed.
-- If any are installed already, use the individual remaining migrations instead.
-- All statements run atomically. A failure rolls back this bundle.
begin;
do $$
begin
 if to_regclass('public.businesses') is null or to_regclass('public.business_members') is null or to_regprocedure('public.can_manage_business(uuid)') is null then raise exception 'Install and verify tenant foundation first'; end if;
 if to_regclass('public.expenses') is not null or to_regclass('public.invoice_payment_history') is not null or to_regclass('public.business_subscriptions') is not null or to_regclass('public.platform_admins') is not null or to_regclass('public.inventory_items') is not null or to_regclass('public.quote_acceptances') is not null or to_regclass('public.customer_portal_links') is not null or to_regclass('public.employee_timesheets') is not null or to_regclass('public.platform_support_notes') is not null or to_regclass('public.platform_workspace_activity') is not null then raise exception 'Existing module objects found. Apply only remaining individual migrations after checking history; do not use this bundle'; end if;
 if exists(select 1 from public.invoices where invoice_number like 'INV-Q-%' group by business_id,invoice_number having count(*)>1) then raise exception 'Duplicate converted invoice numbers exist; resolve without deleting financial records'; end if;
end;
$$;
-- 20261204000000_financial_release.sql
create unique index if not exists invoices_converted_quote_unique on public.invoices(business_id, invoice_number) where invoice_number like 'INV-Q-%';
alter table public.businesses add column if not exists bank_details text;
create table public.expenses (
 id uuid primary key default gen_random_uuid(), business_id uuid not null references public.businesses(id) on delete cascade,
 description text not null check(length(trim(description)) between 1 and 500),
 category text not null check(category in ('Fuel','Equipment','Materials','Salaries','Operating costs','Other')),
 amount numeric(14,2) not null check(amount > 0), incurred_on date not null default current_date,
 created_at timestamptz not null default now()
);
alter table public.expenses enable row level security;
create policy expenses_manage on public.expenses for all to authenticated using(public.can_manage_business(business_id)) with check(public.can_manage_business(business_id));
grant select,insert,update,delete on public.expenses to authenticated;
create index expenses_business_date on public.expenses(business_id,incurred_on);
create table public.invoice_payment_history (
 id uuid primary key default gen_random_uuid(), business_id uuid not null, invoice_id uuid not null,
 amount_change numeric not null, recorded_at timestamptz not null default now(), recorded_by uuid,
 foreign key(business_id,invoice_id) references public.invoices(business_id,id) on delete restrict
);
alter table public.invoice_payment_history enable row level security;
revoke all on public.invoice_payment_history from anon,authenticated;
grant select on public.invoice_payment_history to authenticated;
create policy payment_history_read on public.invoice_payment_history for select to authenticated using(public.can_manage_business(business_id));
create function public.record_invoice_payment_change() returns trigger language plpgsql security definer set search_path='' as $$
declare delta numeric;
begin
 if tg_op='INSERT' then delta:=coalesce(new.amount_paid,0); else delta:=coalesce(new.amount_paid,0)-coalesce(old.amount_paid,0); end if;
 if delta<>0 then insert into public.invoice_payment_history(business_id,invoice_id,amount_change,recorded_by) values(new.business_id,new.id,delta,auth.uid()); end if;
 return new;
end;
$$;
create trigger invoice_payment_history_trigger after insert or update of amount_paid on public.invoices for each row execute function public.record_invoice_payment_change();
create table public.business_subscriptions (
 business_id uuid primary key references public.businesses(id) on delete cascade,
 status text not null default 'inactive' check(status in ('inactive','trial','active','past_due','cancelled')),
 plan_code text, provider_reference text, period_end timestamptz
);
alter table public.business_subscriptions enable row level security;
revoke all on public.business_subscriptions from anon,authenticated;
grant select on public.business_subscriptions to authenticated;
create policy subscriptions_read on public.business_subscriptions for select to authenticated using(public.can_manage_business(business_id));
create table public.platform_admins(user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from anon,authenticated;
create function public.platform_statistics() returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.platform_admins where user_id=auth.uid()) then raise exception 'Access denied'; end if;
 return jsonb_build_object('businesses',(select count(*) from public.businesses),'users',(select count(*) from auth.users),'active_subscriptions',(select count(*) from public.business_subscriptions where status='active'));
end;
$$;
revoke all on function public.platform_statistics() from public;
grant execute on function public.platform_statistics() to authenticated;

-- 20261204010000_inventory.sql
create table public.inventory_items (
 id uuid primary key default gen_random_uuid(), business_id uuid not null references public.businesses(id) on delete cascade,
 name text not null check(length(trim(name)) between 1 and 160), sku text not null check(length(trim(sku)) between 1 and 80),
 supplier text not null default '', unit text not null default 'each', reorder_level numeric(14,3) not null default 0 check(reorder_level>=0),
 quantity numeric(14,3) not null default 0 check(quantity>=0), created_at timestamptz not null default now(),
 unique(business_id,sku),unique(business_id,id)
);
create table public.inventory_movements (
 id uuid primary key, business_id uuid not null, item_id uuid not null, job_id uuid,
 delta numeric(14,3) not null check(delta<>0), reason text not null check(length(trim(reason)) between 1 and 500),
 created_at timestamptz not null default now(), actor_id uuid not null,
 foreign key(business_id,item_id) references public.inventory_items(business_id,id) on delete restrict,
 foreign key(business_id,job_id) references public.jobs(business_id,id) on delete restrict
);
alter table public.inventory_items enable row level security;
alter table public.inventory_movements enable row level security;
revoke all on public.inventory_items,public.inventory_movements from anon,authenticated;
grant select on public.inventory_items,public.inventory_movements to authenticated;
grant insert(business_id,name,sku,supplier,unit,reorder_level) on public.inventory_items to authenticated;
grant update(name,sku,supplier,unit,reorder_level) on public.inventory_items to authenticated;
create policy inventory_read on public.inventory_items for select to authenticated using(public.can_manage_business(business_id));
create policy inventory_add on public.inventory_items for insert to authenticated with check(public.can_manage_business(business_id));
create policy inventory_edit on public.inventory_items for update to authenticated using(public.can_manage_business(business_id)) with check(public.can_manage_business(business_id));
create policy inventory_history on public.inventory_movements for select to authenticated using(public.can_manage_business(business_id));
create index inventory_movements_item on public.inventory_movements(business_id,item_id,created_at desc);
create function public.adjust_inventory(p_business uuid,p_item uuid,p_operation uuid,p_delta numeric,p_reason text,p_job uuid default null)
returns numeric language plpgsql security definer set search_path='' as $$
declare current_qty numeric; existing public.inventory_movements%rowtype;
begin
 if auth.uid() is null or not public.can_manage_business(p_business) then raise exception 'Access denied'; end if;
 if p_delta is null or p_delta=0 or abs(p_delta)>100000000 or p_delta<>round(p_delta,3) or length(trim(coalesce(p_reason,''))) not between 1 and 500 then raise exception 'Invalid movement'; end if;
 select quantity into current_qty from public.inventory_items where business_id=p_business and id=p_item for update;
 if not found then raise exception 'Item unavailable'; end if;
 select * into existing from public.inventory_movements where id=p_operation;
 if found then
  if existing.business_id=p_business and existing.item_id=p_item and existing.delta=p_delta and existing.actor_id=auth.uid() and existing.reason=p_reason and existing.job_id is not distinct from p_job then return current_qty; end if;
  raise exception 'Operation conflict';
 end if;
 if current_qty+p_delta<0 then raise exception 'Insufficient stock'; end if;
 insert into public.inventory_movements(id,business_id,item_id,job_id,delta,reason,actor_id) values(p_operation,p_business,p_item,p_job,p_delta,p_reason,auth.uid());
 update public.inventory_items set quantity=quantity+p_delta where business_id=p_business and id=p_item returning quantity into current_qty;
 return current_qty;
end;
$$;
revoke all on function public.adjust_inventory(uuid,uuid,uuid,numeric,text,uuid) from public;
grant execute on function public.adjust_inventory(uuid,uuid,uuid,numeric,text,uuid) to authenticated;

-- 20261204020000_quote_acceptance.sql
create table public.quote_acceptances (
 id uuid primary key default gen_random_uuid(), business_id uuid not null, quote_id uuid not null,
 signer_name text not null, signature_data text not null, quote_snapshot jsonb not null,
 consent_text text not null, recorded_by uuid not null, accepted_at timestamptz not null default now(),
 foreign key(business_id,quote_id) references public.quotes(business_id,id) on delete restrict,
 unique(business_id,quote_id)
);
alter table public.quote_acceptances enable row level security;
revoke all on public.quote_acceptances from anon,authenticated;
grant select on public.quote_acceptances to authenticated;
create policy quote_acceptances_read on public.quote_acceptances for select to authenticated using(public.can_manage_business(business_id));
create function public.accept_quote_in_person(p_business uuid,p_quote uuid,p_signer text,p_signature text,p_expected jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare q public.quotes%rowtype; acceptance_id uuid;
begin
 if auth.uid() is null or not public.can_manage_business(p_business) then raise exception 'Access denied'; end if;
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
$$;
revoke all on function public.accept_quote_in_person(uuid,uuid,text,text,jsonb) from public;
grant execute on function public.accept_quote_in_person(uuid,uuid,text,text,jsonb) to authenticated;

-- 20261204030000_customer_portal.sql
create table public.customer_portal_links (
 id uuid primary key default gen_random_uuid(), business_id uuid not null, customer_id uuid not null,
 token_hash text not null unique, expires_at timestamptz not null, revoked_at timestamptz, created_at timestamptz not null default now(),
 created_by uuid not null,
 foreign key(business_id,customer_id) references public.customers(business_id,id) on delete cascade
);
alter table public.customer_portal_links enable row level security;
revoke all on public.customer_portal_links from anon,authenticated;
create function public.create_customer_portal_link(p_business uuid,p_customer uuid,p_hash text)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if auth.uid() is null or not public.can_manage_business(p_business) then raise exception 'Access denied'; end if;
 if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then raise exception 'Invalid token digest'; end if;
 if not exists(select 1 from public.customers where business_id=p_business and id=p_customer) then raise exception 'Customer unavailable'; end if;
 insert into public.customer_portal_links(business_id,customer_id,token_hash,expires_at,created_by)
 values(p_business,p_customer,p_hash,now()+interval '7 days',auth.uid()) returning id into result;
 return result;
end;
$$;
create function public.list_customer_portal_links(p_business uuid)
returns table(id uuid,customer_id uuid,expires_at timestamptz,revoked_at timestamptz,created_at timestamptz)
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.can_manage_business(p_business) then raise exception 'Access denied'; end if;
 return query select l.id,l.customer_id,l.expires_at,l.revoked_at,l.created_at from public.customer_portal_links l where l.business_id=p_business order by l.created_at desc limit 200;
end;
$$;
create function public.revoke_customer_portal_link(p_business uuid,p_link uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.can_manage_business(p_business) then raise exception 'Access denied'; end if;
 update public.customer_portal_links set revoked_at=now() where id=p_link and business_id=p_business and revoked_at is null;
end;
$$;
create function public.customer_portal_view(p_hash text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare l public.customer_portal_links%rowtype;
begin
 if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then return null; end if;
 select * into l from public.customer_portal_links where token_hash=p_hash and revoked_at is null and expires_at>now();
 if not found then return null; end if;
 return jsonb_build_object(
 'business',(select jsonb_build_object('name',b.name,'currency',b.currency_code,'email',b.email,'phone',b.phone) from public.businesses b where b.id=l.business_id),
 'customer',(select c.name from public.customers c where c.business_id=l.business_id and c.id=l.customer_id),
 'quotes',coalesce((select jsonb_agg(to_jsonb(x)) from (select quote_number,status,total,valid_until,line_items,subtotal,tax from public.quotes where business_id=l.business_id and customer_id=l.customer_id and status in ('sent','accepted','declined') order by created_at desc limit 100)x),'[]'::jsonb),
 'invoices',coalesce((select jsonb_agg(to_jsonb(x)) from (select invoice_number,status,total,amount_paid,due_date,line_items,subtotal,tax from public.invoices where business_id=l.business_id and customer_id=l.customer_id order by created_at desc limit 100)x),'[]'::jsonb),
 'jobs',coalesce((select jsonb_agg(to_jsonb(x)) from (select title,status,scheduled_date,scheduled_time from public.jobs where business_id=l.business_id and customer_id=l.customer_id order by created_at desc limit 100)x),'[]'::jsonb));
end;
$$;
revoke all on function public.create_customer_portal_link(uuid,uuid,text),public.list_customer_portal_links(uuid),public.revoke_customer_portal_link(uuid,uuid),public.customer_portal_view(text) from public;
grant execute on function public.create_customer_portal_link(uuid,uuid,text),public.list_customer_portal_links(uuid),public.revoke_customer_portal_link(uuid,uuid) to authenticated;
grant execute on function public.customer_portal_view(text) to anon,authenticated;

-- 20261204040000_timesheets.sql
create table public.employee_timesheets(
 id uuid primary key default gen_random_uuid(), business_id uuid not null, employee_id uuid not null, job_id uuid,
 started_at timestamptz not null default now(), ended_at timestamptz, notes text not null default '',
 status text not null default 'open' check(status in ('open','submitted','approved','rejected')),
 reviewed_by uuid, reviewed_at timestamptz, review_note text,
 foreign key(business_id,employee_id) references public.employees(business_id,id) on delete restrict,
 foreign key(business_id,job_id) references public.jobs(business_id,id) on delete restrict,
 check(ended_at is null or ended_at>=started_at),check((status='open')=(ended_at is null)),check(length(notes)<=2000)
);
create unique index timesheet_one_open on public.employee_timesheets(business_id,employee_id) where ended_at is null;
create index timesheet_business_date on public.employee_timesheets(business_id,started_at desc);
alter table public.employee_timesheets enable row level security;
revoke all on public.employee_timesheets from anon,authenticated;
grant select on public.employee_timesheets to authenticated;
create function public.can_use_timesheet_employee(p_business uuid,p_employee uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.employees e where e.business_id=p_business and e.id=p_employee and e.active and (public.can_manage_business(p_business) or (e.auth_user_id=auth.uid() and public.is_business_member(p_business))));
$$;
revoke all on function public.can_use_timesheet_employee(uuid,uuid) from public;
grant execute on function public.can_use_timesheet_employee(uuid,uuid) to authenticated;
create policy timesheet_read on public.employee_timesheets for select to authenticated using(public.can_manage_business(business_id) or public.can_use_timesheet_employee(business_id,employee_id));
create function public.clock_in_employee(p_business uuid,p_employee uuid,p_job uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if not public.can_use_timesheet_employee(p_business,p_employee) then raise exception 'Access denied'; end if;
 if p_job is not null and not exists(select 1 from public.jobs j where j.business_id=p_business and j.id=p_job and (j.assigned_employee_id=p_employee or public.can_manage_business(p_business))) then raise exception 'Job unavailable'; end if;
 insert into public.employee_timesheets(business_id,employee_id,job_id) values(p_business,p_employee,p_job)
 on conflict(business_id,employee_id) where ended_at is null do nothing returning id into result;
 if result is null then raise exception 'Employee already clocked in'; end if;
 return result;
end;
$$;
create function public.clock_out_employee(p_business uuid,p_entry uuid,p_notes text default '')
returns void language plpgsql security definer set search_path='' as $$
begin
 if length(coalesce(p_notes,''))>2000 then raise exception 'Notes too long'; end if;
 update public.employee_timesheets t set ended_at=now(),status='submitted',notes=coalesce(p_notes,'')
 where t.business_id=p_business and t.id=p_entry and t.status='open' and public.can_use_timesheet_employee(t.business_id,t.employee_id);
 if not found then raise exception 'Open timesheet not available'; end if;
end;
$$;
create function public.review_timesheet(p_business uuid,p_entry uuid,p_approve boolean,p_note text default '')
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.can_manage_business(p_business) then raise exception 'Access denied'; end if;
 if p_approve is null or length(coalesce(p_note,''))>500 or (not p_approve and length(trim(coalesce(p_note,'')))=0) then raise exception 'Invalid review'; end if;
 update public.employee_timesheets set status=case when p_approve then 'approved' else 'rejected' end,reviewed_by=auth.uid(),reviewed_at=now(),review_note=coalesce(p_note,'')
 where business_id=p_business and id=p_entry and status='submitted';
 if not found then raise exception 'Timesheet already reviewed or unavailable'; end if;
end;
$$;
revoke all on function public.clock_in_employee(uuid,uuid,uuid),public.clock_out_employee(uuid,uuid,text),public.review_timesheet(uuid,uuid,boolean,text) from public;
grant execute on function public.clock_in_employee(uuid,uuid,uuid),public.clock_out_employee(uuid,uuid,text),public.review_timesheet(uuid,uuid,boolean,text) to authenticated;

-- 20261204050000_inventory_admin.sql
alter table public.inventory_items add column unit_cost numeric(14,2) not null default 0 check(unit_cost>=0);
alter table public.inventory_items add column archived_at timestamptz;
grant insert(unit_cost) on public.inventory_items to authenticated;
grant update(unit_cost) on public.inventory_items to authenticated;
create function public.archive_inventory_item(p_business uuid,p_item uuid,p_archive boolean)
returns void language plpgsql security definer set search_path='' as $$
declare qty numeric;
begin
 if auth.uid() is null or not public.can_manage_business(p_business) then raise exception 'Access denied'; end if;
 select quantity into qty from public.inventory_items where business_id=p_business and id=p_item for update;
 if not found then raise exception 'Item unavailable'; end if;
 if p_archive is null or (p_archive and qty<>0) then raise exception 'Only zero-stock items can be archived'; end if;
 update public.inventory_items set archived_at=case when p_archive then now() else null end where business_id=p_business and id=p_item;
end;
$$;
create function public.prevent_archived_stock_change() returns trigger language plpgsql set search_path='' as $$
begin
 if old.archived_at is not null and new.quantity is distinct from old.quantity then raise exception 'Restore archived item before recording stock'; end if;
 return new;
end;
$$;
create trigger prevent_archived_stock_change before update of quantity on public.inventory_items for each row execute function public.prevent_archived_stock_change();
revoke all on function public.archive_inventory_item(uuid,uuid,boolean) from public;
grant execute on function public.archive_inventory_item(uuid,uuid,boolean) to authenticated;
create function public.is_platform_admin() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.platform_admins where user_id=auth.uid());
$$;
create function public.platform_business_directory(p_search text default '',p_offset integer default 0)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if not public.is_platform_admin() then raise exception 'Access denied'; end if;
 if p_offset is null or p_offset<0 or p_offset>100000 or length(coalesce(p_search,''))>120 then raise exception 'Invalid filter'; end if;
 select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into result from (
 select b.id,b.name,b.currency_code,b.created_at,
 (select count(*) from public.business_members m where m.business_id=b.id) as members,
 coalesce(s.status,'inactive') as subscription_status,s.plan_code,s.period_end
 from public.businesses b left join public.business_subscriptions s on s.business_id=b.id
 where strpos(lower(b.name),lower(coalesce(p_search,'')))>0 or coalesce(p_search,'')=''
 order by b.created_at desc,b.id limit 50 offset p_offset
 )x;
 return result;
end;
$$;
create table public.platform_support_notes(
 id uuid primary key default gen_random_uuid(), business_id uuid not null references public.businesses(id) on delete restrict,
 actor_id uuid not null, note text not null check(length(trim(note)) between 1 and 1000), created_at timestamptz not null default now()
);
alter table public.platform_support_notes enable row level security;
revoke all on public.platform_support_notes from anon,authenticated;
create function public.add_platform_support_note(p_business uuid,p_note text)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if not public.is_platform_admin() then raise exception 'Access denied'; end if;
 if length(trim(coalesce(p_note,''))) not between 1 and 1000 then raise exception 'Invalid note'; end if;
 insert into public.platform_support_notes(business_id,actor_id,note) values(p_business,auth.uid(),trim(p_note)) returning id into result;
 return result;
end;
$$;
create function public.list_platform_support_notes(p_business uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not public.is_platform_admin() then raise exception 'Access denied'; end if;
 return coalesce((select jsonb_agg(to_jsonb(x)) from (select id,note,created_at,actor_id from public.platform_support_notes where business_id=p_business order by created_at desc limit 100)x),'[]'::jsonb);
end;
$$;
revoke all on function public.is_platform_admin(),public.platform_business_directory(text,integer),public.add_platform_support_note(uuid,text),public.list_platform_support_notes(uuid) from public;
grant execute on function public.is_platform_admin(),public.platform_business_directory(text,integer),public.add_platform_support_note(uuid,text),public.list_platform_support_notes(uuid) to authenticated;

-- 20261204060000_portal_timesheet_hardening.sql
-- Only the original random secret, never the stored hash, can be used by a portal visitor.
create function public.customer_portal_view_token(p_token text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' then return null; end if;
 return public.customer_portal_view(pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_token,'UTF8')),'hex'));
end;
$$;
revoke all on function public.customer_portal_view(text) from anon,authenticated,public;
revoke all on function public.customer_portal_view_token(text) from public;
grant execute on function public.customer_portal_view_token(text) to anon,authenticated;
-- A manager can close a stranded entry even when an employee has been deactivated.
create or replace function public.clock_out_employee(p_business uuid,p_entry uuid,p_notes text default '')
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Access denied'; end if;
 if length(coalesce(p_notes,''))>2000 then raise exception 'Notes too long'; end if;
 update public.employee_timesheets t set ended_at=now(),status='submitted',notes=coalesce(p_notes,'')
 where t.business_id=p_business and t.id=p_entry and t.status='open'
 and (public.can_manage_business(t.business_id) or public.can_use_timesheet_employee(t.business_id,t.employee_id));
 if not found then raise exception 'Open timesheet not available'; end if;
end;
$$;

-- 20261204070000_platform_usage.sql
create table public.platform_workspace_activity (
 business_id uuid not null references public.businesses(id) on delete cascade,
 activity_day date not null,
 last_seen_at timestamptz not null default now(),
 primary key(business_id,activity_day)
);
alter table public.platform_workspace_activity enable row level security;
revoke all on public.platform_workspace_activity from anon,authenticated;
create index platform_workspace_activity_day_idx on public.platform_workspace_activity(activity_day);
create function public.record_workspace_activity()
returns void language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
 if auth.uid() is null then return; end if;
 select business_id into target from public.business_members where user_id=auth.uid() order by created_at,business_id limit 1;
 if target is null then return; end if;
 insert into public.platform_workspace_activity(business_id,activity_day,last_seen_at)
 values(target,(now() at time zone 'UTC')::date,now())
 on conflict(business_id,activity_day) do update set last_seen_at=excluded.last_seen_at
 where public.platform_workspace_activity.last_seen_at < now()-interval '15 minutes';
end;
$$;
create function public.platform_usage_summary()
returns jsonb language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'UTC')::date;
begin
 if not public.is_platform_admin() then raise exception 'Access denied'; end if;
 return jsonb_build_object(
 'registered_businesses',(select count(*) from public.businesses),
 'new_businesses_30d',(select count(*) from public.businesses where created_at>=now()-interval '30 days'),
 'active_today',(select count(*) from public.platform_workspace_activity where activity_day=today),
 'active_7d',(select count(distinct business_id) from public.platform_workspace_activity where activity_day between today-6 and today),
 'active_30d',(select count(distinct business_id) from public.platform_workspace_activity where activity_day between today-29 and today),
 'active_previous_30d',(select count(distinct business_id) from public.platform_workspace_activity where activity_day between today-59 and today-30),
 'tracked_since',(select min(activity_day) from public.platform_workspace_activity),
 'customers',(select count(*) from public.customers),
 'jobs',(select count(*) from public.jobs),
 'invoices',(select count(*) from public.invoices),
 'quotes',(select count(*) from public.quotes),
 'inventory_items',(select count(*) from public.inventory_items where archived_at is null),
 'timesheets',(select count(*) from public.employee_timesheets),
 'portal_links',(select count(*) from public.customer_portal_links where revoked_at is null and expires_at>now()),
 'subscription_breakdown',coalesce((select jsonb_agg(to_jsonb(x)) from (select coalesce(s.status,'inactive') as status,count(*) as total from public.businesses b left join public.business_subscriptions s on s.business_id=b.id group by coalesce(s.status,'inactive')) x),'[]'::jsonb),
 'daily',coalesce((select jsonb_agg(jsonb_build_object('day',d.day,'active',coalesce(a.total,0),'new',coalesce(n.total,0)) order by d.day) from
 (select today-i as day from generate_series(0,29) i) d
 left join (select activity_day,count(*) as total from public.platform_workspace_activity where activity_day>=today-29 group by activity_day) a on a.activity_day=d.day
 left join (select (created_at at time zone 'UTC')::date as day,count(*) as total from public.businesses where created_at>=(today-29)::timestamp at time zone 'UTC' group by 1) n on n.day=d.day),'[]'::jsonb)
 );
end;
$$;
create function public.platform_business_usage(p_business uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not public.is_platform_admin() then raise exception 'Access denied'; end if;
 if not exists(select 1 from public.businesses where id=p_business) then raise exception 'Business unavailable'; end if;
 return jsonb_build_object(
 'last_seen',(select max(last_seen_at) from public.platform_workspace_activity where business_id=p_business),
 'active_days_30d',(select count(*) from public.platform_workspace_activity where business_id=p_business and activity_day between (now() at time zone 'UTC')::date-29 and (now() at time zone 'UTC')::date),
 'customers',(select count(*) from public.customers where business_id=p_business),
 'jobs',(select count(*) from public.jobs where business_id=p_business),
 'quotes',(select count(*) from public.quotes where business_id=p_business),
 'invoices',(select count(*) from public.invoices where business_id=p_business),
 'employees',(select count(*) from public.employees where business_id=p_business and active),
 'inventory_items',(select count(*) from public.inventory_items where business_id=p_business and archived_at is null),
 'timesheets',(select count(*) from public.employee_timesheets where business_id=p_business));
end;
$$;
revoke all on function public.record_workspace_activity(),public.platform_usage_summary(),public.platform_business_usage(uuid) from public,anon;
grant execute on function public.record_workspace_activity(),public.platform_usage_summary(),public.platform_business_usage(uuid) to authenticated;
commit;
