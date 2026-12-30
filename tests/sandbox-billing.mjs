// Node 22.18+ or Node 24. No network requests, real credentials, or database writes.
import {test} from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {handler} from "../supabase/functions/sandbox-billing/handler.ts";
const project="https://eeadtdwzcwdjpcnwasie.supabase.co";
const url=project+"/functions/v1/sandbox-billing";
const key="sk_test_"+"fixture",service="fixture-operator",signing="whsec_"+"fixture";
const ref="fh-test-"+"a".repeat(32);
const operator={authorization:"Bearer "+service};
const prices={starter:19900,pro:49900,enterprise:99900};
const signature=(k,raw)=>createHmac("sha512",k).update(raw).digest("hex");
function fixture(tier="starter",env={},mutate=()=>{}){
 const config={SUPABASE_URL:project,SUPABASE_SERVICE_ROLE_KEY:service,PAYSTACK_TEST_SECRET_KEY:key,...env};
 const plan={id:12,name:"FieldHero "+tier,domain:"test",plan_code:"PLN_"+tier,amount:prices[tier],interval:"monthly",currency:"ZAR",invoice_limit:0};
 const a={business_id:"fixture",reference:ref,amount:prices[tier],plan:tier,provider_plan:plan.plan_code,state:"pending"};
 const t={domain:"test",reference:ref,status:"success",currency:"ZAR",amount:prices[tier],paid_at:new Date().toISOString(),
   customer:{email:"fieldhero-fixture@example.com",customer_code:"CUS_fixture",id:15},
   plan_object:plan,metadata:{business_id:"fixture",purpose:"fieldhero_sandbox",tier},authorization:{authorization_code:"fixture"}};
 const sub={plan,customer:t.customer,authorization:t.authorization,domain:"test",createdAt:t.paid_at,subscription_code:"SUB_fixture",
   next_payment_date:new Date(Date.now()+30*86400000).toISOString(),status:"active",amount:t.amount};
 const list=[sub],calls=[],settled=[],initialized=[],changes=[];
 const renewal={...t,reference:"renewal-"+tier};
 const subscription={...a,initial_ref:ref,current:true,period_end:t.paid_at};
 mutate({a,t,sub,plan,list,renewal,subscription});
 const send=async(input,opts)=>{
   const path=new URL(input).pathname,body=opts.body&&JSON.parse(opts.body);
   calls.push(path);
   if(input.startsWith(project+"/rest/v1/rpc/sandbox_")){
     assert.equal(opts.headers.Authorization,"Bearer "+service);
     if(path.endsWith("reserve")||path.endsWith("checkout"))return Response.json(a);
     if(path.endsWith("subscription"))return Response.json(subscription);
     if(path.endsWith("record_event")){
       if(changes.some(c=>c.p_kind===body.p_kind&&c.p_reference===body.p_reference))return Response.json(false);
       changes.push(body);
       return Response.json(true);
     }
     if(path.endsWith("settle")){
       settled.push(body);
       a.state=body.p_status==="success"?"paid":"failed";
       return Response.json(true);
     }
   }
   assert.equal(new URL(input).origin,"https://api.paystack.co");
   assert.equal(opts.headers.Authorization,"Bearer "+key);
   if(path==="/plan")return Response.json({status:true,data:[plan]});
   if(path==="/transaction/initialize"){
     initialized.push(body);
     return Response.json({status:true,data:{reference:ref,authorization_url:"https://checkout.paystack.com/test"}});
   }
   if(path==="/transaction/verify/renewal-"+tier)return Response.json({status:true,data:renewal});
   if(path==="/transaction/verify/"+ref)return Response.json({status:true,data:t});
   if(path==="/subscription")return Response.json({status:true,data:list});
   if(path==="/subscription/SUB_fixture")return Response.json({status:true,data:sub});
   throw Error("Unexpected call");
 };
 const handle=handler(n=>config[n]||"",send);
 const post=(data,headers=operator,path="")=>handle(new Request(url+path,{method:"POST",headers,body:JSON.stringify(data)}));
 const event={event:"charge.success",data:{domain:"test",reference:ref}};
 const hook=()=>post(event,{"x-paystack-signature":signature(key,JSON.stringify(event))},"/webhook");
 const callback=()=>handle(new Request(url+"/callback?reference="+ref));
 const notify=(event,data)=>post({event,data},{"x-paystack-signature":signature(key,JSON.stringify({event,data}))},"/webhook");
 return {handle,post,hook,callback,event,calls,settled,initialized,changes,notify,sub,renewal};
}
for(const [tier,amount] of Object.entries(prices)){
 test(tier+" initializes once at the expected test price and reconciles signed webhook and callback",async()=>{
   const f=fixture(tier);
   const r=await f.post({action:"initialize",plan:tier,amount:1});
   assert.equal(r.status,200);assert.equal(f.initialized.length,1);
   assert.equal(f.initialized[0].amount,amount);assert.equal(f.initialized[0].plan,"PLN_"+tier);
   assert.equal(f.initialized[0].currency,"ZAR");assert.equal(f.initialized[0].callback_url,url+"/callback");
   assert.equal((await f.hook()).status,200);assert.equal((await (await f.callback()).json()).duplicate,true);
   assert.equal(f.settled.length,1);assert.equal(f.settled[0].p_amount,amount);assert.equal(f.settled[0].p_tier,tier);
   assert.equal(f.settled[0].p_status,"success");assert.equal(f.settled[0].p_domain,"test");
 });
}
test("no provider or DB request outside beta, without test credentials or with a live prefix",async()=>{
 for(const env of [{SUPABASE_URL:"https://example.invalid"},{PAYSTACK_TEST_SECRET_KEY:""},{PAYSTACK_TEST_SECRET_KEY:"sk_live_"+"fixture"}]){
   const f=fixture("starter",env);
   assert.ok([403,503].includes((await f.post({action:"initialize",plan:"starter"})).status));
   assert.equal(f.calls.length,0);
 }
});
test("operator, tier and event validation precede provider calls",async()=>{
 const f=fixture();
 assert.equal((await f.post({action:"initialize",plan:"starter"},{})).status,401);
 assert.equal((await f.post({action:"initialize",plan:"constructor"})).status,400);
 assert.equal((await f.post(f.event,{"x-paystack-signature":"0".repeat(128)},"/webhook")).status,401);
 assert.equal(f.calls.length,0);
});
test("dual headers use the configured test API key in legacy mode and settle once",async()=>{
 const f=fixture();
 const raw=JSON.stringify(f.event);
 const ts=Math.floor(Date.now()/1000);
 const headers={
   "x-paystack-signature":signature(key,raw),
   "paystack-signature":"t="+ts+",v1=whk_fixture:"+signature(signing,ts+"."+raw)
 };
 for(const invalid of ["","0".repeat(128)]){
   assert.equal((await f.post(f.event,{...headers,"x-paystack-signature":invalid},"/webhook")).status,401);
 }
 assert.equal((await f.post({...f.event,extra:1},headers,"/webhook")).status,401);
 assert.equal(f.calls.length,0);
 assert.equal((await f.post(f.event,headers,"/webhook")).status,200);
 assert.equal((await (await f.post(f.event,headers,"/webhook")).json()).duplicate,true);
 assert.equal(f.settled.length,1);
});
test("a valid legacy signature never overrides a configured signing secret",async()=>{
 const f=fixture("starter",{PAYSTACK_TEST_WEBHOOK_SECRET:signing});
 const raw=JSON.stringify(f.event);
 const ts=Math.floor(Date.now()/1000);
 const both=(stamp,secret=signing)=>({
   "x-paystack-signature":signature(key,raw),
   "paystack-signature":"t="+stamp+",v1=whk_fixture:"+signature(secret,stamp+"."+raw)
 });
 for(const headers of [both(ts-601),both(ts,"wrong"),both(ts+601)]){
   assert.equal((await f.post(f.event,headers,"/webhook")).status,401);
 }
 assert.equal(f.calls.length,0);
 const misconfigured=fixture("starter",{PAYSTACK_TEST_WEBHOOK_SECRET:"invalid"});
 assert.equal((await misconfigured.post(f.event,both(ts),"/webhook")).status,401);
 assert.equal(misconfigured.calls.length,0);
 assert.equal((await f.post(f.event,both(ts),"/webhook")).status,200);
 assert.equal(f.settled.length,1);
});
test("timestamped signatures require fresh, signed raw bodies with no downgrade",async()=>{
 const f=fixture("pro",{PAYSTACK_TEST_WEBHOOK_SECRET:signing});
 const signed=(ts,data=f.event)=>f.post(data,{"paystack-signature":"t="+ts+",v1=whk_fixture:"+signature(signing,ts+"."+JSON.stringify(f.event))},"/webhook");
 const now=Math.floor(Date.now()/1000);
 assert.equal((await signed(now-601)).status,401);
 assert.equal((await signed(now,{...f.event,x:1})).status,401);
 assert.equal((await f.hook()).status,401);
 assert.equal((await signed(now)).status,200);assert.equal(f.settled.length,1);
});
test("wrong plan or amount never initializes",async()=>{
 for(const change of [{domain:"live"},{amount:19901},{currency:"USD"},{interval:"weekly"},{invoice_limit:3}]){
   const f=fixture("starter",{},({plan})=>Object.assign(plan,change));
   assert.equal((await f.post({action:"initialize",plan:"starter"})).status,409);
   assert.equal(f.initialized.length,0);
 }
});
test("a signed event cannot override mismatched verification or an ambiguous subscription",async()=>{
 for(const change of [
    ({t})=>t.domain="live",({t})=>t.reference="unexpected",({t})=>t.currency="USD",({t})=>t.amount=1,
    ({t})=>t.customer.email="unrelated@example.com",({t})=>t.metadata.business_id="other",
    ({t})=>t.metadata.tier="enterprise",({t})=>t.plan_object.plan_code="PLN_wrong",
    ({t})=>t.status="pending",({list})=>list.push(list[0]),({sub})=>sub.domain="live",
    ({sub})=>sub.authorization={authorization_code:"other"},({sub})=>sub.status="cancelled"
 ]){
   const f=fixture("starter",{},change);
   assert.ok((await f.hook()).status>=400);assert.equal(f.settled.length,0);
 }
});
test("a failed transaction never sends an activation",async()=>{
 const f=fixture("starter",{},({t})=>t.status="failed");
 assert.equal((await (await f.callback()).json()).verified,false);
 assert.equal(f.settled.length,1);assert.equal(f.settled[0].p_status,"failed");assert.equal(f.settled[0].p_end,null);
});

