-- Server-side feature checks for existing management and employee mutation RPCs.
-- Do not alter entitlement records or provider subscription state. Preserve original
-- function bodies, privileges, role/tenant checks, arguments and safe cleanup RPCs.
DO $patch$ DECLARE r record; old_def text; new_def text;
BEGIN
 FOR r IN SELECT * FROM (VALUES
 ('public.accept_quote_in_person(uuid,uuid,text,text,jsonb)','not public.can_manage_business(p_business)','not public.can_manage_business(p_business) or not coalesce(public.billing_feature_allowed(p_business,''pro''),false)'),
 ('public.adjust_inventory(uuid,uuid,uuid,numeric,text,uuid)','not public.can_manage_business(p_business)','not public.can_manage_business(p_business) or not coalesce(public.billing_feature_allowed(p_business,''pro''),false)'),
 ('public.archive_inventory_item(uuid,uuid,boolean)','not public.can_manage_business(p_business)','not public.can_manage_business(p_business) or not coalesce(public.billing_feature_allowed(p_business,''pro''),false)'),
 ('public.create_customer_portal_link(uuid,uuid,text)','not public.can_manage_business(p_business)','not public.can_manage_business(p_business) or not coalesce(public.billing_feature_allowed(p_business,''pro''),false)'),
 ('public.review_timesheet(uuid,uuid,boolean,text)','not public.can_manage_business(p_business)','not public.can_manage_business(p_business) or not coalesce(public.billing_feature_allowed(p_business,''pro''),false)'),
 ('public.assign_checklist(uuid,uuid,uuid)','not public.can_manage_business(p_business)','not public.can_manage_business(p_business) or not coalesce(public.billing_feature_allowed(p_business,''core''),false)'),
 ('public.create_checklist_template(uuid,text,jsonb)','not public.can_manage_business(p_business)','not public.can_manage_business(p_business) or not coalesce(public.billing_feature_allowed(p_business,''core''),false)'),
 ('public.review_checklist(uuid,uuid,boolean,text)','not public.can_manage_business(p_business)','not public.can_manage_business(p_business) or not coalesce(public.billing_feature_allowed(p_business,''core''),false)'),
 ('public.publish_announcement(uuid,text,text,text,text,timestamptz,text)','not public.can_manage_business(p_business)','not public.can_manage_business(p_business) or not coalesce(public.billing_feature_allowed(p_business,''core''),false)'),
 ('public.read_announcement(uuid,uuid)','not public.is_business_member(p_business)','not public.is_business_member(p_business) or not coalesce(public.billing_feature_allowed(p_business,''core''),false)'),
 ('public.employee_update_job_status(uuid,text)', 'where j.id = target_job_id', 'where j.id = target_job_id and coalesce(public.billing_feature_allowed(j.business_id,''core''),false)'),
 ('public.employee_set_job_photo(uuid,text,text)', 'if target_business_id is null then', 'if target_business_id is null or not coalesce(public.billing_feature_allowed(target_business_id,''core''),false) then')
 ) AS v(signature,old_guard,new_guard) LOOP
   SELECT pg_get_functiondef(r.signature::regprocedure) INTO old_def;
   IF old_def IS NULL OR (length(old_def)-length(replace(old_def,r.old_guard,'')))<>length(r.old_guard) THEN
     RAISE EXCEPTION 'Unexpected guard for %',r.signature;
   END IF;
   new_def := replace(old_def,r.old_guard,r.new_guard);
   EXECUTE new_def;
 END LOOP;
END $patch$;
