begin;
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
commit;
