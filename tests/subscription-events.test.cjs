// Execute the checked-in Edge handler with a closed, in-memory provider and database.
// Fictional credentials only. No environment, network or hosted service is used.
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {createHmac,webcrypto}=require("node:crypto");
const vm=require("node:vm");
const source=readFileSync("supabase/functions/subscription-billing/index.ts","utf8")
 .replace(/^import \{createClient\} from "npm:@supabase\/supabase-js@[^"]+";/,"");
function transpile(code){
 const {stripTypeScriptTypes}=require("node:module");
 if(stripTypeScriptTypes)return stripTypeScriptTypes(code);
 const ts=require("typescript");
 return ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
}
const js=transpile(source);
const prices={starter:19900,pro:49900,enterprise:99900};
const business="00000000-0000-4000-8000-000000000031",userId="00000000-0000-4000-8000-000000000032";
const key="sk_live_"+"offline-fixture-only";
const date="2026-12-01T12:00:00Z",next="2027-01-01T12:00:00Z";
const config={PAYSTACK_LIVE_SECRET_KEY:key};
const plans={};
for(const [tier,amount] of Object.entries(prices)){
 config["PAYSTACK_"+tier.toUpperCase()+"_PLAN"]="PLN_"+tier;
 plans[tier]={id:15,plan_code:"PLN_"+tier,amount,currency:"ZAR",interval:"monthly",domain:"live",invoice_limit:0};
}
function fixture(tier="starter",options={}){
 const settings={...config,...options.env},warnings=[];
 const plan={...plans[tier]},amount=prices[tier],reference="fh-sub-fixture-"+tier;
 const customer={id:42,email:"owner@example.invalid",customer_code:"CUS_fixture"};
 const authorization={authorization_code:"fictional"};
 const tx={domain:"live",status:"success",paid_at:date,amount,currency:"ZAR",reference,customer,
   authorization,plan_object:plan,metadata:{purpose:"fieldhero_subscription",business_id:business,user_id:userId}};
 const sub={subscription_code:"SUB_fixture",domain:"live",status:"active",createdAt:date,amount,customer,plan,authorization,next_payment_date:next};
 const attempt={business_id:business,user_id:userId,plan:tier,amount,provider_plan:plan.plan_code,reference,email:customer.email,state:"pending"};
 const link={...attempt,subscription_code:sub.subscription_code,customer_code:customer.customer_code};
 const rows={business_members:{business_id:business,user_id:userId,role:"owner"},subscription_checkout_attempts:attempt,provider_subscription_links:link,subscription_payment_ledger:null};
 const writes=[],lookups=[];
 const db={
  auth:{getUser:async()=>({data:{user:{id:userId,email:customer.email}}})},
  from(table){
   if(!Object.hasOwn(rows,table))throw Error("Unexpected table");
   const filters=[];
   return {select(){return this},eq(k,v){filters.push([k,v]);return this},
    async maybeSingle(){const row=rows[table];return {data:row&&filters.every(([k,v])=>Object.hasOwn(row,k)&&row[k]===v)?row:null}}};
  },
  async rpc(name,args){
    writes.push({name,args});
    if(name==="settle_subscription_payment"){
      if(args.p_initial)attempt.state="paid";
      rows.subscription_payment_ledger={reference:args.p_reference};
    }
    return {data:true};
  }
 };
 const send=async (url,opt)=>{
   const u=new URL(url);
   if(u.origin!=="https://api.paystack.co"||opt.method!=="GET"||opt.headers.Authorization!=="Bearer "+key)throw Error("Unexpected request");
   lookups.push(u.pathname);
   if(options.providerError)throw Error(options.providerError);
   if(options.httpStatus)return Response.json({status:false,message:"provider-private-text"},{status:options.httpStatus});
   const planRow=Object.values({...plans,[tier]:plan}).find(p=>u.pathname==="/plan/"+p.plan_code);
   const data=planRow||({
    ["/transaction/verify/"+tx.reference]:tx,
    "/subscription":[sub],["/subscription/"+sub.subscription_code]:sub
   })[u.pathname];
   if(!data)throw Error("Unknown provider route");
   return Response.json({status:true,data});
 };
 let handle;
 vm.runInNewContext(js,{Deno:{env:{get:n=>settings[n]},serve:f=>{handle=f}},createClient:()=>db,fetch:send,
   Response,URL,crypto:webcrypto,TextEncoder,AbortSignal,console:{warn(...args){warnings.push(args)}}});
 const invoke=(data,headers)=>handle(new Request("https://edge.invalid/",{method:"POST",headers,body:JSON.stringify(data)}));
 const hook=(event,data,signingKey=key)=>{
   const body={event,data:{domain:"live",...data}};
   const signature=createHmac("sha512",signingKey).update(JSON.stringify(body)).digest("hex");
   return invoke(body,{"x-paystack-signature":signature});
 };
 const action=(action,fields={})=>invoke({action,business,...fields},{authorization:"Bearer fictional"});
 return {tx,sub,attempt,hook,action,plan,writes,lookups,rows,warnings};
}
test("only matching monthly ZAR plans are available to owners",async()=>{
 const f=fixture("pro");
 assert.deepEqual((await (await f.action("config")).json()).ready,{starter:true,pro:true,enterprise:true});
 for(const [field,bad] of [["currency","USD"],["amount",49901],["interval","annually"],["domain","test"],["invoice_limit",2]]){
  const good=f.plan[field];f.plan[field]=bad;
  assert.deepEqual((await (await f.action("config")).json()).ready,{starter:true,pro:false,enterprise:true});
  f.plan[field]=good;
 }
 f.rows.business_members.role="employee";
 assert.equal((await f.action("config")).status,403);
 assert.equal(f.writes.length,0);
});
for(const [tier,cents] of Object.entries(prices)){
 test(tier+" initial payment settles once across webhook and callback",async()=>{
   const f=fixture(tier),reference=f.tx.reference;
   assert.equal((await f.hook("charge.success",{reference})).status,200);
   assert.equal((await f.action("verify",{reference})).status,200);
   assert.equal((await f.hook("charge.success",{reference})).status,200);
   assert.equal(f.writes.length,1);
   const {name,args}=f.writes[0];
   assert.equal(name,"settle_subscription_payment");
   assert.equal(args.p_plan,tier);assert.equal(args.p_amount,cents);
   assert.equal(args.p_business,business);assert.equal(args.p_period_end,next);
   assert.equal(args.p_initial,true);assert.equal(args.p_reference,reference);
 });
 test(tier+" renewal verifies the payment and ignores duplicate invoices",async()=>{
   const f=fixture(tier);
   f.tx.reference="renewal-"+tier;
   const invoice={paid:true,status:"success",subscription:{subscription_code:f.sub.subscription_code},transaction:{reference:f.tx.reference}};
   for(let i=0;i<2;i++)assert.equal((await f.hook("invoice.update",invoice)).status,200);
   assert.equal(f.writes.length,1);assert.equal(f.writes[0].name,"settle_subscription_payment");
   const args=f.writes[0].args;
   assert.equal(args.p_initial,false);assert.equal(args.p_amount,cents);
   assert.equal(args.p_plan,tier);assert.equal(args.p_reference,f.tx.reference);
   assert.equal(args.p_business,business);assert.equal(args.p_period_end,next);
 });
}
test("unverified and mismatched events grant no subscription",async()=>{
 const first=fixture(),ref={reference:first.tx.reference};
 assert.equal((await first.hook("charge.success",ref,"wrong-fixture")).status,401);
 assert.equal((await first.hook("charge.success",{...ref,domain:"test"})).status,400);
 assert.equal(first.lookups.length,0);assert.equal(first.writes.length,0);
 for(const mismatch of [{status:"failed"},{currency:"USD"},{amount:1},{domain:"test"},{metadata:{}}]){
   const f=fixture();Object.assign(f.tx,mismatch);
   assert.equal((await f.hook("charge.success",ref)).status,503);
   assert.equal(f.writes.length,0);
 }
});
test("failed collection records only a failure, without settling the invoice",async()=>{
 const f=fixture(),sub=f.sub.subscription_code;
 const data={subscription:{subscription_code:sub},invoice_code:"INV_fixture"};
 assert.equal((await f.hook("invoice.payment_failed",data)).status,503);
 assert.equal((await f.hook("invoice.payment_failed",{...data,updated_at:date})).status,200);
 assert.equal(f.writes.length,1);
 assert.equal(f.writes[0].name,"record_subscription_failure");
 assert.equal(f.writes[0].args.p_subscription,sub);
 assert.equal(f.writes[0].args.p_failed_at,date);
});
test("non-renewal and cancellation must match provider state",async()=>{
 for(const [event,status] of [["subscription.not_renew","non-renewing"],["subscription.disable","cancelled"]]){
   const f=fixture(),data={subscription_code:f.sub.subscription_code};
   assert.equal((await f.hook(event,data)).status,200);
   assert.equal(f.writes.length,0);
   f.sub.status=status;
   assert.equal((await f.hook(event,data)).status,200);
   assert.equal(f.writes.length,1);assert.equal(f.writes[0].name,"mark_subscription_cancelled");
   assert.equal(f.writes[0].args.p_business,business);
   assert.equal(f.writes[0].args.p_subscription,data.subscription_code);
 }
});

