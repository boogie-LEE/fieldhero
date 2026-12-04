begin;
-- Device subscription secrets and the application signing key are never exposed to clients.
create table public.announcement_push_keys (
 id integer primary key check(id=1), public_key text not null, private_key text not null
);
create table public.announcement_push_devices (
 endpoint text primary key check(length(endpoint)<=2048),
 business_id uuid not null,user_id uuid not null,
 p256dh text not null,auth_secret text not null,created_at timestamptz not null default now(),
 foreign key(business_id,user_id) references public.business_members(business_id,user_id) on delete cascade
);
create index announcement_push_devices_business on public.announcement_push_devices(business_id);
create table public.announcement_push_dispatches (
 announcement_id uuid primary key references public.company_announcements(id) on delete cascade,
 claimed_at timestamptz not null default now()
);
alter table public.announcement_push_keys enable row level security;
alter table public.announcement_push_devices enable row level security;
alter table public.announcement_push_dispatches enable row level security;
revoke all on public.announcement_push_keys,public.announcement_push_devices,public.announcement_push_dispatches from public,anon,authenticated;
grant select,insert on public.announcement_push_keys to service_role;
grant select,insert,update,delete on public.announcement_push_devices to service_role;
grant select,insert on public.announcement_push_dispatches to service_role;
create function public.claim_announcement_push(p_user uuid,p_business uuid,p_announcement uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.business_members where business_id=p_business and user_id=p_user and role in ('owner','admin','manager')) then raise exception 'Access denied';end if;
 if not exists(select 1 from public.company_announcements where id=p_announcement and business_id=p_business and archived_at is null and created_at>now()-interval '10 minutes') then raise exception 'Announcement unavailable';end if;
 insert into public.announcement_push_dispatches(announcement_id) values(p_announcement) on conflict do nothing;
 return found;
end $$;
revoke all on function public.claim_announcement_push(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.claim_announcement_push(uuid,uuid,uuid) to service_role;
commit;