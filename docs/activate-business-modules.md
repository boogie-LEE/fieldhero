# Activate FieldHero business modules

The web build does not apply SQL migrations to production. Use the Supabase project's migration history to identify unapplied migrations. Back up the database, review the SQL, and apply only missing migrations in timestamp order (prefer a staging project first). Never rerun the previously installed tenant foundation.

Dependencies:
- 20261203000000_multi_tenant_foundation.sql (already installed if the multi-tenant account setup is working)
- 20261204000000_financial_release.sql
- 20261204010000_inventory.sql
- 20261204020000_quote_acceptance.sql
- 20261204030000_customer_portal.sql
- 20261204040000_timesheets.sql
- 20261204050000_inventory_admin.sql
- 20261204060000_portal_timesheet_hardening.sql

Before applying financial release, check for duplicate quote-converted invoice numbers:
```sql
select business_id, invoice_number, count(*)
from public.invoices
where invoice_number like 'INV-Q-%'
group by business_id, invoice_number
having count(*) > 1;
```
Investigate duplicates rather than deleting financial records.

## Platform operator authorization
Use the Supabase dashboard Authentication > Users to locate the exact intended operator user UUID. As the database owner, insert ONLY that UUID into platform_admins after the financial migration. Never expose a service-role secret or implement public self-promotion. Example (replace the placeholder in the SQL editor):
```sql
insert into public.platform_admins(user_id)
values ('REPLACE_WITH_VERIFIED_OPERATOR_UUID'::uuid)
on conflict do nothing;
```
Refresh the web app. The platform administration navigation item appears only after authorization. Platform admin grants access to cross-business summaries and operational support notes, not unrestricted editing of customer records. Revoke an operator by deleting their own verified UUID from platform_admins using the privileged SQL editor.

## Acceptance checks (use disposable test workspaces A and B)
- Portal: create a customer link in A, open in a signed-out browser, verify only that customer's documents and jobs; reject modified tokens; revoke the link, reload, verify denied. Revocation cannot recall data already viewed or copied. Links expire in seven days; signed-in staff status does not grant extra portal data.
- Timesheets: linked active employee starts a shift; duplicate clock-in is rejected; different employee cannot clock out the first employee; manager reviews only submitted entries; rejection requires a note; A cannot read B. Clock times are server recorded; do not treat approved hours as a payroll calculation. For deactivated employees, a manager may close an open shift.
- Inventory: create SKU, receive stock, allocate to a valid job, attempt negative stock (reject), retry same movement operation (no duplication), archive zero-stock item, restore it. Ensure users from B and ordinary employees cannot alter A's stock. Unit-cost valuation is estimated and not accounting-grade.
- Platform: ordinary business owner cannot access platform RPCs; approved operator sees directory, summaries and can add an attributed support note. Never record confidential customer secrets in support notes.
- Offline: install with connectivity, download authorized workspace, disable network, save draft, reconnect, ensure one record per draft. Verify different account cannot sync original draft.
- Run CI and repeat on a physical Android and iPhone.

No production data or credentials are supplied in this document. Real customer invoice payment collection, verified automatic subscription reconciliation and fully native mobile builds are separate outstanding work.
