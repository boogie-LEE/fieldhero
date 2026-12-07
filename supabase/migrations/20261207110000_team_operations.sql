begin;
create table public.job_sites(business_id uuid not null,job_id uuid primary key,latitude double precision not null check(latitude between -90 and 90),longitude double precision not null check(longitude between -180 and 180),radius_m int not null check(radius_m between 25 and 2000),foreign key(business_id,job_id) references public.jobs(business_id,id) on delete cascade);
create table public.attendance_locations(id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id),entry_id uuid not null references public.employee_timesheets(id) on delete cascade,employee_id uuid not null,phase text not null check(phase in ('in','out')),latitude double precision not null check(latitude between -90 and 90),longitude double precision not null check(longitude between -180 and 180),accuracy_m double precision not null check(accuracy_m between 0 and 10000),distance_m double precision,site_radius_m int,recorded_at timestamptz not null default now(),unique(entry_id,phase),foreign key(business_id,employee_id) references public.employees(business_id,id));
create table public.chat_threads(id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id),name text not null check(length(trim(name)) between 1 and 120),created_by uuid not null,created_at timestamptz not null default now(),unique(business_id,id));
create table public.chat_participants(business_id uuid not null,thread_id uuid not null,user_id uuid not null,last_read_at timestamptz not null default now(),primary key(thread_id,user_id),foreign key(business_id,thread_id) references public.chat_threads(business_id,id) on delete cascade,foreign key(business_id,user_id) references public.business_members(business_id,user_id) on delete cascade);
create table public.chat_messages(id uuid primary key default gen_random_uuid(),business_id uuid not null,thread_id uuid not null,sender_id uuid not null,body text not null check(length(body)<=4000),attachment_name text,attachment_mime text,attachment_base64 text,created_at timestamptz not null default clock_timestamp(),foreign key(business_id,thread_id) references public.chat_threads(business_id,id) on delete cascade,check(length(trim(body))>0 or attachment_base64 is not null));
create index chat_message_thread on public.chat_messages(thread_id,created_at desc);
create table public.checklist_templates(id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id),name text not null check(length(trim(name)) between 1 and 120),items jsonb not null,created_at timestamptz not null default now(),unique(business_id,id));
create table public.job_checklists(id uuid primary key default gen_random_uuid(),business_id uuid not null,job_id uuid not null,template_id uuid not null,name text not null,items jsonb not null,completed jsonb not null default '[]',status text not null default 'open' check(status in ('open','submitted','approved','rejected')),notes text not null default '',review_note text,submitted_by uuid,submitted_at timestamptz,reviewed_by uuid,reviewed_at timestamptz,foreign key(business_id,job_id) references public.jobs(business_id,id) on delete cascade,foreign key(business_id,template_id) references public.checklist_templates(business_id,id),unique(job_id,template_id));
create table public.leave_requests(id uuid primary key default gen_random_uuid(),business_id uuid not null,employee_id uuid not null,requested_by uuid not null,start_date date not null,end_date date not null check(end_date>=start_date and end_date-start_date<=365),leave_type text not null check(leave_type in ('annual','sick','family','unpaid','other')),note text not null default '',status text not null default 'pending' check(status in ('pending','approved','rejected','withdrawn')),review_note text,reviewed_by uuid,reviewed_at timestamptz,created_at timestamptz not null default now(),foreign key(business_id,employee_id) references public.employees(business_id,id));
create table public.support_tickets(id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id),requester uuid not null,subject text not null check(length(trim(subject)) between 1 and 160),category text not null check(category in ('billing','technical','account','other')),status text not null default 'open' check(status in ('open','in-progress','resolved','closed')),created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create table public.support_replies(id uuid primary key default gen_random_uuid(),ticket_id uuid not null references public.support_tickets(id) on delete cascade,author uuid not null,operator boolean not null,body text not null check(length(trim(body)) between 1 and 4000),created_at timestamptz not null default now());
create table public.assistant_requests(id uuid primary key default gen_random_uuid(),business_id uuid not null references public.businesses(id),actor uuid not null,created_at timestamptz not null default now());
create index assistant_requests_business on public.assistant_requests(business_id,created_at);
create table public.employee_feature_permissions(business_id uuid not null,user_id uuid not null,feature text not null check(feature in ('chat','leave','attendance','checklists')),enabled boolean not null,primary key(business_id,user_id,feature),foreign key(business_id,user_id) references public.business_members(business_id,user_id) on delete cascade);
create table public.workspace_audit_events(id bigint generated always as identity primary key,business_id uuid not null references public.businesses(id),actor uuid,action text not null,target_id text,created_at timestamptz not null default now());
create index workspace_audit_date on public.workspace_audit_events(business_id,created_at desc);
do $$declare t text;begin foreach t in array array['job_sites','attendance_locations','chat_threads','chat_participants','chat_messages','checklist_templates','job_checklists','leave_requests','support_tickets','support_replies','assistant_requests','employee_feature_permissions','workspace_audit_events'] loop execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from public,anon,authenticated',t);end loop;end$$;
create function fieldhero_private.employee_feature(b uuid,f text,tier text) returns boolean language sql stable security definer set search_path='' as $$
 select public.billing_feature_allowed(b,tier) and (public.can_manage_business(b) or (exists(select 1 from public.employees e where e.business_id=b and e.auth_user_id=auth.uid() and e.active) and coalesce((select enabled from public.employee_feature_permissions where business_id=b and user_id=auth.uid() and feature=f),true)))
