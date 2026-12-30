// node --experimental-strip-types --test tests/subscription-access.mjs
import {test} from "node:test";
import assert from "node:assert/strict";
import {accessSummary,billingPlans} from "../lib/billing-plans.ts";

const base={active:false,status:"trial",plan:null,paid_plan:null,trial_ends_at:"2025-01-01",period_end:"2099-12-31"};
test("expired trial ignores a later paid-period field",()=>{
 const b=accessSummary(base);
 assert.equal(b.label,"Trial ended"); assert.equal(b.date,base.trial_ends_at); assert.equal(b.paid,false);
});
test("active trial uses the trial deadline",()=>{
 const b=accessSummary({...base,active:true,plan:"trial"});
 assert.equal(b.trial,true); assert.equal(b.date,base.trial_ends_at);assert.equal(b.paid,false);
});
test("a stale Enterprise field never labels an inactive workspace",()=>{
 for(const status of ["active","inactive","cancelled","past_due","trial"]){
   const b=accessSummary({...base,status,plan:"enterprise",paid_plan:"enterprise"});
   assert.equal(b.paid,false); assert.doesNotMatch(b.label,/Enterprise/);
 }
});
test("only matching active paid plans can be current",()=>{
 for(const p of billingPlans){
   const b={...base,active:true,status:"active",paid_plan:p.id,plan:p.id};
   assert.equal(accessSummary(b).label,p.name); assert.equal(accessSummary(b).paid,true);
   assert.equal(accessSummary({...b,paid_plan:null}).paid,false);
   assert.equal(accessSummary({...b,status:"cancelled"}).paid,true);
 }
});
test("internal and pilot entitlements are distinct from payments",()=>{
 for(const x of [{internal_testing:true},{status:"trialing"}]){
   const b=accessSummary({...base,...x,active:true,plan:"enterprise"});
   assert.equal(b.paid,false);assert.doesNotMatch(b.label,/Enterprise/);
 }
});
