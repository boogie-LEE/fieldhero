const beta="https://eeadtdwzcwdjpcnwasie.supabase.co";
const endpoint=beta+"/functions/v1/sandbox-billing";
const prices={starter:19900,pro:49900,enterprise:99900} as const;
type Tier=keyof typeof prices;
type Env=(name:string)=>string;
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{"cache-control":"no-store","referrer-policy":"no-referrer"}});
const validRef=(s:unknown):s is string=>typeof s==="string"&&/^fh-test-[a-f0-9]{32}$/.test(s);
const validTier=(s:unknown):s is Tier=>typeof s==="string"&&Object.hasOwn(prices,s);
const encoder=new TextEncoder();

async function verifyHmac(secret:string,raw:Uint8Array,hex:string){
 if(!/^[a-f0-9]{128}$/i.test(hex))return false;
 const sig=Uint8Array.from(hex.match(/../g)!,n=>parseInt(n,16));
 const k=await crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-512"},false,["verify"]);
 return crypto.subtle.verify("HMAC",k,sig,new Uint8Array(raw));
}
async function signed(h:Headers,bytes:Uint8Array,key:string,signing:string){
 // Paystack may send both headers. Pin verification to the server configuration.
 // A configured signing secret must never fall back to the test API key.
 if(!signing)return verifyHmac(key,bytes,h.get("x-paystack-signature")||"");
 const header=h.get("paystack-signature");
 if(!header||!signing.startsWith("whsec_"))return false;
 const fields=header.split(",").map(s=>s.trim());
 const t=fields.find(s=>/^t=\d+$/.test(s))?.slice(2);
 if(!t||Math.abs(Date.now()/1000-Number(t))>300)return false;
 const prefix=encoder.encode(t+".");
 const raw=new Uint8Array(prefix.length+bytes.length);
 raw.set(prefix);raw.set(bytes,prefix.length);
 for(const f of fields)if(/^v1=whk_[\w-]+:/.test(f)&&await verifyHmac(signing,raw,f.slice(f.indexOf(":")+1)))return true;
 return false;
}
function validPlan(p:any,tier:Tier){
 return p?.domain==="test"&&/^PLN_[A-Za-z0-9]+$/.test(p.plan_code)&&p.currency==="ZAR"&&
   Number(p.amount)===prices[tier]&&p.interval==="monthly"&&Number(p.invoice_limit??0)===0&&!p.is_deleted&&!p.is_archived;
}
const emailFor=(workspace:string)=>"fieldhero-"+workspace+"@example.com";

