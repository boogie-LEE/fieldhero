-- Additive: preserve tenant/role policies, payment history, and billing entitlements.
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '60s';
CREATE INDEX IF NOT EXISTS fh_fk_hq_recovery_evidence_1 ON fieldhero_private.hq_recovery_evidence (backup_id);
CREATE INDEX IF NOT EXISTS fh_fk_live_shift_locations_2 ON fieldhero_private.live_shift_locations (entry_id);
CREATE INDEX IF NOT EXISTS fh_fk_owner_testing_entitlements_3 ON fieldhero_private.owner_testing_entitlements (business_id);
CREATE INDEX IF NOT EXISTS fh_fk_whatsapp_outbox_4 ON fieldhero_private.whatsapp_outbox (business_id, customer_id);
CREATE INDEX IF NOT EXISTS fh_fk_announcement_push_devices_5 ON public.announcement_push_devices (business_id, user_id);
CREATE INDEX IF NOT EXISTS fh_fk_announcement_reads_6 ON public.announcement_reads (business_id, announcement_id);
CREATE INDEX IF NOT EXISTS fh_fk_announcement_reads_7 ON public.announcement_reads (user_id);
CREATE INDEX IF NOT EXISTS fh_fk_assistant_conversations_8 ON public.assistant_conversations (actor);
CREATE INDEX IF NOT EXISTS fh_fk_attendance_locations_9 ON public.attendance_locations (business_id, employee_id);
CREATE INDEX IF NOT EXISTS fh_fk_attendance_locations_10 ON public.attendance_locations (business_id);
CREATE INDEX IF NOT EXISTS fh_fk_business_invites_11 ON public.business_invites (invited_by);
CREATE INDEX IF NOT EXISTS fh_fk_chat_messages_12 ON public.chat_messages (business_id, thread_id);
CREATE INDEX IF NOT EXISTS fh_fk_chat_participants_13 ON public.chat_participants (business_id, thread_id);
CREATE INDEX IF NOT EXISTS fh_fk_chat_participants_14 ON public.chat_participants (business_id, user_id);
CREATE INDEX IF NOT EXISTS fh_fk_customer_portal_links_15 ON public.customer_portal_links (business_id, customer_id);
CREATE INDEX IF NOT EXISTS fh_fk_customers_16 ON public.customers (user_id);
CREATE INDEX IF NOT EXISTS fh_fk_employee_timesheets_17 ON public.employee_timesheets (business_id, job_id);
CREATE INDEX IF NOT EXISTS fh_fk_employees_18 ON public.employees (auth_user_id);
CREATE INDEX IF NOT EXISTS fh_fk_employees_19 ON public.employees (user_id);
CREATE INDEX IF NOT EXISTS fh_fk_inventory_movements_20 ON public.inventory_movements (business_id, job_id);
CREATE INDEX IF NOT EXISTS fh_fk_invoice_payment_history_21 ON public.invoice_payment_history (business_id, invoice_id);
CREATE INDEX IF NOT EXISTS fh_fk_invoices_22 ON public.invoices (customer_id);
CREATE INDEX IF NOT EXISTS fh_fk_invoices_23 ON public.invoices (business_id, customer_id);
CREATE INDEX IF NOT EXISTS fh_fk_invoices_24 ON public.invoices (job_id);
CREATE INDEX IF NOT EXISTS fh_fk_invoices_25 ON public.invoices (user_id);
CREATE INDEX IF NOT EXISTS fh_fk_job_checklists_26 ON public.job_checklists (business_id, job_id);
CREATE INDEX IF NOT EXISTS fh_fk_job_checklists_27 ON public.job_checklists (business_id, template_id);
CREATE INDEX IF NOT EXISTS fh_fk_job_sites_28 ON public.job_sites (business_id, job_id);
CREATE INDEX IF NOT EXISTS fh_fk_jobs_29 ON public.jobs (assigned_employee_id);
CREATE INDEX IF NOT EXISTS fh_fk_jobs_30 ON public.jobs (business_id, assigned_employee_id);
CREATE INDEX IF NOT EXISTS fh_fk_jobs_31 ON public.jobs (customer_id);
CREATE INDEX IF NOT EXISTS fh_fk_jobs_32 ON public.jobs (business_id, customer_id);
CREATE INDEX IF NOT EXISTS fh_fk_jobs_33 ON public.jobs (user_id);
CREATE INDEX IF NOT EXISTS fh_fk_leave_requests_34 ON public.leave_requests (business_id, employee_id);
CREATE INDEX IF NOT EXISTS fh_fk_offline_edit_operations_35 ON public.offline_edit_operations (business_id);
CREATE INDEX IF NOT EXISTS fh_fk_platform_support_notes_36 ON public.platform_support_notes (business_id);
CREATE INDEX IF NOT EXISTS fh_fk_quotes_37 ON public.quotes (customer_id);
CREATE INDEX IF NOT EXISTS fh_fk_quotes_38 ON public.quotes (business_id, customer_id);
CREATE INDEX IF NOT EXISTS fh_fk_quotes_39 ON public.quotes (job_id);
CREATE INDEX IF NOT EXISTS fh_fk_quotes_40 ON public.quotes (user_id);
CREATE INDEX IF NOT EXISTS fh_fk_subscription_change_requests_41 ON public.subscription_change_requests (requested_by);
CREATE INDEX IF NOT EXISTS fh_fk_subscription_checkout_attempts_42 ON public.subscription_checkout_attempts (user_id);
CREATE INDEX IF NOT EXISTS fh_fk_subscription_failure_events_43 ON public.subscription_failure_events (business_id);
CREATE INDEX IF NOT EXISTS fh_fk_subscription_payment_ledger_44 ON public.subscription_payment_ledger (business_id);
CREATE INDEX IF NOT EXISTS fh_fk_subscription_retired_links_45 ON public.subscription_retired_links (business_id);
CREATE INDEX IF NOT EXISTS fh_fk_support_replies_46 ON public.support_replies (ticket_id);
CREATE INDEX IF NOT EXISTS fh_fk_support_tickets_47 ON public.support_tickets (business_id);
CREATE INDEX IF NOT EXISTS fh_fk_workspace_export_audit_48 ON public.workspace_export_audit (business_id);
ALTER POLICY fieldhero_tenant_select ON public.employees USING ((can_manage_business(business_id) OR ((auth_user_id = (SELECT auth.uid())) AND is_business_member(business_id))));
ALTER POLICY receipt_read ON public.announcement_reads USING ((is_business_member(business_id) AND ((user_id = (SELECT auth.uid())) OR can_manage_business(business_id))));
ALTER POLICY attendance_read ON public.attendance_locations USING ((billing_feature_allowed(business_id, 'pro'::text) AND (can_manage_business(business_id) OR (EXISTS ( SELECT 1
   FROM employees e
  WHERE ((e.business_id = attendance_locations.business_id) AND (e.id = attendance_locations.employee_id) AND (e.auth_user_id = (SELECT auth.uid())) AND e.active))))));
