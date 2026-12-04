begin;
create table public.quote_acceptances (
 id uuid primary key default gen_random_uuid(), business_id uuid not null, quote_id uuid not null,
 signer_name text not null, signature_data text not null, quote_snapshot jsonb not null,
 consent_text text not null, recorded_by uuid not null, accepted_at timestamptz not null default now(),
 foreign key(business_id,quote_id) references public.quotes(business_id,id) on delete restrict,
 unique(business_id,quote_id)
);
alter table public.quote_acceptances enable row level security;
revoke all on public.quote_acceptances from anon,authenticated;
grant select on public.quote_acceptances to authenticated;
create policy quote_acceptances_read on public.quote_acceptances for select to authenticated using(public.can_manage_business(business_id));
create function public.accept_quote_in_person(p_business uuid,p_quote uuid,p_signer text,p_signature text,p_expected jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare q public.quotes%rowtype; acceptance_id uuid;
begin
 if auth.uid() is null or not public.can_manage_business(p_business) then raise exception 'Access denied'; end if;
 if length(trim(coalesce(p_signer,''))) not between 2 and 120 or p_signature is null or length(p_signature)>250000 or p_signature !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' then raise exception 'Invalid signature'; end if;
 select * into q from public.quotes where business_id=p_business and id=p_quote for update;
 if not found or q.status not in ('draft','sent') then raise exception 'Quote unavailable or already finalized'; end if;
 if q.valid_until is not null and q.valid_until<current_date then raise exception 'Quote has expired'; end if;
 if to_jsonb(q) is distinct from p_expected then raise exception 'Quote changed; review the updated version and sign again'; end if;
 insert into public.quote_acceptances(business_id,quote_id,signer_name,signature_data,quote_snapshot,consent_text,recorded_by)
 values(p_business,p_quote,trim(p_signer),p_signature,to_jsonb(q),'I have reviewed and accept this quotation. My signature is captured in person.',auth.uid()) returning id into acceptance_id;
 update public.quotes set status='accepted' where business_id=p_business and id=p_quote;
 return acceptance_id;
end;
$$;
revoke all on function public.accept_quote_in_person(uuid,uuid,text,text,jsonb) from public;
grant execute on function public.accept_quote_in_person(uuid,uuid,text,text,jsonb) to authenticated;
commit;
