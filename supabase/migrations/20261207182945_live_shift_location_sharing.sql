create table fieldhero_private.live_shift_locations (business_id uuid not null,employee_id uuid not null,entry_id uuid not null references public.employee_timesheets(id) on delete cascade,actor uuid not null,session_id uuid not null default gen_random_uuid(),latitude double precision,longitude double precision,accuracy_m double precision,started_at timestamptz not null default now(),recorded_at timestamptz,expires_at timestamptz not null default now()+interval '2 minutes',primary key(business_id,employee_id),foreign key(business_id,employee_id) references public.employees(business_id,id) on delete cascade);
alter table fieldhero_private.live_shift_locations enable row level security;
revoke all on fieldhero_private.live_shift_locations from public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.live_shift_start(p_business uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare e uuid;t uuid;s uuid;
begin
 if auth.uid() is null or not public.billing_feature_allowed(p_business,'pro') then raise exception 'Access denied';end if;
 select em.id,ts.id into e,t from public.employees em join public.employee_timesheets ts on ts.business_id=em.business_id and ts.employee_id=em.id join public.business_members bm on bm.business_id=em.business_id and bm.user_id=auth.uid()
 where em.business_id=p_business and em.auth_user_id=auth.uid() and em.active and ts.status='open' and ts.ended_at is null and ts.started_at>now()-interval '12 hours' order by ts.started_at desc limit 1;
 if t is null then raise exception 'Clock in using your own employee account first';end if;
 insert into fieldhero_private.live_shift_locations(business_id,employee_id,entry_id,actor) values(p_business,e,t,auth.uid()) on conflict(business_id,employee_id) do update set entry_id=excluded.entry_id,actor=excluded.actor,session_id=gen_random_uuid(),latitude=null,longitude=null,accuracy_m=null,started_at=now(),recorded_at=null,expires_at=now()+interval '2 minutes' returning session_id into s;
 return s;
end$function$
;
CREATE OR REPLACE FUNCTION public.live_shift_point(p_business uuid, p_session uuid, p_lat double precision, p_lon double precision, p_accuracy double precision)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or p_lat is null or p_lon is null or p_accuracy is null or not(p_lat between -90 and 90 and p_lon between -180 and 180 and p_accuracy between 0 and 10000) or not public.billing_feature_allowed(p_business,'pro') then raise exception 'Invalid location or access denied';end if;
 update fieldhero_private.live_shift_locations l set latitude=p_lat,longitude=p_lon,accuracy_m=p_accuracy,recorded_at=now(),expires_at=now()+interval '2 minutes'
 where l.business_id=p_business and l.session_id=p_session and l.actor=auth.uid() and l.expires_at>now() and l.started_at>now()-interval '12 hours'
 and exists(select 1 from public.employee_timesheets t join public.employees e on e.id=t.employee_id and e.business_id=t.business_id join public.business_members b on b.business_id=e.business_id and b.user_id=auth.uid() where t.id=l.entry_id and t.business_id=l.business_id and t.status='open' and t.ended_at is null and t.started_at>now()-interval '12 hours' and e.active and e.auth_user_id=auth.uid());
 if not found then raise exception 'Sharing session expired or shift closed';end if;
end$function$
;
CREATE OR REPLACE FUNCTION public.live_shift_stop(p_business uuid, p_session uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ delete from fieldhero_private.live_shift_locations where business_id=p_business and session_id=p_session and actor=auth.uid() $function$
;
CREATE OR REPLACE FUNCTION public.live_shift_team(p_business uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb;
begin
 if auth.uid() is null or not public.can_manage_business(p_business) or not public.billing_feature_allowed(p_business,'pro') then raise exception 'Access denied';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'name',e.name,'latitude',l.latitude,'longitude',l.longitude,'accuracy',l.accuracy_m,'recorded_at',l.recorded_at) order by e.name),'[]'::jsonb) into result
 from fieldhero_private.live_shift_locations l join public.employees e on e.id=l.employee_id and e.business_id=l.business_id join public.employee_timesheets t on t.id=l.entry_id and t.business_id=l.business_id
 where l.business_id=p_business and l.expires_at>now() and l.recorded_at is not null and e.active and e.auth_user_id=l.actor and t.status='open' and t.ended_at is null and t.started_at>now()-interval '12 hours' and exists(select 1 from public.business_members b where b.business_id=l.business_id and b.user_id=l.actor);
 return result;
end$function$
;
CREATE OR REPLACE FUNCTION fieldhero_private.live_shift_cleanup()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ begin if new.status<>'open' or new.ended_at is not null then delete from fieldhero_private.live_shift_locations where entry_id=new.id;end if;return new;end$function$
;
revoke all on function public.live_shift_start(uuid),public.live_shift_point(uuid,uuid,double precision,double precision,double precision),public.live_shift_stop(uuid,uuid),public.live_shift_team(uuid),fieldhero_private.live_shift_cleanup() from public,anon,authenticated;
grant execute on function public.live_shift_start(uuid),public.live_shift_point(uuid,uuid,double precision,double precision,double precision),public.live_shift_stop(uuid,uuid),public.live_shift_team(uuid) to authenticated;
create trigger live_shift_cleanup after update of status,ended_at on public.employee_timesheets for each row execute function fieldhero_private.live_shift_cleanup();