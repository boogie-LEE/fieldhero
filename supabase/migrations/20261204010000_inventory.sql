begin;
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
commit;
