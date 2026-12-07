begin;
create or replace function fieldhero_private.audit_admin_change() returns trigger language plpgsql security definer set search_path='' as $$
declare b uuid; target text; row_data jsonb;
begin
 row_data:=case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end;
 if tg_table_name='businesses' then b:=(row_data->>'id')::uuid;target:=row_data->>'id';
 elsif tg_table_name='business_members' then b:=(row_data->>'business_id')::uuid;target:=row_data->>'user_id';
 elsif tg_table_name='employee_recovery_codes' then b:=(row_data->>'business_id')::uuid;target:=row_data->>'employee_user_id';
 else b:=(row_data->>'business_id')::uuid;target:=row_data->>'business_id';end if;
 if exists(select 1 from public.businesses where id=b) then perform fieldhero_private.audit(b,tg_table_name||'.'||lower(tg_op),target);end if;
 if tg_op='DELETE' then return old;end if;return new;
end$$;
commit;