test("plan diagnostics report only the tier and match flags",async()=>{
 const f=fixture("pro");
 f.plan.amount=49901;
 f.plan.privateNote="provider-private-text";
 const result=await (await f.action("config")).json();
 assert.deepEqual(result.ready,{starter:true,pro:false,enterprise:true});
 const [label,tier,flags]=f.warnings[0];
 assert.equal(label,"Billing plan mismatch");
 assert.equal(tier,"pro");
 assert.deepEqual(JSON.parse(flags),{
  codeMatches:true,live:true,amountMatches:false,currencyMatches:true,monthly:true,unlimited:true
 });
 assert.deepEqual(f.warnings[1],["Billing validation failed","pro","Live plan configuration does not match FieldHero prices"]);
 assert.equal(f.warnings.length,2);
 assert.doesNotMatch(JSON.stringify(f.warnings),/PLN_|CUS_|@|sk_live_|provider-private-text|49901/);
 assert.equal(f.writes.length,0);
});
test("provider errors keep status codes and omit response bodies and runtime details",async()=>{
 const unavailable={starter:false,pro:false,enterprise:false};
 for(const options of [{httpStatus:503},{providerError:"provider-private-text "+key}]){
  const f=fixture("starter",options);
  const result=await (await f.action("config")).json();
  assert.deepEqual(result.ready,unavailable);
  const warnings=f.warnings.filter(([name])=>name==="Billing validation failed");
  assert.equal(warnings.length,3);
  assert.ok(warnings.every(([,tier,detail])=>Object.hasOwn(prices,tier)&&
   detail===(options.httpStatus?"Paystack request could not be completed":"Network or runtime failure")));
  assert.equal(f.warnings.filter(([name,status])=>name==="Billing gateway HTTP status"&&status===503).length,options.httpStatus?3:0);
  assert.doesNotMatch(JSON.stringify([result,f.warnings]),/PLN_|CUS_|@|sk_live_|provider-private-text/);
  assert.equal(f.writes.length,0);
 }
});
test("test credentials disable every live plan without making provider requests",async()=>{
 const f=fixture("starter",{env:{PAYSTACK_LIVE_SECRET_KEY:"sk_test_"+"fixture"}});
 const result=await (await f.action("config")).json();
 assert.deepEqual(result.ready,{starter:false,pro:false,enterprise:false});
 assert.deepEqual(f.warnings,[["Billing live key prefix invalid"]]);
 assert.equal(f.lookups.length,0);assert.equal(f.writes.length,0);
});
test("a refund or dispute stays pending for manual review and never settles a payment",async()=>{
 for(const event of ["refund.processed","charge.dispute.create"]){
  const f=fixture();
  const response=await f.hook(event,{reference:f.tx.reference});
  assert.equal(response.status,503);
  assert.equal((await response.json()).error,"Manual payment review required");
  assert.equal(f.writes.length,0);
 }
});
