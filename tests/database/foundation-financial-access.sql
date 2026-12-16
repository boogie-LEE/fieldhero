-- Read only, safe to run against an authorised database. Temporary claims reset by rollback.
BEGIN READ ONLY;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
SET LOCAL ROLE authenticated;
DO $check$ BEGIN
  BEGIN
    PERFORM public.workspace_financial_summary('00000000-0000-4000-8000-000000000002'::uuid,NULL,NULL);
    RAISE EXCEPTION 'Nonmember financial summary was improperly accessible';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $check$;
ROLLBACK;
