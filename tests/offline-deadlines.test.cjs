const test=require("node:test"), assert=require("node:assert/strict"),ts=require("typescript");
const source=require("node:fs").readFileSync("lib/offline-lease.ts","utf8");
const target={};
new Function("exports",ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(target);
const now=Date.parse("2026-12-21T00:00:00Z"),hour=3600000;
const policy={active:true,enterprise:true,status:"trial",trial_ends_at:new Date(now+hour).toISOString(),period_end:new Date(now+48*hour).toISOString()};
test("trial and pilot offline access end at their trial deadline even with a later paid field",()=>{
 for(const status of ["trial","trialing"]){
  assert.equal(target.offlineLeaseEnd({...policy,status},"owner",now),now+hour);
  assert.equal(target.offlineLeaseEnd({...policy,status,trial_ends_at:null},"owner",now),null);
  assert.equal(target.offlineLeaseEnd({...policy,status},"owner",now+hour),null);
 }
});
test("paid access is capped and cannot borrow a trial date",()=>{
 assert.equal(target.offlineLeaseEnd({...policy,status:"active"},"manager",now),now+8*hour);
 assert.equal(target.offlineLeaseEnd({...policy,status:"active",period_end:null},"manager",now),null);
 assert.equal(target.offlineLeaseEnd({...policy,active:false},"owner",now),null);
 assert.equal(target.offlineLeaseEnd({...policy,enterprise:false},"manager",now),null);
});
