begin;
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
commit;