$$;
create function public.employee_module_allowed(p_business uuid,p_feature text) returns boolean language sql stable security definer set search_path='' as $$
 select case when p_feature in ('chat','leave','attendance','checklists') then fieldhero_private.employee_feature(p_business,p_feature,case when p_feature='checklists' then 'core' else 'pro' end) else false end
$$;
create function fieldhero_private.audit(b uuid,a text,t text) returns void language sql security definer set search_path='' as $$insert into public.workspace_audit_events(business_id,actor,action,target_id) values(b,auth.uid(),a,t)$$;
create function public.set_employee_feature(p_business uuid,p_user uuid,p_feature text,p_enabled boolean) returns void language plpgsql security definer set search_path='' as $$begin
 if not exists(select 1 from public.business_members where business_id=p_business and user_id=auth.uid() and role='owner') or not exists(select 1 from public.business_members where business_id=p_business and user_id=p_user and role='employee') then raise exception 'Owner and employee required';end if;
 insert into public.employee_feature_permissions values(p_business,p_user,p_feature,p_enabled) on conflict(business_id,user_id,feature) do update set enabled=excluded.enabled;
 perform fieldhero_private.audit(p_business,'permission.'||p_feature||'.'||p_enabled,p_user::text);
end$$;
create function public.set_job_site(p_business uuid,p_job uuid,p_lat double precision,p_lon double precision,p_radius int) returns void language plpgsql security definer set search_path='' as $$begin
 if not public.can_manage_business(p_business) or not public.billing_feature_allowed(p_business,'pro') then raise exception 'Access denied';end if;
 insert into public.job_sites values(p_business,p_job,p_lat,p_lon,p_radius) on conflict(job_id) do update set latitude=excluded.latitude,longitude=excluded.longitude,radius_m=excluded.radius_m where public.job_sites.business_id=p_business;
 if not found then raise exception 'Job unavailable';end if;
 perform fieldhero_private.audit(p_business,'job.site',p_job::text);
end$$;
create function public.gps_clock(p_business uuid,p_employee uuid,p_job uuid,p_entry uuid,p_lat double precision,p_lon double precision,p_accuracy double precision,p_notes text default '') returns uuid language plpgsql security definer set search_path='' as $$
declare eid uuid; phase text; site public.job_sites%rowtype; dist double precision; j uuid;
begin
 if not fieldhero_private.employee_feature(p_business,'attendance','pro') or not exists(select 1 from public.employees e where e.business_id=p_business and e.id=p_employee and e.auth_user_id=auth.uid() and e.active) then raise exception 'Only the employee can record their GPS location';end if;
 if p_lat is null or p_lon is null or p_accuracy is null or not(p_lat between -90 and 90 and p_lon between -180 and 180 and p_accuracy between 0 and 10000) then raise exception 'Invalid coordinates';end if;
 if p_entry is null then eid:=public.clock_in_employee(p_business,p_employee,p_job);phase:='in';j:=p_job;
 else select job_id into j from public.employee_timesheets where id=p_entry and business_id=p_business and employee_id=p_employee and status='open' for update;if not found then raise exception 'Shift unavailable';end if;perform public.clock_out_employee(p_business,p_entry,p_notes);eid:=p_entry;phase:='out';end if;
 select * into site from public.job_sites where job_id=j and business_id=p_business;
 if found then dist:=6371000*2*asin(sqrt(least(1::double precision,power(sin(radians(p_lat-site.latitude)/2),2)+cos(radians(p_lat))*cos(radians(site.latitude))*power(sin(radians(p_lon-site.longitude)/2),2))));end if;
 insert into public.attendance_locations(business_id,entry_id,employee_id,phase,latitude,longitude,accuracy_m,distance_m,site_radius_m) values(p_business,eid,p_employee,phase,p_lat,p_lon,p_accuracy,dist,site.radius_m);
 perform fieldhero_private.audit(p_business,'attendance.gps.'||phase,eid::text);return eid;
