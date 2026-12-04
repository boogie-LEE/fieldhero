begin;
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
commit;
