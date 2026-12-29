// Import only in a disconnected, disposable schema rehearsal. No network client or connection parameters.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const scripts = ["isolated-workflow", "isolated-role-access", "isolated-billing"];
const read = name => readFileSync(new URL(name, import.meta.url), "utf8");
const empty = async db => {
  const { rows: [check] } = await db.query(
    "select current_setting('fieldhero.isolated_test',true)='yes' and " +
    "not exists(select from auth.users) and not exists(select from public.businesses) and " +
    "not exists(select from public.subscription_payment_ledger) as ready"
  );
  assert.equal(check.ready, true, "Use an empty, explicitly marked, isolated restore");
};

export async function runRoleChecks(db) {
  await empty(db);
  const baseline = read("../docs/release-checks/role-baseline.sql");
  const results = await db.exec(baseline);
  const [initial] = results.flatMap(result => result.rows);
  assert.equal(initial.matches_review, true, "The local permission baseline has changed. Review it first.");
  const { rows: expected } = await db.query(
    "select oid::text as id, proname::text as name, oidvectortypes(proargtypes) as args " +
    "from pg_proc where pronamespace='public'::regnamespace and prokind='f' and prosecdef " +
    "and has_function_privilege('authenticated',oid,'execute') order by proname,3"
  );
  assert.equal(expected.length, 82);
  const calls = new Map(expected.map(row => [row.id, { name:row.name, args:row.args, exercises:[] }]));
  for (const script of scripts) {
    const source = read("./" + script + ".sql");
    assert.match(source, /^begin;\s*$/m);
    assert.match(source, /rollback;\s*$/i);
    // Read statistics inside the transaction. Keep the fixture guard and always roll back in finally.
    const exercise = source.replace(/^begin;\s*$/m, "").replace(/rollback;\s*$/i, "");
    const snapshot = async () => {
      const {rows} = await db.query(
        "select funcid::text as id, calls::int as n from pg_stat_xact_user_functions where schemaname='public'"
      );
      return new Map(rows.map(row => [row.id, row.n]));
    };
    try {
      await db.exec("begin; set local track_functions='all'");
      // Some local runtimes retain unflushed counts between transactions.
      const before = await snapshot();
      await db.exec(exercise);
      const after = await snapshot();
      for (const [id,n] of after) {
        if (n > (before.get(id) ?? 0)) calls.get(id)?.exercises.push(script);
      }
    } finally {
      await db.exec("rollback");
      await empty(db);
    }
  }
  const evidence = [...calls.values()];
  const missed = evidence.filter(x=>!x.exercises.length).map(x=>x.name+"("+x.args+")");
  assert.deepEqual(missed, [], "Expected a recorded call for every reviewed function");
  return evidence;
}
