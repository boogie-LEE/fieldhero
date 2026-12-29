-- Apply with Supabase apply_migration to the isolated pilot only.
-- All new data is private. The public RPC is an invoker with no table privileges.
do $$ begin
 if to_regclass('pilot.seats') is null or to_regprocedure('pilot.active_workspace()') is null
 or (select count(*) from pilot.seats)<>20 then raise exception 'Expected the 20-seat pilot'; end if;
end $$;
alter table public.businesses drop constraint businesses_industry_check;
alter table public.businesses add constraint businesses_industry_check check
 (industry in ('club','service','poultry','retail','construction','cleaning','landscaping','agriculture'));

create schema fh_ops;
revoke all on schema fh_ops from public, anon, authenticated;
create table fh_ops.products (
 bid uuid not null references public.businesses(id), id uuid not null, sku text not null,
 branch text not null, label text not null, meta jsonb not null,
 size int not null check(size between 1 and 100000), sealed bigint not null default 0 check(sealed>=0),
 loose bigint not null default 0 check(loose>=0), value bigint not null default 0 check(value between 0 and 900000000000),
 rev int not null default 0, primary key(bid,id), unique(bid,branch,sku),
 check(sealed*size+loose<=1000000000)
);
create table fh_ops.entries (
 seq bigint generated always as identity, bid uuid not null references public.businesses(id),
 id uuid not null, kind text not null, happened timestamptz not null default statement_timestamp(),
 actor uuid not null, emp uuid, staff text, event uuid, title text,
 request jsonb not null, result jsonb not null, primary key(bid,id), unique(bid,seq)
);
create table fh_ops.passes (
 bid uuid not null, id uuid not null, digest bytea not null unique, scope text not null,
 emp uuid, event uuid, expires timestamptz not null, state text not null default 'open',
 primary key(bid,id), foreign key(bid,id) references fh_ops.entries(bid,id) deferrable initially deferred
);
alter table fh_ops.products enable row level security;
alter table fh_ops.entries enable row level security;
alter table fh_ops.passes enable row level security;
revoke all on all tables in schema fh_ops from public,anon,authenticated;

create function fh_ops.num(v text,lo bigint default 0,hi bigint default 1000000000)
returns bigint language plpgsql immutable set search_path='' as $$
begin
 if v is null or v !~ '^[0-9]{1,13}$' or v::bigint not between lo and hi then
   raise exception 'Check quantity or amount'; end if;
 return v::bigint;
end $$;

-- All amounts are integer cents. Never round the cost per unit before issuing stock.
create function fh_ops.move(b uuid,k text,line jsonb,original jsonb default null)
returns jsonb language plpgsql set search_path='' as $$
declare
 i fh_ops.products; dest fh_ops.products;
 packs bigint; singles bigint; units bigint; before_qty bigint; after_qty bigint;
 opened bigint:=0; cost bigint:=0; gross bigint:=0; target text; product_id uuid;
