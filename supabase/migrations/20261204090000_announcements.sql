begin;
create table public.company_announcements (
 id uuid primary key default gen_random_uuid(), business_id uuid not null references public.businesses(id) on delete cascade,
 title text not null check(length(trim(title)) between 1 and 160),
 body text not null check(length(trim(body)) between 1 and 4000),
 category text not null check(category in ('meeting','reminder','update','urgent')),
 priority text not null default 'normal' check(priority in ('normal','important','urgent')),
 meeting_at timestamptz, meeting_location text check(length(meeting_location)<=300),
 created_by uuid not null, created_at timestamptz not null default now(), archived_at timestamptz,
 unique(business_id,id)
);
create index company_announcements_business_date on public.company_announcements(business_id,created_at desc) where archived_at is null;
create table public.announcement_reads (
 business_id uuid not null, announcement_id uuid not null,user_id uuid not null references auth.users(id) on delete cascade,read_at timestamptz not null default now(),
 primary key(announcement_id,user_id),
 foreign key(business_id,announcement_id) references public.company_announcements(business_id,id) on delete cascade
);
alter table public.company_announcements enable row level security;
alter table public.announcement_reads enable row level security;
revoke all on public.company_announcements,public.announcement_reads from public,anon,authenticated;
grant select on public.company_announcements,public.announcement_reads to authenticated;
create policy announcement_read on public.company_announcements for select to authenticated using(public.is_business_member(business_id) and (archived_at is null or public.can_manage_business(business_id)));
create policy receipt_read on public.announcement_reads for select to authenticated using(public.is_business_member(business_id) and (user_id=auth.uid() or public.can_manage_business(business_id)));
create function public.publish_announcement(p_business uuid,p_title text,p_body text,p_category text,p_priority text,p_meeting_at timestamptz default null,p_location text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if auth.uid() is null or not public.can_manage_business(p_business) then raise exception 'Access denied';end if;
 perform 1 from public.businesses where id=p_business for update;
 if (select count(*) from public.company_announcements where business_id=p_business and created_at>now()-interval '1 hour')>=20 then raise exception 'Hourly announcement limit reached';end if;
 if p_category='meeting' and p_meeting_at is null then raise exception 'Meeting date and time are required';end if;
 insert into public.company_announcements(business_id,title,body,category,priority,meeting_at,meeting_location,created_by)
 values(p_business,trim(p_title),trim(p_body),p_category,p_priority,p_meeting_at,nullif(trim(p_location),''),auth.uid()) returning id into result;
 insert into public.announcement_reads(business_id,announcement_id,user_id) values(p_business,result,auth.uid());
 return result;
end $$;
create function public.read_announcement(p_business uuid,p_announcement uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.is_business_member(p_business) or not exists(select 1 from public.company_announcements where business_id=p_business and id=p_announcement and archived_at is null) then raise exception 'Announcement unavailable';end if;
 insert into public.announcement_reads(business_id,announcement_id,user_id) values(p_business,p_announcement,auth.uid()) on conflict do nothing;
end $$;
create function public.archive_announcement(p_business uuid,p_announcement uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.can_manage_business(p_business) then raise exception 'Access denied';end if;
 update public.company_announcements set archived_at=now() where business_id=p_business and id=p_announcement and archived_at is null;
 if not found then raise exception 'Announcement unavailable';end if;
end $$;
create function public.announcement_inbox(p_business uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.is_business_member(p_business) then raise exception 'Access denied';end if;
 return jsonb_build_object('unread',(select count(*) from public.company_announcements a where a.business_id=p_business and a.archived_at is null and not exists(select 1 from public.announcement_reads r where r.announcement_id=a.id and r.user_id=auth.uid())),
 'items',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (select a.id,a.title,a.body,a.category,a.priority,a.meeting_at,a.meeting_location,a.created_at,exists(select 1 from public.announcement_reads r where r.announcement_id=a.id and r.user_id=auth.uid()) as is_read,
 case when public.can_manage_business(p_business) then (select count(*) from public.announcement_reads r join public.business_members m on m.business_id=r.business_id and m.user_id=r.user_id where r.announcement_id=a.id) else null end as read_count
 from public.company_announcements a where a.business_id=p_business and a.archived_at is null order by a.created_at desc limit 100)x),'[]'::jsonb));
end $$;
revoke all on function public.publish_announcement(uuid,text,text,text,text,timestamptz,text),public.read_announcement(uuid,uuid),public.archive_announcement(uuid,uuid),public.announcement_inbox(uuid) from public,anon,authenticated;
grant execute on function public.publish_announcement(uuid,text,text,text,text,timestamptz,text),public.read_announcement(uuid,uuid),public.archive_announcement(uuid,uuid),public.announcement_inbox(uuid) to authenticated;
commit;
