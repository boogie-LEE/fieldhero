-- REVIEW ONLY. Confirm Admin API supports server-managed app_metadata at creation.
-- Do not provision a real founder until isolated customer/invite/founder trigger tests pass.
begin;
CREATE OR REPLACE FUNCTION public.handle_new_fieldhero_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  new_business_id uuid;
  business_name text;
  person_name text;
  invite_record public.business_invites%rowtype;
  invite_value text;
begin
  person_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');

  insert into public.profiles (id, full_name)
  values (new.id, person_name)
  on conflict (id) do update set full_name = excluded.full_name;

  -- Admin API controlled app_metadata, never user-editable user_metadata.
  -- This flag skips workspace creation only; it never grants platform privileges.
  if new.raw_app_meta_data ->> 'fieldhero_account_type' = 'founder' then
    return new;
  end if;

  -- Invited employees join the inviter's existing workspace. The invite UUID is
  -- generated and stored by the service-role Edge Function, never by the browser.
  invite_value := nullif(new.raw_user_meta_data ->> 'fieldhero_invite_id', '');
  if invite_value is not null then
    select * into invite_record
    from public.business_invites
    where id = invite_value::uuid
      and lower(email) = lower(new.email)
      and accepted_at is null
      and expires_at > now()
    for update;

    if invite_record.id is null then
      raise exception 'This FieldHero invitation is invalid or has expired';
    end if;

    insert into public.business_members (business_id, user_id, role)
    values (invite_record.business_id, new.id, invite_record.role)
    on conflict (business_id, user_id) do nothing;

    update public.business_invites
    set accepted_at = now()
    where id = invite_record.id;

    if to_regclass('public.employees') is not null then
      execute 'update public.employees set auth_user_id = $1 where business_id = $2 and lower(email) = lower($3)'
      using new.id, invite_record.business_id, new.email;
    end if;

    return new;
  end if;

  business_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'business_name', '')), '');
  if business_name is null then
    business_name := coalesce(person_name, split_part(new.email, '@', 1)) || '''s Business';
  end if;

  insert into public.businesses (name, email)
  values (left(business_name, 120), new.email)
  returning id into new_business_id;

  insert into public.business_members (business_id, user_id, role)
  values (new_business_id, new.id, 'owner')
  on conflict (business_id, user_id) do nothing;

  return new;
end;
$function$;
commit;