begin
 product_id:=(line->>'item')::uuid;
 select * into strict i from fh_ops.products where bid=b and id=product_id for update;
 if k<>'refund' and i.rev is distinct from (line->>'rev')::int then
   raise exception 'Stock changed. Refresh and check the count before submitting again.';end if;
 packs:=fh_ops.num(line->>'packs'); singles:=fh_ops.num(line->>'singles');
 before_qty:=i.sealed*i.size+i.loose;
 units:=packs*i.size+singles;
 if units>1000000000 or (units=0 and k<>'count') then raise exception 'Check number of units'; end if;
 if k='count' then
   -- A recount explicitly records the physical seal count, even if total stock is unchanged.
   units:=units-before_qty;
   cost:=case when before_qty>0 then round(i.value::numeric*units/before_qty)
              when units>0 then fh_ops.num(line->>'cost') else 0 end;
   i.sealed:=packs; i.loose:=singles;
 elsif k in ('buy','refund') then
   cost:=case when k='buy' then fh_ops.num(line->>'cost') else -(original->>'valueChange')::bigint end;
   if k='refund' then gross:=-(original->>'gross')::bigint;end if;
   i.sealed:=i.sealed+packs; i.loose:=i.loose+singles;
 elsif k='open' then
   if singles<>0 or packs>i.sealed then raise exception 'Select sealed packs to open';end if;
   i.sealed:=i.sealed-packs; i.loose:=i.loose+units; units:=0; opened:=packs;
 elsif k in ('sale','withdraw','waste','transfer') then
   if packs>i.sealed or units>before_qty then raise exception 'Insufficient sealed packs or available units';end if;
   opened:=greatest(0,(singles-i.loose+i.size-1)/i.size);
   i.sealed:=i.sealed-packs-opened; i.loose:=i.loose+opened*i.size-singles;
   cost:=-round(i.value::numeric*units/before_qty);
   if k='sale' then
     if (packs>0 and (i.meta->>'packPrice')::bigint=0) or (singles>0 and (i.meta->>'price')::bigint=0)
     then raise exception 'Set the selling price first';end if;
     gross:=packs*fh_ops.num(i.meta->>'packPrice')+singles*fh_ops.num(i.meta->>'price');
     if gross>1000000000 then raise exception 'Sale exceeds pilot limit';end if;
   elsif k='transfer' then
     target:=lower(trim(line->>'target'));
     if coalesce(length(target),0) not between 1 and 50 or target=i.branch then raise exception 'Choose a different branch';end if;
     insert into fh_ops.products(bid,id,sku,branch,label,meta,size)
       values(b,gen_random_uuid(),i.sku,target,i.label,i.meta,i.size) on conflict(bid,branch,sku) do nothing;
     select * into strict dest from fh_ops.products where bid=b and branch=target and sku=i.sku for update;
     if dest.size<>i.size or dest.label<>i.label or dest.meta->>'unit'<>i.meta->>'unit' then raise exception 'Item mismatch';end if;
     update fh_ops.products set sealed=sealed+packs,loose=loose+singles,value=value-cost,rev=rev+1
      where bid=b and id=dest.id;
   end if;
   units:=-units;
 else raise exception 'Unsupported movement';end if;
 after_qty:=i.sealed*i.size+i.loose;
 if after_qty<>before_qty+units then raise exception 'Unbalanced movement';end if;
 update fh_ops.products set sealed=i.sealed,loose=i.loose,value=value+cost,rev=rev+1 where bid=b and id=i.id;
 return jsonb_build_object('item',i.id,'label',i.label,'branch',i.branch,'packs',packs,'singles',singles,
 'target',target,'destination',dest.id,'opened',opened,'units',units,'balance',after_qty,'valueChange',cost,'gross',gross);
end $$;

