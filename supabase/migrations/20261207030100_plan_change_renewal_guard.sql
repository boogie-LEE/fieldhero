begin;
create or replace function fieldhero_private.complete_plan_change() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='active' and new.plan_code is not null then
 update public.subscription_change_requests set status='completed' where business_id=new.business_id and status in ('requested','ready') and target_plan=new.plan_code;
 end if;return new;
end $$;
commit;