export function handler(env:Env,send:typeof fetch){
 const key=env("PAYSTACK_TEST_SECRET_KEY");
 const service=env("SUPABASE_SERVICE_ROLE_KEY");
 const signing=env("PAYSTACK_TEST_WEBHOOK_SECRET");
 const ready=env("SUPABASE_URL")===beta&&!!service&&/^sk_test_[A-Za-z0-9]+$/.test(key);
 async function rpc(fn:string,body:unknown){
   const response=await send(beta+"/rest/v1/rpc/sandbox_"+fn,{method:"POST",redirect:"error",
     headers:{Authorization:"Bearer "+service,apikey:service,"Content-Type":"application/json"},
     body:JSON.stringify(body),signal:AbortSignal.timeout(5000)});
   if(!response.ok)throw Error("Sandbox database operation failed");
   return response.json();
 }
 async function gateway(path:string,body?:unknown){
   if(!ready)throw Error("Test key required");
   const r=await send("https://api.paystack.co"+path,{method:body?"POST":"GET",redirect:"error",
      headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined,
      signal:AbortSignal.timeout(6500)});
   if(!r.ok)throw Error("Paystack unavailable");
   const j=await r.json();
   if(j.status!==true)throw Error("Paystack refused the request");
   return j.data;
 }
 async function resolvePlan(tier:Tier){
   const code=env("PAYSTACK_TEST_"+tier.toUpperCase()+"_PLAN");
   if(code){
     if(!/^PLN_[A-Za-z0-9]+$/.test(code))return null;
     const p=await gateway("/plan/"+code);
     return p?.plan_code===code&&validPlan(p,tier)?code:null;
   }
   const list=await gateway("/plan?perPage=100");
   if(!Array.isArray(list)||list.length>=100)return null;
   const matches=list.filter(p=>validPlan(p,tier)&&/fieldhero/i.test(p.name)&&String(p.name).toLowerCase().includes(tier));
   return matches.length===1?matches[0].plan_code:null;
 }
 async function initialize(tier:Tier){
   const code=await resolvePlan(tier);
   if(!code)return reply({error:"Configure a unique FieldHero test plan at the correct monthly ZAR price."},409);
   const a=await rpc("reserve",{p_tier:tier,p_provider_plan:code});
   if(!validRef(a?.reference)||a.amount!==prices[tier]||a.plan!==tier||a.provider_plan!==code)throw Error("Reservation mismatch");
   if(a.existing)return reply({reference:a.reference,error:"Verify the existing test checkout before retrying."},409);
   const t=await gateway("/transaction/initialize",{reference:a.reference,email:emailFor(a.business_id),amount:a.amount,
     currency:"ZAR",plan:code,channels:["card"],callback_url:endpoint+"/callback",
     metadata:JSON.stringify({purpose:"fieldhero_sandbox",business_id:a.business_id,tier})});
   const url=new URL(t.authorization_url);
   if(t.reference!==a.reference||url.origin!=="https://checkout.paystack.com"||url.username||url.password||url.hash)throw Error("Unsafe checkout");
   return reply({mode:"test",plan:tier,reference:a.reference,url:url.href});
 }
 async function verify(ref:string){
   const a=await rpc("checkout",{p_reference:ref});
   if(!a||!validTier(a.plan)||a.reference!==ref||a.amount!==prices[a.plan as Tier])return reply({error:"Unknown test checkout"},404);
   if(a.state==="paid")return reply({verified:true,duplicate:true});
   if(a.state!=="pending")return reply({verified:false,state:a.state});
   const t=await gateway("/transaction/verify/"+ref);
   const meta=typeof t.metadata==="string"?JSON.parse(t.metadata):t.metadata;
   if(t.domain!=="test"||t.reference!==ref||t.currency!=="ZAR"||Number(t.amount)!==a.amount||
      t.customer?.email?.toLowerCase()!==emailFor(a.business_id)||meta?.purpose!=="fieldhero_sandbox"||
      meta.business_id!==a.business_id||meta.tier!==a.plan)throw Error("Transaction mismatch");
   const args={p_reference:ref,p_workspace:a.business_id,p_tier:a.plan,p_provider_plan:a.provider_plan,
     p_domain:t.domain,p_status:t.status,p_currency:t.currency,p_amount:a.amount};
   if(t.status==="failed"){
     await rpc("settle",{...args,p_subscription:null,p_paid_at:null,p_end:null});
     return reply({verified:false,state:"failed"});
   }
   if(t.status!=="success")return reply({verified:false,state:"pending"},409);
   const plan=t.plan_object;
   const customer=Number(t.customer.id),planId=Number(plan?.id);
   const auth=t.authorization?.authorization_code;
   if(plan?.plan_code!==a.provider_plan||!Number.isSafeInteger(customer)||customer<1||!Number.isSafeInteger(planId)||planId<1||
      !auth||!/^CUS_[A-Za-z0-9]+$/.test(t.customer.customer_code)||!Number.isFinite(Date.parse(t.paid_at)))throw Error("Identity mismatch");
   const list=await gateway("/subscription?customer="+customer+"&plan="+planId+"&perPage=100");
   if(!Array.isArray(list)||list.length>=100)throw Error("Ambiguous match");
   const matches=(s:any)=>s?.customer?.customer_code===t.customer.customer_code&&s.plan?.plan_code===a.provider_plan&&
     s.authorization?.authorization_code===auth&&s.status==="active"&&/^SUB_[A-Za-z0-9]+$/.test(s.subscription_code)&&
     Math.abs(Date.parse(s.createdAt||s.created_at)-Date.parse(t.paid_at))<600000;
   const candidates=list.filter(matches);
   if(candidates.length!==1)throw Error("Awaiting unique subscription");
   const code=candidates[0].subscription_code;
   const sub=await gateway("/subscription/"+code);
   if(!matches(sub)||sub.domain!=="test"||sub.subscription_code!==code||Number(sub.amount)!==a.amount||
      Number(sub.plan.amount)!==a.amount||sub.plan.currency!=="ZAR"||sub.plan.interval!=="monthly"||
      !Number.isFinite(Date.parse(sub.next_payment_date)))throw Error("Subscription mismatch");
   const applied=await rpc("settle",{...args,p_subscription:code,p_paid_at:t.paid_at,p_end:sub.next_payment_date});
   return reply({verified:true,duplicate:!applied});
 }
 // Lifecycle events never reuse initial checkout activation. A signed notification
 // identifies the subscription. Paystack's current test records decide the change.
 async function lifecycle(event:string,d:any){
   if(!["subscription.not_renew","subscription.disable","invoice.payment_failed","invoice.update"].includes(event))
     return reply({ignored:true});
   if(d?.domain!==undefined&&d.domain!=="test")return reply({error:"Test events only"},400);
   const invoice=event.startsWith("invoice.");
   const code=invoice?d?.subscription?.subscription_code:d?.subscription_code;
   if(typeof code!=="string"||!/^SUB_[A-Za-z0-9]+$/.test(code))return reply({ignored:true});
   const a=await rpc("subscription",{p_code:code});
   if(!a||!a.current)return reply({ignored:true});
   const sub=await gateway("/subscription/"+code);
   if(!validTier(a.plan)||a.amount!==prices[a.plan as Tier]||sub?.domain!=="test"||sub.subscription_code!==code||
      sub.customer?.email?.toLowerCase()!==emailFor(a.business_id)||!/^CUS_[A-Za-z0-9]+$/.test(sub.customer?.customer_code)||
      sub.plan?.plan_code!==a.provider_plan||sub.plan?.currency!=="ZAR"||sub.plan?.interval!=="monthly"||
      Number(sub.amount)!==a.amount||Number(sub.plan?.amount)!==a.amount)
     throw Error("Sandbox subscription mismatch");
   const record=async(kind:string,time:string|null=null,ref:string|null=null,end:string|null=null)=>{
     const changed=await rpc("record_event",{p_code:code,p_workspace:a.business_id,p_plan:a.provider_plan,p_amount:a.amount,
       p_domain:sub.domain,p_currency:sub.plan.currency,p_kind:kind,p_reference:ref,
       p_invoice:invoice?d.invoice_code:null,p_time:time,p_end:end});
     return reply({received:true,changed});
   };
   if(!invoice){
     if(sub.status==="cancelled"||sub.status==="complete")return await record("cancelled");
     if(sub.status==="non-renewing"&&event==="subscription.not_renew")return await record("non-renewing");
     return reply({error:"Awaiting provider cancellation status"},503);
   }
   if(event==="invoice.payment_failed"){
     if(sub.status!=="attention")return reply({ignored:true});
     const when=d.updatedAt||d.updated_at||d.createdAt||d.created_at||d.period_start;
     if(typeof when!=="string"||!Number.isFinite(Date.parse(when)))throw Error("Invalid failure time");
     return await record("failed",when);
   }
   if(d.paid!==true||d.status!=="success")return reply({ignored:true});
   const ref=d.transaction?.reference;
   if(ref===a.initial_ref)return reply({ignored:true});
   if(typeof ref!=="string"||!/^[A-Za-z0-9.=_-]{1,150}$/.test(ref)||ref.startsWith("fh-test-")||
      !/^INV_[A-Za-z0-9]+$/.test(d.invoice_code)||Number(d.amount)!==a.amount)throw Error("Invalid invoice");
   const t=await gateway("/transaction/verify/"+encodeURIComponent(ref));
   if(t?.domain!=="test"||t.status!=="success"||t.reference!==ref||t.currency!=="ZAR"||Number(t.amount)!==a.amount||
      t.customer?.customer_code!==sub.customer.customer_code||t.customer?.email?.toLowerCase()!==emailFor(a.business_id)||
      (t.plan_object?.plan_code&&t.plan_object.plan_code!==a.provider_plan)||!Number.isFinite(Date.parse(t.paid_at)))
     throw Error("Renewal transaction mismatch");
   if(!Number.isFinite(Date.parse(sub.next_payment_date))||sub.status!=="active"){
     if(Date.parse(t.paid_at)<Date.parse(a.period_end)-86400000)return reply({ignored:true});
     throw Error("Awaiting provider period");
   }
   return await record("renewed",t.paid_at,ref,sub.next_payment_date);
 }
 return async function handle(req:Request):Promise<Response>{
   const url=new URL(req.url);
   const path=url.pathname.split("/").pop();
   if(env("SUPABASE_URL")!==beta)return reply({error:"Beta only"},403);
   if(req.method==="GET"&&path==="health")return reply({mode:"test",testKeyConfigured:ready,webhookMode:signing?"signed":"legacy"});
   if(!ready)return reply({error:"Test billing is not configured"},503);
   try{
     // The browser callback never supplies a payment result. Verify with Paystack again.
     if(req.method==="GET"&&path==="callback"){
       const ref=url.searchParams.get("reference");
       if(!validRef(ref))return reply({error:"Invalid reference"},400);
       return await verify(ref);
     }
     if(req.method!=="POST")return reply({error:"POST required"},405);
     if(Number(req.headers.get("content-length"))>131072)return reply({error:"Too large"},413);
     if(path==="webhook"){
       const raw=new Uint8Array(await req.arrayBuffer());
       if(raw.length>131072)return reply({error:"Too large"},413);
       if(!await signed(req.headers,raw,key,signing))return reply({error:"Invalid signature"},401);
       const e=JSON.parse(new TextDecoder().decode(raw));
       if(e.event!=="charge.success")return await lifecycle(e.event,e.data);
       if(!validRef(e.data?.reference))return reply({ignored:true});
       if(e.data.domain!=="test")return reply({error:"Test events only"},400);
       return await verify(e.data.reference);
     }
     // No client or pilot JWT can create a checkout. Use the beta dashboard's server tester.
     if(req.headers.get("Authorization")!=="Bearer "+service)return reply({error:"Operator only"},401);
     const body=await req.json();
     if(body.action==="verify"&&validRef(body.reference))return await verify(body.reference);
     if(!validTier(body.plan))return reply({error:"Invalid test plan"},400);
     if(body.action==="config")return reply({configured:!!await resolvePlan(body.plan),access:await rpc("access",{p_tier:body.plan})});
     if(body.action==="initialize")return await initialize(body.plan);
     return reply({error:"Invalid operation"},400);
   }catch{
     return reply({error:"Test checkout could not be reconciled. Check the existing reference before retrying."},502);
   }
 };
}