-- One workspace lock serialises checkout, refunds, counts, attendance and ticket admission.
create function fh_ops.run(p jsonb, capability text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 b uuid; a uuid; worker uuid; job uuid; op uuid; ref uuid; who text; what text;
 k text:=p->>'kind'; role_name text:='owner'; link fh_ops.passes; prev fh_ops.entries;
 last_shift fh_ops.entries; sig bytea; snapshot jsonb; products jsonb; outbox jsonb:='{}';
 lines jsonb:='[]'; l jsonb; moved jsonb; rate numeric; tax bigint:=0; total bigint:=0; gross bigint:=0;
 discount bigint:=0; cash bigint:=0; card bigint:=0; eft bigint:=0; cost bigint:=0;
 minutes int; cutoff timestamptz; start_at timestamptz; end_at timestamptz; seqno bigint;
begin
 if jsonb_typeof(p) is distinct from 'object' or length(p::text)>16000 or k is null then raise exception 'Invalid request'; end if;
 if capability is null then
   b:=pilot.active_workspace(); a:=auth.uid();
   if b is null or a is null or b is distinct from (p->>'business')::uuid or
    not exists(select 1 from public.business_members where user_id=a and business_id=b and role in ('owner','manager','admin'))
    then raise exception 'Workspace unavailable or expired';end if;
 else
   if capability !~ '^[0-9a-f]{64}$' then raise exception 'Link unavailable';end if;
   sig:=sha256(convert_to(capability,'UTF8'));
   select bid into b from fh_ops.passes where digest=sig;
   if b is null then raise exception 'Link unavailable';end if;
 end if;
 perform 1 from pilot.seats s where s.bid=b and s.enabled for update;
 if not found then raise exception 'Workspace unavailable';end if;
 select opens+interval '480 hours' into cutoff from pilot.cohort where now()>=opens;
 if cutoff is null or clock_timestamp()>=cutoff then raise exception 'Pilot expired';end if;
 if capability is not null then
   select * into link from fh_ops.passes where digest=sig and bid=b and state='open' and expires>clock_timestamp();
   if not found then raise exception 'Link expired, closed or already used';end if;
   a:=link.id; role_name:=link.scope; worker:=link.emp; job:=link.event;
   if (role_name='contractor' and k not in ('read','accept','decline')) or
      (role_name='cashier' and k not in ('read','sale','clockIn','clockOut','withdraw')) or
      (role_name='stock' and k not in ('read','clockIn','clockOut','withdraw')) then raise exception 'Action not permitted'; end if;
   if role_name='contractor' and k='read' then
     select jsonb_build_object('role',role_name,'title',e.title,'terms',e.request->>'terms',
      'fee',e.request->'fee','date',j.scheduled_date,'time',j.scheduled_time,'expires',link.expires)
     into snapshot from fh_ops.entries e join public.jobs j on j.id=e.event and j.business_id=b where e.bid=b and e.id=a;
     if snapshot is null then raise exception 'Event unavailable';end if;
     return snapshot;
   end if;
 else
   if k in ('accept','decline') then raise exception 'Use the invitation';end if;
   worker:=nullif(p->>'emp','')::uuid; job:=nullif(p->>'event','')::uuid;
 end if;
 if worker is not null then
   select name,hourly_rate into who,rate from public.employees where business_id=b and id=worker and active;
   if not found then raise exception 'Choose an active employee';end if;
 end if;
 if job is not null then
   select title into what from public.jobs where business_id=b and id=job;
   if not found then raise exception 'Choose an existing event or job';end if;
 end if;
 if k<>'read' and capability is not null then
   -- Do not retain arbitrary user-supplied keys from limited-access links.
   p:=jsonb_build_object('kind',k,'id',p->>'id','note',left(coalesce(p->>'note',''),200),
     'lines',p->'lines','cash',p->>'cash','card',p->>'card','eft',p->>'eft','discount',p->>'discount');
 end if;
 if k='read' then
   select coalesce(jsonb_agg(case when role_name='owner' then to_jsonb(i)-'bid' else
    jsonb_build_object('id',i.id,'label',i.label,'branch',i.branch,'size',i.size,'sealed',i.sealed,'loose',i.loose,'sku',i.sku,
    'rev',i.rev,'meta',jsonb_build_object('unit',i.meta->'unit','pack',i.meta->'pack','price',i.meta->'price','packPrice',i.meta->'packPrice')) end
    order by i.label,i.branch),'[]') into products from fh_ops.products i where i.bid=b;
   snapshot:=jsonb_build_object('role',role_name,'products',products,'expires',coalesce(link.expires,cutoff),'staff',who);
   if role_name<>'owner' then return snapshot; end if;
   seqno:=coalesce((p->>'after')::bigint,0);
   return snapshot||jsonb_build_object(
    'entries',(select coalesce(jsonb_agg(to_jsonb(e)-'bid' order by seq desc),'[]') from fh_ops.entries e where bid=b and seq>seqno),
    'links',(select coalesce(jsonb_agg(to_jsonb(t)-'digest'-'bid'),'[]') from fh_ops.passes t where bid=b),
    'employees',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'rate',hourly_rate) order by name),'[]') from public.employees where business_id=b and active),
    'events',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',title,'date',scheduled_date) order by scheduled_date desc),'[]') from public.jobs where business_id=b),
    'expenses',(select coalesce(round(sum(amount)*100),0) from public.expenses where business_id=b),
    'due',(select coalesce(round(sum(greatest(inv.total-amount_paid,0))*100),0) from public.invoices inv where business_id=b and status not in ('void','cancelled','draft'))
   );
 end if;
 op:=(p->>'id')::uuid; ref:=nullif(p->>'ref','')::uuid;
 if op is null then raise exception 'Missing operation ID';end if;
 select * into prev from fh_ops.entries where bid=b and id=op;
 if found then
   if prev.actor<>a or prev.request<>p then raise exception 'Conflicting retry';end if;
   if role_name<>'owner' then return jsonb_build_object('saved',true,'total',coalesce((prev.result->>'total')::bigint,0));end if;
   return prev.result;
 end if;
 if k in ('shift','clockIn','clockOut','withdraw') and worker is null then raise exception 'Employee required';end if;
 if k in ('budget','ticket','invite','admit','deposit') and job is null then raise exception 'Select an event or job';end if;
 if k in ('withdraw','waste','count','refund','expense') and coalesce(trim(p->>'note'),'')='' then raise exception 'Record a reason';end if;
 if ref is not null then
   select * into prev from fh_ops.entries where bid=b and id=ref;
   if not found then raise exception 'Reference unavailable';end if;
 end if;
 if k='product' then
   if exists(select 1 from unnest(array['sku','label','branch','pack','unit']) as t(f)
     where coalesce(length(trim(p->>f)),0) not between 1 and 140)
     or length(trim(p->>'branch'))>50 then raise exception 'Complete your product details';end if;
   perform fh_ops.num(p->>'price'),fh_ops.num(p->>'packPrice'),fh_ops.num(p->>'low'),nullif(p->>'expiry','')::date;
   if exists(select from fh_ops.products where bid=b and (sku=upper(trim(p->>'sku')) or
      (coalesce(trim(p->>'barcode'),'')<>'' and meta->>'barcode'=trim(p->>'barcode')))) then
    raise exception 'SKU or barcode already in use. Transfer stock for another branch.';end if;
   insert into fh_ops.products(bid,id,sku,branch,label,meta,size)
    values(b,op,upper(trim(p->>'sku')),lower(trim(p->>'branch')),trim(p->>'label'),
    p-array['kind','business','id','branch','label','sku','size'],fh_ops.num(p->>'size',1,100000));
 elsif k='price' then
   perform fh_ops.num(p->>'price'),fh_ops.num(p->>'packPrice'),fh_ops.num(p->>'low');
   update fh_ops.products set meta=meta||jsonb_build_object('price',(p->>'price')::bigint,
    'packPrice',(p->>'packPrice')::bigint,'low',(p->>'low')::bigint),rev=rev+1
    where bid=b and id=(p->>'item')::uuid and rev=(p->>'rev')::int;
   if not found then raise exception 'Product changed. Refresh first.';end if;
 elsif k='settings' then
   perform fh_ops.num(p->>'days',0,30),fh_ops.num(p->>'drop',1,100),fh_ops.num(p->>'due'),fh_ops.num(p->>'variance');
 elsif k in ('buy','open','transfer','count','waste','withdraw','sale','refund') then
   if k='refund' then
     if ref is null or prev.kind<>'sale' or exists(select from fh_ops.entries where bid=b and kind='refund' and request->>'ref'=ref::text)
       then raise exception 'Sale already refunded or unavailable'; end if;
     job:=prev.event;what:=prev.title;worker:=prev.emp;who:=prev.staff;
     for l in select * from jsonb_array_elements(prev.result->'lines') loop
       lines:=lines||jsonb_build_array(fh_ops.move(b,k,l,l));
     end loop;
     total:=-(prev.result->>'total')::bigint; tax:=-(prev.result->>'tax')::bigint;
     cash:=-(prev.result->>'cash')::bigint;card:=-(prev.result->>'card')::bigint;eft:=-(prev.result->>'eft')::bigint;
     cost:=-(prev.result->>'cost')::bigint;discount:=-(prev.result->>'discount')::bigint;
   else
     if jsonb_typeof(p->'lines') is distinct from 'array' or jsonb_array_length(p->'lines') not between 1 and 30 or
       (k<>'sale' and jsonb_array_length(p->'lines')<>1) then raise exception 'Check the basket';end if;
     for l in select * from jsonb_array_elements(p->'lines') loop
       moved:=fh_ops.move(b,k,l);lines:=lines||jsonb_build_array(moved);
       gross:=gross+(moved->>'gross')::bigint;
       cost:=cost-(moved->>'valueChange')::bigint;
     end loop;
     if k='sale' then
       discount:=fh_ops.num(p->>'discount',0,gross);
       if role_name<>'owner' and discount<>0 then raise exception 'Discount requires manager';end if;
       total:=gross-discount;
       if total<=0 then raise exception 'Set selling prices before checkout';end if;
       cash:=fh_ops.num(p->>'cash');card:=fh_ops.num(p->>'card');eft:=fh_ops.num(p->>'eft');
       if cash+card+eft<>total then raise exception 'Payments must match the sale total';end if;
       select coalesce(tax_rate,0) into rate from public.businesses where id=b;
       if rate not between 0 and 100 then raise exception 'Check workspace tax rate';end if;
       tax:=round(total*rate/(100+rate));
     end if;
   end if;
   outbox:=jsonb_build_object('lines',lines,'total',total,'discount',discount,'cost',cost,'tax',tax,
    'cash',cash,'card',card,'eft',eft);
 elsif k in ('invite','staff') then
   if coalesce(p->>'hash','') !~ '^[0-9a-f]{64}$' then raise exception 'Invalid link';end if;
   if k='invite' then
     if coalesce(length(trim(p->>'terms')),0) not between 1 and 1200 then raise exception 'Contract terms required';end if;
     perform fh_ops.num(p->>'fee');
   elsif worker is null or coalesce(p->>'scope','') not in ('cashier','stock') then raise exception 'Choose staff access';
   end if;
   insert into fh_ops.passes(bid,id,digest,scope,emp,event,expires) values(b,op,decode(p->>'hash','hex'),
    case when k='invite' then 'contractor' else p->>'scope' end,worker,job,
    least(cutoff,now()+case when k='invite' then interval '72 hours' else interval '12 hours' end));
 elsif k in ('accept','decline','revoke') then
   update fh_ops.passes set state=k where bid=b and id=case when k='revoke' then ref else a end and state='open';
   if not found then raise exception 'Link already closed';end if;
 elsif k='deposit' then
   if ref is null or prev.kind<>'invite' or prev.event<>job or
     not exists(select from fh_ops.passes where bid=b and id=ref and state='accept')
     then raise exception 'Select an accepted contract';end if;
   total:=fh_ops.num(p->>'amount',1);
   if total+(select coalesce(sum((result->>'paid')::bigint),0) from fh_ops.entries where bid=b and kind='deposit' and request->>'ref'=ref::text) >
     (prev.request->>'fee')::bigint then raise exception 'Payment exceeds contract balance';end if;
   outbox:=jsonb_build_object('paid',total);
 elsif k='ticket' then
   if coalesce(length(trim(p->>'name')),0) not between 1 and 80 or coalesce(p->>'type','') not in ('ticket','guest','reservation')
     then raise exception 'Check guest information';end if;
   total:=fh_ops.num(p->>'amount');
   if p->>'type'<>'ticket' and total<>0 then raise exception 'Only tickets can record receipts';end if;
   outbox:=jsonb_build_object('total',total,'code',gen_random_uuid());
 elsif k='admit' then
   select * into prev from fh_ops.entries where bid=b and event=job and kind='ticket' and result->>'code'=p->>'code';
   if not found or exists(select from fh_ops.entries where bid=b and kind='admit' and request->>'code'=p->>'code')
     then raise exception 'Unknown ticket or already admitted';end if;
   outbox:=jsonb_build_object('guest',prev.request->>'name');
 elsif k='shift' then
   start_at:=(p->>'start')::timestamptz;end_at:=(p->>'end')::timestamptz;
   if start_at is null or end_at is null or end_at<=start_at or end_at-start_at>interval '24 hours' or exists(
     select from fh_ops.entries where bid=b and emp=worker and kind='shift' and
       (request->>'start')::timestamptz<end_at and (request->>'end')::timestamptz>start_at)
     then raise exception 'Invalid or overlapping shift';end if;
   perform fh_ops.num(p->>'commission',0,10000);
   outbox:=jsonb_build_object('estimate',round(coalesce(rate,0)*100*extract(epoch from end_at-start_at)/3600));
 elsif k in ('clockIn','clockOut') then
   select * into last_shift from fh_ops.entries where bid=b and emp=worker and kind in ('clockIn','clockOut') order by seq desc limit 1;
   if k='clockIn' and last_shift.kind='clockIn' then raise exception 'Already clocked in';end if;
   if k='clockOut' then
     if last_shift.kind is distinct from 'clockIn' then raise exception 'Clock in first';end if;
     minutes:=floor(extract(epoch from statement_timestamp()-last_shift.happened)/60);
     select * into prev from fh_ops.entries where bid=b and emp=worker and kind='shift'
      and (request->>'start')::timestamptz<=last_shift.happened and (request->>'end')::timestamptz>last_shift.happened order by seq desc limit 1;
     select coalesce(sum((result->>'total')::bigint-(result->>'tax')::bigint),0) into total
       from fh_ops.entries where bid=b and emp=worker and kind in ('sale','refund') and seq>last_shift.seq;
     outbox:=jsonb_build_object('minutes',minutes,'wages',round(coalesce(rate,0)*100*minutes/60),
      'commission',round(greatest(total,0)*coalesce((prev.request->>'commission')::numeric,0)/10000));
   end if;
 elsif k='approve' then
   if ref is null or prev.kind not in ('clockOut','withdraw','count') or exists(
    select from fh_ops.entries where bid=b and kind='approve' and request->>'ref'=ref::text)
    then raise exception 'Already reviewed or unavailable';end if;
 elsif k in ('budget','expense','cashup') then
   total:=fh_ops.num(p->>'amount');
   if k='cashup' then
     select coalesce(sum((result->>'cash')::bigint),0) into cash from fh_ops.entries where bid=b and kind in ('sale','refund')
       and seq>coalesce((select max(seq) from fh_ops.entries where bid=b and kind='cashup'),0);
     outbox:=jsonb_build_object('expected',cash,'difference',total-cash);
   end if;
 else raise exception 'Unsupported action';end if;
 insert into fh_ops.entries(bid,id,kind,actor,emp,staff,event,title,request,result)
 values(b,op,k,a,worker,who,job,what,p,outbox);
 -- Employee links never receive cost basis or other staff records.
 if role_name<>'owner' then return jsonb_build_object('saved',true,'total',total);end if;
 return outbox;
end $$;
revoke execute on all functions in schema fh_ops from public, anon, authenticated;
grant usage on schema fh_ops to anon, authenticated;
grant execute on function fh_ops.run(jsonb,text) to anon, authenticated;
create function public.pilot_desk(p jsonb,capability text default null)
 returns jsonb language sql security invoker set search_path='' as $$
 select fh_ops.run(p,capability);
$$;
revoke all on function public.pilot_desk(jsonb,text) from public,anon,authenticated;
grant execute on function public.pilot_desk(jsonb,text) to authenticated,anon;
