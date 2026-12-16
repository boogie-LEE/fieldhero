-- PROPOSAL ONLY: review and generate a tracked migration in an isolated Supabase environment.
-- Never apply this automatically to production. Existing checkout rows remain null.
begin;
alter table public.subscription_checkout_attempts
 add column if not exists consent_version text,
 add column if not exists consent_at timestamptz;
alter table public.subscription_checkout_attempts
 add constraint subscription_checkout_consent_pair_check
 check ((consent_version is null and consent_at is null) or
 (consent_version is not null and consent_at is not null and length(consent_version) between 1 and 100));
-- Verify existing RLS, no client write grants, service-only reserve/settle, and migration compatibility.
commit;