end$$;
create function fieldhero_private.chat_access(b uuid,t uuid) returns boolean language sql stable security definer set search_path='' as $$select fieldhero_private.employee_feature(b,'chat','pro') and exists(select 1 from public.chat_participants where business_id=b and thread_id=t and user_id=auth.uid())$$;
create function public.chat_directory(p_business uuid) returns table(user_id uuid,label text,role text) language plpgsql stable security definer set search_path='' as $$begin
 if not fieldhero_private.employee_feature(p_business,'chat','pro') then raise exception 'Access denied';end if;
 return query select m.user_id,coalesce(nullif(e.name,''),split_part(u.email,'@',1),'Member'),m.role from public.business_members m join auth.users u on u.id=m.user_id left join lateral(select name from public.employees where business_id=m.business_id and auth_user_id=m.user_id and active limit 1)e on true where m.business_id=p_business and m.user_id<>auth.uid() and (m.role in ('owner','admin','manager') or (public.can_manage_business(p_business) and e.name is not null)) order by m.role,2 limit 1000;
end$$;
create function public.create_chat(p_business uuid,p_name text,p_members uuid[]) returns uuid language plpgsql security definer set search_path='' as $$
declare id uuid; target uuid;
begin
 if not fieldhero_private.employee_feature(p_business,'chat','pro') or coalesce(cardinality(p_members),0) not between 1 and 50 then raise exception 'Access denied or invalid members';end if;
 if not public.can_manage_business(p_business) and cardinality(p_members)<>1 then raise exception 'Only managers create group chats';end if;
 foreach target in array p_members loop if target=auth.uid() or not exists(select 1 from public.chat_directory(p_business) d where d.user_id=target) then raise exception 'Invalid participant';end if;end loop;
 insert into public.chat_threads(business_id,name,created_by) values(p_business,trim(p_name),auth.uid()) returning chat_threads.id into id;
 insert into public.chat_participants(business_id,thread_id,user_id) select p_business,id,x from (select distinct unnest(array_append(p_members,auth.uid())) x)s;
 perform fieldhero_private.audit(p_business,'chat.created',id::text);return id;
end$$;
create function public.chat_inbox(p_business uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$begin
 if not fieldhero_private.employee_feature(p_business,'chat','pro') then raise exception 'Access denied';end if;
 return coalesce((select jsonb_agg(to_jsonb(x)) from (select t.id,t.name,t.created_at,(select count(*) from public.chat_messages m where m.thread_id=t.id and m.sender_id<>auth.uid() and m.created_at>p.last_read_at) unread from public.chat_threads t join public.chat_participants p on p.thread_id=t.id where t.business_id=p_business and p.user_id=auth.uid() order by t.created_at desc limit 200)x),'[]'::jsonb);
end$$;
create function public.chat_read(p_business uuid,p_thread uuid) returns jsonb language plpgsql security definer set search_path='' as $$declare result jsonb;stamp timestamptz:=clock_timestamp();begin
 if not fieldhero_private.chat_access(p_business,p_thread) then raise exception 'Access denied';end if;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at),'[]'::jsonb) into result from (select m.id,m.sender_id,m.body,m.attachment_name,m.attachment_mime,(m.attachment_base64 is not null) as has_attachment,m.created_at,(m.sender_id=auth.uid()) mine,coalesce((select e.name from public.employees e where e.business_id=p_business and e.auth_user_id=m.sender_id limit 1),split_part(u.email,'@',1),'Former member') sender from public.chat_messages m left join auth.users u on u.id=m.sender_id where m.thread_id=p_thread and m.created_at<=stamp order by m.created_at desc limit 100)x;
 update public.chat_participants set last_read_at=greatest(last_read_at,stamp) where thread_id=p_thread and user_id=auth.uid();return result;