ALTER POLICY leave_read ON public.leave_requests USING ((fieldhero_private.employee_feature(business_id, 'leave'::text, 'pro'::text) AND (can_manage_business(business_id) OR (requested_by = (SELECT auth.uid())))));
ALTER POLICY tickets_read ON public.support_tickets USING ((is_platform_admin() OR ((requester = (SELECT auth.uid())) AND is_business_member(business_id))));
ALTER POLICY permission_read ON public.employee_feature_permissions USING ((is_business_member(business_id) AND ((user_id = (SELECT auth.uid())) OR (EXISTS ( SELECT 1
   FROM business_members m
  WHERE ((m.business_id = employee_feature_permissions.business_id) AND (m.user_id = (SELECT auth.uid())) AND (m.role = 'owner'::text)))))));
ALTER POLICY audit_read ON public.workspace_audit_events USING ((EXISTS ( SELECT 1
   FROM business_members m
  WHERE ((m.business_id = workspace_audit_events.business_id) AND (m.user_id = (SELECT auth.uid())) AND (m.role = 'owner'::text)))));
ALTER POLICY assistant_history_read ON public.assistant_conversations USING (((actor = (SELECT auth.uid())) AND can_manage_business(business_id) AND billing_feature_allowed(business_id, 'enterprise'::text)));
CREATE OR REPLACE FUNCTION public.workspace_financial_summary(p_business uuid, p_from date DEFAULT NULL, p_to date DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = ''
AS $$
DECLARE result jsonb; cutoff_start timestamptz; cutoff_end timestamptz;
BEGIN
  IF NOT coalesce(public.can_manage_business(p_business),false) OR NOT coalesce(public.billing_feature_allowed(p_business,'pro'),false) THEN
    RAISE EXCEPTION 'Financial reports require manager access and an eligible plan' USING ERRCODE='42501';
  END IF;
  IF p_from IS NOT NULL AND p_to IS NOT NULL AND p_from > p_to THEN RAISE EXCEPTION 'Invalid reporting dates'; END IF;
  cutoff_start := p_from::timestamp AT TIME ZONE 'Africa/Johannesburg';
  cutoff_end := (p_to + 1)::timestamp AT TIME ZONE 'Africa/Johannesburg';
  WITH issued AS (
    SELECT i.id, i.total, i.amount_paid FROM public.invoices i
    WHERE i.business_id=p_business AND i.status NOT IN ('draft','void','cancelled')
    AND (cutoff_start IS NULL OR i.created_at>=cutoff_start) AND (cutoff_end IS NULL OR i.created_at<cutoff_end)
  ), inv AS (
    SELECT count(*) AS invoice_count, coalesce(sum(total),0) AS invoiced, coalesce(sum(amount_paid),0) AS received,
      coalesce(sum(greatest(total-amount_paid,0)),0) AS outstanding FROM issued
  ), quo AS (
    SELECT count(*) AS quote_count, coalesce(sum(total),0) AS quoted FROM public.quotes
    WHERE business_id=p_business AND (cutoff_start IS NULL OR created_at>=cutoff_start) AND (cutoff_end IS NULL OR created_at<cutoff_end)
  ), job AS (
    SELECT count(*) AS job_count, count(*) FILTER(WHERE status IN ('scheduled','in-progress')) AS active_jobs,
      count(*) FILTER(WHERE status='completed') AS completed_jobs, coalesce(sum(estimated_hours*labor_rate),0) AS estimated_revenue,
      coalesce(sum(material_cost),0) AS materials FROM public.jobs
    WHERE business_id=p_business AND (cutoff_start IS NULL OR created_at>=cutoff_start) AND (cutoff_end IS NULL OR created_at<cutoff_end)
  ), pay AS (
    SELECT count(*) AS payment_count, coalesce(sum(amount_change),0) AS recorded_payments FROM public.invoice_payment_history
    WHERE business_id=p_business AND (cutoff_start IS NULL OR recorded_at>=cutoff_start) AND (cutoff_end IS NULL OR recorded_at<cutoff_end)
  ), exp AS (
    SELECT count(*) AS expense_count, coalesce(sum(amount),0) AS expenses FROM public.expenses
    WHERE business_id=p_business AND (p_from IS NULL OR incurred_on>=p_from) AND (p_to IS NULL OR incurred_on<=p_to)
  ), journals AS (
    SELECT invoice_id, sum(amount_change) AS recorded FROM public.invoice_payment_history WHERE business_id=p_business GROUP BY invoice_id
  ), gaps AS (
    SELECT i.invoice_number, round(coalesce(i.amount_paid,0)-coalesce(j.recorded,0),2) AS difference
    FROM public.invoices i LEFT JOIN journals j ON i.id=j.invoice_id
    WHERE i.business_id=p_business AND i.status NOT IN ('draft','void','cancelled')
  ), recon AS (
    SELECT count(*) FILTER(WHERE difference<>0) AS affected_invoices,
      coalesce(sum(difference),0) AS reconciliation_net, coalesce(sum(abs(difference)),0) AS reconciliation_absolute
    FROM gaps
  )
  SELECT to_jsonb(inv)||to_jsonb(quo)||to_jsonb(job)||to_jsonb(pay)||to_jsonb(exp)||to_jsonb(recon) INTO result
  FROM inv,quo,job,pay,exp,recon;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.workspace_financial_summary(uuid,date,date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.workspace_financial_summary(uuid,date,date) TO authenticated;
