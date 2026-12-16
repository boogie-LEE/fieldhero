# FieldHero

> **Active feature freeze (16 December 2026):** stabilisation, security, reliability and launch readiness only. See [the freeze policy and release gates](docs/feature-freeze.md) before proposing changes.

FieldHero is a multi-tenant field-service business management application built with Next.js 14, TypeScript and Supabase.

Each registered business receives a separate workspace. Business membership and PostgreSQL Row Level Security (RLS) protect customers, employees, jobs, quotes, invoices and job photographs.

## Requirements

- Node.js 20 or later
- A Supabase project
- npm

## Local setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and add the public Supabase project URL and anon/publishable key:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY
   ```

   Never put the Supabase service-role key in a `NEXT_PUBLIC_*` variable or in browser code.

3. Apply the database migration in the Supabase SQL Editor:

   `supabase/migrations/20261203000000_multi_tenant_foundation.sql`

   Apply it to the FieldHero Supabase project before running the updated application. The migration creates business workspaces and memberships, creates a workspace automatically for new signups, backfills existing accounts using their legacy `user_id` values, adds business IDs to the existing business tables, installs tenant and role policies, and configures private job-photo storage.

4. Deploy the employee invitation Edge Function:

   ```bash
   supabase functions deploy invite-employee
   ```

   The function uses the Supabase-provided `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` environment variables. Keep the service-role key in Supabase Edge Function secrets only. Configure production email/SMTP in Supabase Auth so invitation messages can be delivered.

5. Start the application:

   ```bash
   npm run dev
   ```

6. Verify a production build:

   ```bash
   npm run build
   ```

## Business onboarding

- A new signup supplies a person name, business name, email and password.
- A database trigger creates the business, profile and owner membership.
- If email confirmation is enabled, the user confirms their email before signing in.
- The business owner can add an employee record and send an invitation to the same email address.
- The invitation function checks the caller's business role. An invitee is linked to the existing business when their Supabase Auth account is created from the invitation.
- Employees can see their own employee record and jobs assigned to them. Business owners, admins and managers can manage the workspace's operational and financial records.

## Data isolation

The browser uses only the Supabase anon/publishable key. Tenant access is enforced in PostgreSQL using the authenticated user ID and the business membership table. Do not disable RLS on the business tables or expose a service-role key to the browser.

Job photos are stored privately under:

`<business-id>/<job-id>/<photo-file>`

The app stores the object path in the job record and creates short-lived signed URLs for display.

## Current scope

The current reports cover invoice totals, payments received, outstanding balances, quote totals and job activity. They do not yet represent full net profit because FieldHero does not yet have a complete operating-expense ledger. Subscription checkout/recurring billing, plan enforcement and a platform-wide super-admin console also remain separate launch features; they are not falsely represented as completed here.

## Before production launch

- Apply the migration to the correct Supabase project and verify all existing records were assigned to the intended business.
- Configure Supabase Auth site URL, allowed redirect URLs, email confirmation and production SMTP.
- Add an active employee profile first, then deploy the Edge Function and test invitations with a separate employee email address.
- Test with at least two independent business accounts. Confirm that neither can read or change the other's customers, jobs, employees, quotes, invoices or storage objects.
- Test owner, manager and employee permissions separately.
- Existing job photos created before the private-storage migration may need to be re-uploaded because the new storage layout is business-scoped and private.
- Configure production environment variables in the hosting provider.
- Review subscription billing, terms, privacy policy, data retention, backups and monitoring before accepting paying customers.

## Important

The GitHub build workflow uses placeholder public Supabase values only to compile the Next.js application. A successful build does not prove that your Supabase project, Auth email delivery, Edge Function, database migration or production deployment is configured correctly. Those require testing against your own Supabase project.


### Paystack sandbox
The `/payments` page provides an owner/admin-only R10 test checkout. Configure `PAYSTACK_SECRET_KEY` with a test key. This does not settle invoices or activate subscriptions.