end$$;
create function public.chat_send(p_business uuid,p_thread uuid,p_body text,p_name text default null,p_mime text default null,p_data text default null) returns void language plpgsql security definer set search_path='' as $$begin
 if not fieldhero_private.chat_access(p_business,p_thread) then raise exception 'Access denied';end if;
 if p_data is not null and (length(p_data)>700000 or p_data !~ '^[A-Za-z0-9+/]+={0,2}$' or p_name is null or length(p_name)>160 or p_mime not in ('image/png','image/jpeg','application/pdf','text/plain')) then raise exception 'Invalid attachment';end if;
 if (select count(*) from public.chat_messages where sender_id=auth.uid() and created_at>now()-interval '1 minute')>=20 then raise exception 'Message rate limit';end if;
 insert into public.chat_messages(business_id,thread_id,sender_id,body,attachment_name,attachment_mime,attachment_base64) values(p_business,p_thread,auth.uid(),coalesce(trim(p_body),''),p_name,p_mime,p_data);
end$$;
create function public.chat_attachment(p_business uuid,p_message uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$declare m public.chat_messages%rowtype;begin
 select * into m from public.chat_messages where id=p_message and business_id=p_business;if not found or not fieldhero_private.chat_access(p_business,m.thread_id) or m.attachment_base64 is null then raise exception 'Attachment unavailable';end if;
 return jsonb_build_object('name',m.attachment_name,'mime',m.attachment_mime,'data',m.attachment_base64);
end$$;
create function public.create_checklist_template(p_business uuid,p_name text,p_items jsonb) returns uuid language plpgsql security definer set search_path='' as $$declare id uuid;begin
 if not public.can_manage_business(p_business) then raise exception 'Access denied';end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 50 or exists(select 1 from jsonb_array_elements(p_items) x where jsonb_typeof(x)<>'string' or length(trim(x#>>'{}')) not between 1 and 200) then raise exception 'Invalid checklist items';end if;
 insert into public.checklist_templates(business_id,name,items) values(p_business,trim(p_name),p_items) returning checklist_templates.id into id;return id;
end$$;
create function public.assign_checklist(p_business uuid,p_job uuid,p_template uuid) returns uuid language plpgsql security definer set search_path='' as $$declare id uuid;begin
 if not public.can_manage_business(p_business) then raise exception 'Access denied';end if;
 perform 1 from public.jobs where id=p_job and business_id=p_business for update;if not found then raise exception 'Job unavailable';end if;
 insert into public.job_checklists(business_id,job_id,template_id,name,items) select p_business,p_job,t.id,t.name,t.items from public.checklist_templates t where t.business_id=p_business and t.id=p_template returning job_checklists.id into id;
 if id is null then raise exception 'Template unavailable';end if;return id;
end$$;
create function fieldhero_private.job_checklist_access(b uuid,j uuid) returns boolean language sql stable security definer set search_path='' as $$select fieldhero_private.employee_feature(b,'checklists','core') and (public.can_manage_business(b) or exists(select 1 from public.jobs x join public.employees e on e.business_id=x.business_id and e.id=x.assigned_employee_id where x.business_id=b and x.id=j and e.auth_user_id=auth.uid() and e.active))$$;
create function public.submit_checklist(p_business uuid,p_id uuid,p_completed jsonb,p_notes text) returns void language plpgsql security definer set search_path='' as $$declare c public.job_checklists%rowtype;begin
 select * into c from public.job_checklists where business_id=p_business and id=p_id for update;
 if not found or not fieldhero_private.job_checklist_access(p_business,c.job_id) or c.status not in ('open','rejected') then raise exception 'Checklist unavailable';end if;
 if p_completed is null or p_completed<>(select jsonb_agg(i order by i) from generate_series(0,jsonb_array_length(c.items)-1)i) or length(coalesce(p_notes,''))>2000 then raise exception 'Complete every checklist item';end if;
 update public.job_checklists set completed=p_completed,notes=coalesce(p_notes,''),status='submitted',submitted_by=auth.uid(),submitted_at=now(),review_note=null where id=p_id;perform fieldhero_private.audit(p_business,'checklist.submitted',p_id::text);
end$$;
create function public.review_checklist(p_business uuid,p_id uuid,p_approve boolean,p_note text) returns void language plpgsql security definer set search_path='' as $$begin
 if not public.can_manage_business(p_business) or length(coalesce(p_note,''))>1000 or (not p_approve and length(trim(coalesce(p_note,'')))=0) then raise exception 'Access denied or review note required';end if;
 update public.job_checklists set status=case when p_approve then 'approved' else 'rejected' end,review_note=p_note,reviewed_by=auth.uid(),reviewed_at=now() where business_id=p_business and id=p_id and status='submitted' and submitted_by<>auth.uid();if not found then raise exception 'Submitted checklist from another user required';end if;perform fieldhero_private.audit(p_business,'checklist.reviewed',p_id::text);
end$$;
create function fieldhero_private.check_job_completion() returns trigger language plpgsql security definer set search_path='' as $$begin
 if (new.status='completed' and old.status is distinct from new.status) or (new.approval_status='approved' and old.approval_status is distinct from new.approval_status) then
 if exists(select 1 from public.job_checklists where business_id=new.business_id and job_id=new.id and status not in ('submitted','approved')) then raise exception 'Complete and submit all job checklists first';end if;
 if new.approval_status='approved' and exists(select 1 from public.job_checklists where business_id=new.business_id and job_id=new.id and status<>'approved') then raise exception 'Approve all job checklists first';end if;end if;return new;
end$$;
create trigger job_checklist_gate before update on public.jobs for each row execute function fieldhero_private.check_job_completion();
create function public.request_leave(p_business uuid,p_employee uuid,p_start date,p_end date,p_type text,p_note text) returns uuid language plpgsql security definer set search_path='' as $$declare id uuid;begin
 if not fieldhero_private.employee_feature(p_business,'leave','pro') or not exists(select 1 from public.employees where business_id=p_business and id=p_employee and auth_user_id=auth.uid() and active) then raise exception 'Access denied';end if;
 if length(coalesce(p_note,''))>1000 then raise exception 'Note too long';end if;
 perform 1 from public.employees where id=p_employee and business_id=p_business for update;
 if exists(select 1 from public.leave_requests where business_id=p_business and employee_id=p_employee and status in ('pending','approved') and start_date<=p_end and end_date>=p_start) then raise exception 'Overlapping leave request';end if;
 insert into public.leave_requests(business_id,employee_id,requested_by,start_date,end_date,leave_type,note) values(p_business,p_employee,auth.uid(),p_start,p_end,p_type,coalesce(p_note,'')) returning leave_requests.id into id;return id;
end$$;
create function public.review_leave(p_business uuid,p_id uuid,p_action text,p_note text default '') returns void language plpgsql security definer set search_path='' as $$begin
 if p_action not in ('approved','rejected','withdrawn') or length(coalesce(p_note,''))>1000 then raise exception 'Invalid action';end if;
 if p_action='withdrawn' then update public.leave_requests set status=p_action where business_id=p_business and id=p_id and requested_by=auth.uid() and status='pending' and fieldhero_private.employee_feature(p_business,'leave','pro');
 else if not public.can_manage_business(p_business) or not public.billing_feature_allowed(p_business,'pro') then raise exception 'Access denied';end if;
 update public.leave_requests set status=p_action,review_note=p_note,reviewed_by=auth.uid(),reviewed_at=now() where business_id=p_business and id=p_id and status='pending' and requested_by<>auth.uid();end if;
 if not found then raise exception 'Request unavailable';end if;perform fieldhero_private.audit(p_business,'leave.'||p_action,p_id::text);
end$$;
create function fieldhero_private.ticket_access(t uuid) returns boolean language sql stable security definer set search_path='' as $$select public.is_platform_admin() or exists(select 1 from public.support_tickets where id=t and requester=auth.uid() and public.is_business_member(business_id))$$;
create function public.create_support_ticket(p_business uuid,p_subject text,p_category text,p_body text) returns uuid language plpgsql security definer set search_path='' as $$declare id uuid;begin
 if auth.uid() is null or not public.is_business_member(p_business) then raise exception 'Access denied';end if;
 if (select count(*) from public.support_tickets where requester=auth.uid() and created_at>now()-interval '1 hour')>=5 then raise exception 'Ticket limit reached';end if;
 insert into public.support_tickets(business_id,requester,subject,category) values(p_business,auth.uid(),trim(p_subject),p_category) returning support_tickets.id into id;
 insert into public.support_replies(ticket_id,author,operator,body) values(id,auth.uid(),false,trim(p_body));return id;
end$$;
create function public.reply_support_ticket(p_ticket uuid,p_body text,p_status text default null) returns void language plpgsql security definer set search_path='' as $$declare op boolean:=public.is_platform_admin();begin
 if auth.uid() is null or not fieldhero_private.ticket_access(p_ticket) then raise exception 'Access denied';end if;
 if p_status is not null and (not op or p_status not in ('open','in-progress','resolved','closed')) then raise exception 'Invalid status';end if;
 perform 1 from public.support_tickets where id=p_ticket and (status<>'closed' or op) for update;if not found then raise exception 'Ticket closed';end if;
 if (select count(*) from public.support_replies where author=auth.uid() and created_at>now()-interval '1 minute')>=10 then raise exception 'Reply limit reached';end if;
 insert into public.support_replies(ticket_id,author,operator,body) values(p_ticket,auth.uid(),op,trim(p_body));
 update public.support_tickets set status=coalesce(p_status,case when not op and status='resolved' then 'open' else status end),updated_at=now() where id=p_ticket;
end$$;
create function public.reserve_assistant_request(p_business uuid) returns void language plpgsql security definer set search_path='' as $$begin
 if not public.can_manage_business(p_business) or not public.billing_feature_allowed(p_business,'enterprise') then raise exception 'Enterprise manager access required';end if;
 perform 1 from public.businesses where id=p_business for update;
 if (select count(*) from public.assistant_requests where business_id=p_business and created_at>now()-interval '1 day')>=30 then raise exception 'Daily assistant limit reached';end if;
 insert into public.assistant_requests(business_id,actor) values(p_business,auth.uid());end$$;
-- RLS reads; private helper functions never directly exposed to PostgREST.
grant select on public.job_sites,public.attendance_locations,public.checklist_templates,public.job_checklists,public.leave_requests,public.support_tickets,public.support_replies,public.employee_feature_permissions,public.workspace_audit_events to authenticated;
create policy site_read on public.job_sites for select to authenticated using(public.billing_feature_allowed(business_id,'pro') and public.can_manage_business(business_id));
create policy attendance_read on public.attendance_locations for select to authenticated using(public.billing_feature_allowed(business_id,'pro') and (public.can_manage_business(business_id) or exists(select 1 from public.employees e where e.business_id=attendance_locations.business_id and e.id=attendance_locations.employee_id and e.auth_user_id=auth.uid() and e.active)));
create policy templates_read on public.checklist_templates for select to authenticated using(public.can_manage_business(business_id));
create policy checklists_read on public.job_checklists for select to authenticated using(fieldhero_private.job_checklist_access(business_id,job_id));
create policy leave_read on public.leave_requests for select to authenticated using(fieldhero_private.employee_feature(business_id,'leave','pro') and (public.can_manage_business(business_id) or requested_by=auth.uid()));
create policy tickets_read on public.support_tickets for select to authenticated using(public.is_platform_admin() or (requester=auth.uid() and public.is_business_member(business_id)));
create policy replies_read on public.support_replies for select to authenticated using(fieldhero_private.ticket_access(ticket_id));
create policy permission_read on public.employee_feature_permissions for select to authenticated using(public.is_business_member(business_id) and (user_id=auth.uid() or exists(select 1 from public.business_members m where m.business_id=employee_feature_permissions.business_id and m.user_id=auth.uid() and m.role='owner')));
create policy audit_read on public.workspace_audit_events for select to authenticated using(exists(select 1 from public.business_members m where m.business_id=workspace_audit_events.business_id and m.user_id=auth.uid() and m.role='owner'));
-- Policy helpers require execute but not exposed schema usage.
grant execute on function fieldhero_private.employee_feature(uuid,text,text),fieldhero_private.job_checklist_access(uuid,uuid),fieldhero_private.ticket_access(uuid) to authenticated;
do $$declare r record;begin for r in select p.oid::regprocedure as fn from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('employee_module_allowed','set_employee_feature','set_job_site','gps_clock','chat_directory','create_chat','chat_inbox','chat_read','chat_send','chat_attachment','create_checklist_template','assign_checklist','submit_checklist','review_checklist','request_leave','review_leave','create_support_ticket','reply_support_ticket','reserve_assistant_request') loop execute 'revoke all on function '||r.fn||' from public,anon,authenticated';execute 'grant execute on function '||r.fn||' to authenticated';end loop;end$$;
commit;