for(const [tier,amount] of Object.entries(prices)){
 test(tier+" verifies renewals independently and preserves paid time on cancellation",async()=>{
   const f=fixture(tier);
   const code={domain:"test",subscription_code:f.sub.subscription_code};
   const bill={domain:"test",invoice_code:"INV_fixture",subscription:code,amount,paid:true,status:"success",
     transaction:{reference:f.renewal.reference}};
   const event=async()=>f.notify("invoice.update",bill);
   assert.deepEqual(await (await event()).json(),{received:true,changed:true});
   assert.equal((await (await event()).json()).changed,false);
   assert.equal(f.changes.length,1);
   assert.equal(f.changes[0].p_end,f.sub.next_payment_date);
   assert.equal(f.changes[0].p_amount,amount);
   assert.ok(f.calls.includes("/transaction/verify/renewal-"+tier));
   assert.equal((await f.notify("subscription.not_renew",code)).status,503);
   f.sub.status="non-renewing";
   assert.equal((await f.notify("subscription.not_renew",code)).status,200);
   assert.equal((await f.notify("subscription.disable",code)).status,503);
   f.sub.status="cancelled";
   assert.equal((await f.notify("subscription.disable",code)).status,200);
   assert.deepEqual(f.changes.map(r=>r.p_kind),["renewed","non-renewing","cancelled"]);
   assert.ok(f.changes.slice(1).every(c=>c.p_end===null));
   assert.equal(f.settled.length,0);
 });
}
test("a failed invoice never grants time or rolls back a recovered subscription",async()=>{
 const f=fixture();
 const bill={domain:"test",invoice_code:"INV_failure",subscription:{subscription_code:f.sub.subscription_code},updatedAt:new Date().toISOString()};
 f.sub.status="attention";
 assert.equal((await f.notify("invoice.payment_failed",bill)).status,200);
 assert.equal(f.changes[0].p_kind,"failed");
 assert.equal(f.changes[0].p_end,null);
 f.sub.status="active";
 assert.equal((await (await f.notify("invoice.payment_failed",bill)).json()).ignored,true);
 assert.equal(f.changes.length,1);
});
test("only matching signed test events, subscriptions and transactions can renew",async()=>{
 const bill={domain:"test",invoice_code:"INV_fixture",subscription:{subscription_code:"SUB_fixture"},
   amount:19900,paid:true,status:"success",transaction:{reference:"renewal-starter"}};
 for(const change of [
   ({sub})=>sub.domain="live",({sub})=>sub.amount=49900,({sub})=>sub.plan.interval="weekly",
   ({sub})=>sub.customer.email="wrong",({subscription})=>subscription.current=false,
   ({renewal})=>renewal.status="failed",({renewal})=>renewal.reference="different",
   ({renewal})=>renewal.domain="live",({renewal})=>renewal.amount=99900,
   ({renewal})=>renewal.customer={customer_code:"CUS_other"},({renewal})=>renewal.currency="USD"
 ]){
   const f=fixture("starter",{},change);
   await f.notify("invoice.update",bill);
   assert.equal(f.changes.length,0);assert.equal(f.settled.length,0);
 }
 const f=fixture();
 assert.equal((await f.notify("invoice.update",{...bill,domain:"live"})).status,400);
 assert.equal((await f.post({event:"invoice.update",data:bill},{},"/webhook")).status,401);
 await f.notify("invoice.update",{...bill,transaction:{reference:ref}});
 assert.equal(f.changes.length,0);
});
