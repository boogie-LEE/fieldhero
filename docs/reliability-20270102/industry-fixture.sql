-- Disposable industry stock database. No hosted connections or real seats.
do $$begin if current_database()<>'fh_industry' then raise exception 'Disposable database required';end if;
 if not exists(select from pg_roles where rolname='anon') then create role anon nologin;end if;
 if not exists(select from pg_roles where rolname='authenticated') then create role authenticated nologin;end if;
end$$;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to anon,authenticated;
create schema pilot;
create table public.businesses(id uuid primary key,industry text not null default 'service',tax_rate numeric default 0,constraint businesses_industry_check check(industry in ('service','club','poultry')));
create table public.business_members(business_id uuid,user_id uuid,role text);
create table public.employees(id uuid primary key default gen_random_uuid(),business_id uuid,name text,active boolean,hourly_rate numeric);
create table public.jobs(id uuid primary key default gen_random_uuid(),business_id uuid,title text,scheduled_date date,scheduled_time time);
create table public.expenses(business_id uuid,amount numeric);
create table public.invoices(business_id uuid,total numeric,amount_paid numeric,status text);
create table pilot.seats(n integer primary key,uid uuid,bid uuid,enabled boolean);
create table pilot.cohort(singleton boolean primary key,opens timestamptz);
insert into pilot.cohort values(true,now()-interval '1 day');
insert into pilot.seats select n,('11000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,('22000000-0000-0000-0000-'||lpad(n::text,12,'0'))::uuid,true from generate_series(1,20) s(n);
insert into public.businesses(id,industry) select bid,case when n=1 then 'club' when n=2 then 'poultry' else 'service' end from pilot.seats;
insert into public.business_members select bid,uid,'owner' from pilot.seats;
insert into public.jobs(business_id,title,scheduled_date,scheduled_time) select bid,'Fictional sample event',current_date+2,'20:00'::time from pilot.seats;
insert into public.employees(id,business_id,name,active,hourly_rate) values
('33000000-0000-0000-0000-000000000001','22000000-0000-0000-0000-000000000001','Fictional club stock worker',true,50),
('33000000-0000-0000-0000-000000000002','22000000-0000-0000-0000-000000000002','Fictional poultry stock worker',true,50);
create function pilot.active_workspace() returns uuid language sql stable security definer set search_path='' as $$
select s.bid from pilot.seats s cross join pilot.cohort w where s.uid=auth.uid() and s.enabled and now()>=w.opens and now()<w.opens+interval '480 hours'
$$;
