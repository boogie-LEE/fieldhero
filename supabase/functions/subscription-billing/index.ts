import {createClient} from "npm:@supabase/supabase-js@2.105.0";
import {hasRecurringConsent,RECURRING_CONSENT_VERSION} from "./consent.mjs";
const origin="https://fieldhero-drab.vercel.app";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,x-client-info,apikey,content-type","Access-Control-Allow-Methods":"POST,OPTIONS","Cache-Control":"no-store","Content-Type":"application/json"};
const reply=(v:unknown,status=200)=>new Response(JSON.stringify(v),{status,headers});
const plans={starter:19900,pro:49900,enterprise:99900} as const;
type Plan=keyof typeof plans;
const isPlan=(v:unknown):v is Plan=>typeof v==="string"&&Object.hasOwn(plans,v);
const isUUID=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const validRef=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9.=_-]{1,150}$/.test(v);
const subCode=(v:unknown):v is string=>typeof v==="string"&&/^SUB_[A-Za-z0-9]+$/.test(v);
const planCode=(p:Plan)=>Deno.env.get("PAYSTACK_"+p.toUpperCase()+"_PLAN")||"";
const key=()=>Deno.env.get("PAYSTACK_LIVE_SECRET_KEY")||"";
const liveCheckoutApproved=()=>Deno.env.get("FIELDHERO_LIVE_CHECKOUT_APPROVED")==="1";
const db=()=>createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
async function gateway(path:string,body?:unknown){const secret=key();if(!secret.startsWith("sk_live_"))throw Error("Live checkout is not configured");const r=await fetch("https://api.paystack.co"+path,{method:body?"POST":"GET",headers:{Authorization:"Bearer "+secret,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(12000)});const j=await r.json();if(!r.ok||!j.status)throw Error("Paystack request could not be completed");return j.data}
async function validatePlan(p:Plan){
 const code=planCode(p);if(!/^PLN_[A-Za-z0-9]+$/.test(code))throw Error("Live plan not configured");
 const x=await gateway("/plan/"+encodeURIComponent(code));
 if(x.plan_code!==code||x.domain!=="live"||Number(x.amount)!==plans[p]||x.currency!=="ZAR"||x.interval!=="monthly"||Number(x.invoice_limit||0)!==0)throw Error("Live plan configuration does not match FieldHero prices");
 return x;
}
function checkoutURL(v:unknown){if(typeof v!=="string")throw Error("Invalid checkout URL");const u=new URL(v);if(u.origin!=="https://checkout.paystack.com"||u.username||u.password||u.hash)throw Error("Invalid checkout URL");return u.href}
function manageURL(v:unknown){if(typeof v!=="string")throw Error("Invalid management URL");const u=new URL(v);if(u.origin!=="https://paystack.com"||!u.pathname.startsWith("/manage/subscriptions/")||u.username||u.password)throw Error("Invalid management URL");return u.href}
function checkTransaction(t:any,ref:string,amount:number,customer?:string){
 if(t?.reference!==ref||t.domain!=="live"||t.status!=="success"||t.currency!=="ZAR"||Number(t.amount)!==amount||!t.customer?.customer_code||customer&&t.customer.customer_code!==customer||!Number.isFinite(Date.parse(t.paid_at)))throw Error("Payment not verified");
}
function checkSubscription(s:any,code:string,customer:string,providerPlan:string,amount:number){
 if(s?.subscription_code!==code||s.domain!=="live"||s.customer?.customer_code!==customer||s.plan?.plan_code!==providerPlan||Number(s.amount)!==amount||Number(s.plan?.amount)!==amount||s.plan?.currency!=="ZAR"||s.plan?.interval!=="monthly")throw Error("Subscription does not match the verified payment");
}
async function settle(client:ReturnType<typeof db>,a:any,t:any,s:any,initial:boolean){
 checkSubscription(s,s.subscription_code,t.customer.customer_code,a.provider_plan,a.amount);
 const r=await client.rpc("settle_subscription_payment",{p_reference:t.reference,p_business:a.business_id,p_plan:a.plan,p_provider_plan:a.provider_plan,p_subscription:s.subscription_code,p_customer:t.customer.customer_code,p_amount:a.amount,p_paid_at:t.paid_at,p_period_end:s.next_payment_date,p_initial:initial});
 if(r.error)throw Error("Payment recorded by Paystack but FieldHero reconciliation needs attention");
}
async function verifyInitial(client:ReturnType<typeof db>,a:any){
 if(a.state==="paid")return;
 const t=await gateway("/transaction/verify/"+encodeURIComponent(a.reference));checkTransaction(t,a.reference,a.amount);
 if(String(t.customer.email||"").toLowerCase()!==a.email||t.plan_object?.plan_code!==a.provider_plan)throw Error("Checkout identity or plan mismatch");
 const meta=typeof t.metadata==="string"?JSON.parse(t.metadata):t.metadata;
 if(meta?.purpose!=="fieldhero_subscription"||meta.business_id!==a.business_id||meta.user_id!==a.user_id)throw Error("Checkout metadata mismatch");
 const customerId=Number(t.customer.id),planId=Number(t.plan_object.id);
 if(!Number.isSafeInteger(customerId)||!Number.isSafeInteger(planId)||!t.authorization?.authorization_code)throw Error("Subscription identity not yet available");
 const list=await gateway("/subscription?customer="+customerId+"&plan="+planId+"&perPage=100");
 if(!Array.isArray(list)||list.length>=100)throw Error("Subscription matching needs manual review");
 const candidates=list.filter((s:any)=>subCode(s.subscription_code)&&s.customer?.customer_code===t.customer.customer_code&&s.plan?.plan_code===a.provider_plan&&s.authorization?.authorization_code===t.authorization.authorization_code&&Math.abs(Date.parse(s.createdAt||s.created_at)-Date.parse(t.paid_at))<600000&&s.status==="active");
 if(candidates.length!==1)throw Error("Payment is awaiting a unique Paystack subscription match. Do not pay again.");
 const subscription=await gateway("/subscription/"+encodeURIComponent(candidates[0].subscription_code));
 await settle(client,a,t,subscription,true);
}
async function verifiedSignature(raw:string,signature:string){
 if(!key().startsWith("sk_live_")||!/^[a-f0-9]{128}$/i.test(signature))return false;
 const signing=await crypto.subtle.importKey("raw",new TextEncoder().encode(key()),{name:"HMAC",hash:"SHA-512"},false,["verify"]);
 const bytes=Uint8Array.from(signature.match(/../g)!,s=>parseInt(s,16));return crypto.subtle.verify("HMAC",signing,bytes,new TextEncoder().encode(raw));
}
async function webhook(raw:string,signature:string){
 if(!await verifiedSignature(raw,signature))return reply({error:"Invalid signature"},401);
 const event=JSON.parse(raw),d=event.data,client=db();
 if(d?.domain!=="live")return reply({error:"Live events only"},400);
 if(event.event==="charge.success"&&validRef(d.reference)&&d.reference.startsWith("fh-sub-")){
 const r=await client.from("subscription_checkout_attempts").select("*").eq("reference",d.reference).maybeSingle();
 if(r.error||!r.data)throw Error("Checkout reference not found");await verifyInitial(client,r.data);
 }else if(event.event==="invoice.update"&&d.paid===true&&d.status==="success"&&subCode(d.subscription?.subscription_code)&&validRef(d.transaction?.reference)){
 const r=await client.from("provider_subscription_links").select("*").eq("subscription_code",d.subscription.subscription_code).maybeSingle();
 if(r.error||!r.data)throw Error("Subscription link unavailable");
 const old=await client.from("subscription_payment_ledger").select("reference").eq("reference",d.transaction.reference).maybeSingle();if(old.error)throw old.error;if(old.data)return reply({received:true});
 const t=await gateway("/transaction/verify/"+encodeURIComponent(d.transaction.reference));checkTransaction(t,d.transaction.reference,r.data.amount,r.data.customer_code);
 const s=await gateway("/subscription/"+encodeURIComponent(r.data.subscription_code));
 await settle(client,r.data,t,s,false);
 }else if((event.event==="subscription.not_renew"||event.event==="subscription.disable")&&subCode(d.subscription_code)){
 const r=await client.from("provider_subscription_links").select("*").eq("subscription_code",d.subscription_code).maybeSingle();if(r.error)throw r.error;if(r.data){
 const s=await gateway("/subscription/"+encodeURIComponent(r.data.subscription_code));checkSubscription(s,r.data.subscription_code,r.data.customer_code,r.data.provider_plan,r.data.amount);
 if(["non-renewing","cancelled","complete"].includes(s.status)){const result=await client.rpc("mark_subscription_cancelled",{p_business:r.data.business_id,p_subscription:r.data.subscription_code});if(result.error)throw result.error}
 }
 }else if(event.event==="invoice.payment_failed"){
 if(subCode(d.subscription?.subscription_code)&&typeof d.invoice_code==="string"){
 const when=d.updatedAt||d.updated_at||d.period_start||d.created_at||d.createdAt;
 if(!Number.isFinite(Date.parse(when)))return reply({error:"Missing failure timestamp"},503);
 const r=await client.rpc("record_subscription_failure",{p_subscription:d.subscription.subscription_code,p_invoice:d.invoice_code,p_failed_at:when});
 if(r.error)throw r.error;
 }
 }else if(["refund.processed","charge.dispute.create"].includes(event.event)){
 // Do not silently acknowledge money movement requiring operator review.
 return reply({error:"Manual payment review required"},503);
 }
 return reply({received:true});
}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply({error:"Method not allowed"},405);
 const raw=await req.text();if(raw.length>262144)return reply({error:"Request too large"},413);
 const signature=req.headers.get("x-paystack-signature");
 if(signature){try{return await webhook(raw,signature)}catch{return reply({error:"Webhook reconciliation pending"},503)}}
 const token=req.headers.get("Authorization")?.match(/^Bearer (.+)$/)?.[1];if(!token)return reply({error:"Sign in required"},401);
 try{
 const client=db(),u=await client.auth.getUser(token);if(u.error||!u.data.user?.email)return reply({error:"Sign in required"},401);
 const user=u.data.user;
 const email=user.email?.trim().toLowerCase();if(!email)return reply({error:"Verified email required"},401);
 let d;try{d=JSON.parse(raw)}catch{return reply({error:"Invalid request"},400)}
 if(!isUUID(d?.business))return reply({error:"Invalid workspace"},400);
 const m=await client.from("business_members").select("role").eq("business_id",d.business).eq("user_id",user.id).maybeSingle();
 if(m.error||!m.data||!["owner","admin"].includes(m.data.role))return reply({error:"Owner or admin access required"},403);
 if(d.action==="config"){
 const ready:Record<string,boolean>={starter:false,pro:false,enterprise:false};
 if(liveCheckoutApproved()&&key().startsWith("sk_live_"))await Promise.all((Object.keys(plans) as Plan[]).map(async p=>{try{await validatePlan(p);ready[p]=true}catch{}}));
 const pending=await client.from("subscription_checkout_attempts").select("reference,plan,user_id").eq("business_id",d.business).eq("state","pending").maybeSingle();
 const link=await client.from("provider_subscription_links").select("plan").eq("business_id",d.business).maybeSingle();
 if(pending.error||link.error)throw Error("Billing records unavailable");
 return reply({ready,pending:pending.data?.user_id===user.id?{reference:pending.data.reference,plan:pending.data.plan}:null,pendingElsewhere:!!pending.data&&pending.data.user_id!==user.id,linked:!!link.data});
 }
 if(d.action==="initialize"){
 if(!liveCheckoutApproved())return reply({error:"New live checkout is not approved for release"},403);
 if(!hasRecurringConsent(d))return reply({error:"Explicit consent to the current recurring billing disclosure is required"},400);
 const plan:unknown=d.plan;if(!isPlan(plan))return reply({error:"Invalid plan"},400);
 await validatePlan(plan);
 const r=await client.rpc("reserve_subscription_checkout",{p_user:user.id,p_business:d.business,p_plan:plan,p_provider_plan:planCode(plan),p_reference:"fh-sub-"+crypto.randomUUID()});
 if(r.error)return reply({error:r.error.message},409);
 const reserved=r.data;
 if(reserved.existing){
 const prior=await client.from("subscription_checkout_attempts").select("consent_version,consent_at").eq("reference",reserved.reference).eq("business_id",d.business).eq("user_id",user.id).eq("state","pending").maybeSingle();
 if(!prior.error&&prior.data?.consent_version===RECURRING_CONSENT_VERSION&&prior.data.consent_at&&reserved.url)return reply({url:checkoutURL(reserved.url)});
 return reply({error:"A previous checkout needs reconciliation. Verify any completed payment or contact support before trying again."},409)
 }
 // Persist the disclosure before initiating any provider checkout. Missing schema or failed write fails closed.
 const consentAt=new Date().toISOString();
 const evidence=await client.from("subscription_checkout_attempts").update({consent_version:RECURRING_CONSENT_VERSION,consent_at:consentAt}).eq("reference",reserved.reference).eq("business_id",d.business).eq("user_id",user.id).eq("state","pending").is("consent_at",null).select("reference").single();
 if(evidence.error||evidence.data?.reference!==reserved.reference)throw Error("Checkout consent evidence could not be saved; contact support before retrying");
 const t=await gateway("/transaction/initialize",{email,amount:plans[plan],currency:"ZAR",reference:reserved.reference,plan:planCode(plan),channels:["card"],callback_url:origin+"/subscriptions",metadata:JSON.stringify({purpose:"fieldhero_subscription",business_id:d.business,user_id:user.id,recurring_consent_version:RECURRING_CONSENT_VERSION,recurring_consent_at:consentAt})});
 if(t.reference!==reserved.reference)throw Error("Checkout reference mismatch");
 const url=checkoutURL(t.authorization_url);
 const saved=await client.from("subscription_checkout_attempts").update({checkout_url:url}).eq("reference",reserved.reference).eq("state","pending");if(saved.error)throw saved.error;
 return reply({url});
 }
 if(d.action==="verify"){
 if(!validRef(d.reference)||!d.reference.startsWith("fh-sub-"))return reply({error:"Invalid payment reference"},400);
 const r=await client.from("subscription_checkout_attempts").select("*").eq("reference",d.reference).eq("business_id",d.business).eq("user_id",user.id).maybeSingle();
 if(r.error||!r.data)return reply({error:"Checkout not found"},404);
 await verifyInitial(client,r.data);return reply({verified:true});
 }
 if(d.action==="change"||d.action==="cancel"||d.action==="refresh_link"){
 if(d.action==="cancel"&&d.confirm!==true)return reply({error:"Explicit cancellation confirmation required"},400);
 const r=await client.from("provider_subscription_links").select("*").eq("business_id",d.business).maybeSingle();
 if(r.error||!r.data)return reply({error:"No linked subscription"},404);
 const l=r.data;
 if(d.action==="change"){
 if(d.confirm!==true||!isPlan(d.plan))return reply({error:"Explicit consent required"},400);
 const q=await client.from("subscription_change_requests").select("target_plan,status").eq("business_id",d.business).maybeSingle();
 if(q.error||q.data?.target_plan!==d.plan||q.data?.status!=="requested")return reply({error:"Request the change first"},409);
 await validatePlan(d.plan);
 }
 let s=await gateway("/subscription/"+encodeURIComponent(l.subscription_code));checkSubscription(s,l.subscription_code,l.customer_code,l.provider_plan,l.amount);
 if((d.action==="change"||d.action==="cancel")&&!["non-renewing","cancelled","complete"].includes(s.status)){
 if(typeof s.email_token!=="string"||!s.email_token)throw Error("Provider cancellation token unavailable");
 await gateway("/subscription/disable",{code:l.subscription_code,token:s.email_token});
 s=await gateway("/subscription/"+encodeURIComponent(l.subscription_code));checkSubscription(s,l.subscription_code,l.customer_code,l.provider_plan,l.amount);
 }
 if(!["non-renewing","cancelled","complete"].includes(s.status))return reply({error:"Paystack has not confirmed cancellation. Do not start another checkout."},409);
 const mark=await client.rpc("mark_subscription_cancelled",{p_business:d.business,p_subscription:l.subscription_code});if(mark.error)throw Error("Cancellation reconciliation pending");
 if(["cancelled","complete"].includes(s.status)){
 const sub=await client.from("business_subscriptions").select("period_end").eq("business_id",d.business).single();
 if(sub.error)throw sub.error;
 if(sub.data.period_end&&Date.parse(sub.data.period_end)<=Date.now()&&(!s.next_payment_date||Date.parse(s.next_payment_date)<=Date.now())){
 const result=await client.rpc("retire_subscription_link",{p_business:d.business,p_subscription:l.subscription_code});if(result.error)throw Error("Previous billing link needs reconciliation");return reply({ready:true});
 }
 }
 return reply({ready:false,message:"Renewal stopped. Existing paid access continues until the end of the paid period. Check again after expiry."});
 }
 if(d.action==="manage"){
 const r=await client.from("provider_subscription_links").select("subscription_code").eq("business_id",d.business).maybeSingle();if(r.error||!r.data)return reply({error:"No linked subscription"},404);
 const data=await gateway("/subscription/"+encodeURIComponent(r.data.subscription_code)+"/manage/link");return reply({url:manageURL(data.link)});
 }
 return reply({error:"Invalid action"},400);
 }catch(e){return reply({error:e instanceof Error?e.message:"Billing request could not be completed"},503)}
});
