# Privileged function checks

**29 December 2026 · FieldHero**

The signed-in application role could execute 82 public security-definer functions at review time. The customer portal token function also accepts anonymous callers. Its workflow test checks the customer scope, private notes and revocation. Keep the portal grant only while this feature is intended to be public.

## Compare a deployment

Run the two read-only checks in a trusted database console with catalogue access. Store only the results in release notes.

1. [Permission checks](./permissions.sql) cover row-level security, table grants, the anonymous function, the billing operations and the billing tables.
2. [Reviewed function baseline](./role-baseline.sql) compares a sorted fingerprint of function identities, arguments, results, configuration, bodies and effective execute permissions for the two application roles. This detects a change even if the count stays at 82. A change requires review. Compare the authorisation rules, tests and role assignments before accepting a new baseline. Differences in database versions can also change the rendered types or defaults.

## Run the isolated exercises

Use a fresh, disconnected local schema rehearsal with fictional accounts only. Use the existing FieldHero recovery kit's local role and schema setup, including its empty auth stand-ins. Leave account and application archives unopened. Do not pass a hosted connection. The runner needs an empty, disposable PostgreSQL-compatible instance with transaction statistics enabled, permission to track functions, a single session and the PGlite query and exec methods. Use the same schema-only simulation as the recovery exercise.

From a local Node module in the repository root, after setting up the in-memory database object `db`, run

```js
import { runRoleChecks } from "./tests/isolated-role-coverage.mjs";
await db.exec("set fieldhero.isolated_test='yes'");
const evidence = await runRoleChecks(db);
console.log(evidence.length);
```

The runner validates the baseline, measures calls using the change in each function's transaction statistics, rolls back each exercise and checks that the simulated accounts, businesses and payment ledger are empty. Use only a database that can be discarded in full if a check fails.

| Exercise | Checks |
| --- | --- |
| [Business workflow](../../tests/isolated-workflow.sql) | Quote, assignment, checklist, sign-off, invoice, adjustment, separate businesses and revocable customer link |
| [Role access](../../tests/isolated-role-access.sql) | Staff changes, delegated work, attendance, leave, messaging, inventory, assistant limits, offline retries, account recovery, billing changes and administrator session checks |
| [Billing](../../tests/isolated-billing.sql) | Synthetic payment, reversal of access at expiry, renewal, replay and cancellation across three plans |

The local run observed all 82 functions. A call may be direct, nested or an expected rejection. Coverage alone cannot confirm every role, plan, parameter or branch. The baseline excludes function ownership, underlying helper bodies, hosted login behaviour, external services and live device behaviour. Review those separately. These checks do not approve a commercial release.
