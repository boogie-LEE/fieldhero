const {test}=require("node:test");
const assert=require("node:assert/strict");
const {validate}=require("../scripts/check-feature-freeze.cjs");
const good="Freeze category: security\nProblem / scope: Preserve existing role checks\nVerification evidence: Role tests passed\nRollback plan: Revert narrowly scoped change";
test("permits properly documented maintenance, security and urgent fixes",()=>{
 for (const cat of ["bug-fix","security","performance","reliability","accessibility","maintenance","launch-readiness","documentation","incident-response","veylon-site-only"]) {
  assert.deepEqual(validate(good.replace("category: security","category: "+cat)),[]);
 }
});
test("rejects missing metadata, blank boilerplate, and new features",()=>{
 assert(validate("").length>0); assert(validate(null).length>0);
 assert(validate(good.replace("category: security","category: new-feature")).length>0);
 assert(validate(good.replace("Role tests passed","<!-- describe evidence -->")).length>0);
 assert(validate(good.replace("Role tests passed","TBD")).length>0);
 assert(validate(good.replace("Rollback plan: Revert narrowly scoped change","")).length>0);
});
test("rejects conflicting metadata and treats PR text solely as data",()=>{
 assert(validate(good+"\nFreeze category: bug-fix").length>0);
 assert.deepEqual(validate(good.replace("Role tests passed","Literal test input: $(echo example)")),[]);
});
