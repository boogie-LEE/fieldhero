"use client";
import {useEffect,useState,useCallback,useRef} from "react";
import AppShell from "@/components/AppShell";
import type {OwnerOverview} from "@/components/BillingNotices";
import TeamAccess from "@/components/TeamAccess";
import {useBilling} from "@/lib/use-billing";
import {accessSummary,billingPlans,type BillingPlanId} from "@/lib/billing-plans";
type Config={ready:Record<BillingPlanId,boolean>;pending:{reference:string;plan:BillingPlanId}|null;pendingElsewhere:boolean;linked:boolean};
type Staff={id:string;name:string;email:string|null;linked:boolean};
function providerLink(value: unknown, action: "checkout" | "manage") {
 if(typeof value !== "string") throw Error("Payment link unavailable.");
 const url = new URL(value);
 const allowed = action === "checkout" ? url.origin === "https://checkout.paystack.com" && url.pathname.length > 1 && !url.hash
   : url.origin === "https://paystack.com" && url.pathname.startsWith("/manage/subscriptions/");
 if(!allowed || url.username || url.password) throw Error("Payment link could not be confirmed.");
 return url.href;
}
function Plans(){
 const {billing,workspace,db,error}=useBilling(),[config,setConfig]=useState<Config|null>(null),[issue,setIssue]=useState(""),[busy,setBusy]=useState(false),[consent,setConsent]=useState(false),[staff,setStaff]=useState<Staff[]>([]),[showStaff,setShowStaff]=useState(false),[overview,setOverview]=useState<OwnerOverview|null>(null),[target,setTarget]=useState<BillingPlanId>("pro");
 const internalTesting=billing?.internal_testing===true;
 const canPay=!!workspace&&!!billing&&!internalTesting&&["owner","admin"].includes(workspace.role);
 const verified=useRef(""), checking=useRef(false);
 const [checkingRef,setCheckingRef]=useState("");
 const [staffIssue,setStaffIssue]=useState("");
 const [staffRevision,setStaffRevision]=useState(0);
 const revision=useRef(0);
 const call=useCallback(async(body:Record<string,unknown>)=>{if(!workspace)throw Error("Workspace unavailable");const r=await db.functions.invoke("subscription-billing",{body:{...body,business:workspace.id}});if(r.error){try{const detail=await r.error.context?.json();if(detail?.error)throw Error(detail.error)}catch(e){if(e instanceof Error&&e.message!=="Unexpected end of JSON input")throw e}throw Error("Billing service could not complete the request.")}if(r.data?.error)throw Error(r.data.error);return r.data},[db,workspace]);
 const load=useCallback(async()=>{
   if(!canPay||!workspace)return;
   const seq=++revision.current;
   const [settings,summary]=await Promise.allSettled([
     call({action:"config"}),
     db.rpc("subscription_owner_overview",{p_business:workspace.id})
   ]);
   if(revision.current!==seq)return;
   if(summary.status==="fulfilled"&&!summary.value.error)setOverview(summary.value.data);
   if(settings.status==="fulfilled" && settings.value?.ready && billingPlans.every(plan=>typeof settings.value.ready[plan.id]==="boolean"))setConfig(settings.value);
   else {setConfig(null);setIssue("Unable to check Paystack. Refresh before trying to pay again.")}
 },[canPay,workspace,call,db]);
 useEffect(()=>{
   // A provider return needs verification first. Load plan configuration once on the clean page.
   if(!new URLSearchParams(window.location.search).get("reference") && !checkingRef) void load();
   return()=>{revision.current++};
 },[load,billing?.active,billing?.paid_plan,checkingRef]);
 useEffect(()=>{
   if(!showStaff||!workspace||!canPay)return;
   let current=true;
   setStaffIssue("Loading staff…");
   async function loadStaff(id:string){
     try {
       const r=await db.rpc("billing_staff_profiles",{p_business:id});
       if(r.error)throw r.error;
       if(current){setStaff(r.data||[]);setStaffIssue("")}
     }catch{if(current)setStaffIssue("Could not load staff. Close and reopen to retry.")}
   }
   void loadStaff(workspace.id);
   return()=>{current=false};
 },[showStaff,workspace,db,canPay,staffRevision]);
 async function verify(ref:string){
   if(!canPay || !ref || busy || checking.current) return;
   checking.current=true;
   setCheckingRef(ref);
   setBusy(true);
   setIssue("Checking your payment with Paystack…");
   try {
     const result=await call({action:"verify",reference:ref});
     if(result?.verified!==true) throw Error("Unconfirmed payment");
     setIssue("Payment verified. Refreshing workspace access…");
     window.location.replace("/subscriptions");
   } catch {
     setIssue("We could not confirm this payment. Check the same payment again or review your subscription status. Do not make another payment while this is unresolved.");
     checking.current=false;
     setBusy(false);
   }
 }
 useEffect(()=>{
   if(!canPay)return;
   const ref=new URLSearchParams(window.location.search).get("reference");
   if(ref && verified.current!==ref){verified.current=ref;void verify(ref)}
 },[canPay]);
 async function checkout(plan:BillingPlanId){if(busy||checking.current||checkingRef||!consent||!canPay)return;setBusy(true);setIssue("");try{const result=await call({action:"initialize",plan});window.location.assign(providerLink(result.url,"checkout"))}catch(e){setIssue(e instanceof Error?e.message:"Checkout unavailable");await load()}finally{setBusy(false)}}
 async function manage(){if(busy)return;setBusy(true);try{const r=await call({action:"manage"});window.location.assign(providerLink(r.url,"manage"))}catch(e){setIssue(e instanceof Error?e.message:"Subscription management unavailable")}finally{setBusy(false)}}
 async function changePlan(){if(!workspace||busy||!config?.ready[target]||!confirm("Stop renewal of the current subscription and request the "+target+" plan? Your paid period is retained. You must authorize a new checkout after cancellation and expiry; no immediate charge."))return;setBusy(true);try{const r=await db.rpc("request_subscription_change",{p_business:workspace.id,p_plan:target});if(r.error)throw Error(r.error.message);const v=await call({action:"change",plan:target,confirm:true});setIssue(v.message||"Previous plan ended; select the new plan.");await load()}catch(e){setIssue(e instanceof Error?e.message:"Plan change not confirmed. Check Paystack before paying again.");await load()}finally{setBusy(false)}}
 async function refreshLink(){if(busy)return;setBusy(true);try{const v=await call({action:"refresh_link"});setIssue(v.ready?"Previous subscription retired. You can now select a new plan.":v.message);await load()}catch(e){setIssue(e instanceof Error?e.message:"Unable to verify previous subscription")}finally{setBusy(false)}}
 async function deactivate(id:string){if(!workspace||busy||!confirm("Deactivate this staff profile? Work history will be preserved. Remove linked account access separately below."))return;setBusy(true);try{const r=await db.rpc("billing_deactivate_staff",{p_business:workspace.id,p_employee:id});if(r.error)throw r.error;setStaffRevision(x=>x+1);window.dispatchEvent(new Event("fh-billing-changed"));setIssue("Staff profile deactivated. Seat counts refresh automatically.")}catch(e){setIssue(e instanceof Error?e.message:"Could not deactivate staff")}finally{setBusy(false)}}
 if(error)return <p role="alert">{error}</p>;if(!workspace||!billing)return <p>Checking workspace subscription...</p>;
 if(internalTesting)return <div className="fh-subscriptions space-y-4"><header className="card p-4 sm:p-6 space-y-3"><h1 className="text-2xl font-bold">FieldHero subscriptions</h1><h2 className="text-lg font-semibold">Permanent owner testing access</h2><p className="text-sm">Your verified owner account has access to all Enterprise plan modules in this workspace without a trial, subscription, expiration date or automatic charge.</p><p className="text-sm text-slate-500">This is an internal testing entitlement, not a paid plan. Other members and workspaces still follow normal subscription rules. External integrations and employee-specific workflows require separate configuration or a test account.</p><p className="text-sm">Staff seats: {billing.staff_count} / Unlimited</p></header><section className="card p-5 space-y-3"><h2 className="font-semibold">Team access</h2><TeamAccess/></section></div>;
 const {trial,paid,label,dateLabel,date}=accessSummary(billing);
 const expiry=date&&Number.isFinite(Date.parse(date))?new Date(date).toLocaleString():dateLabel==="Payment status"?"No active plan":"Date unavailable";
 return <div className="fh-subscriptions space-y-4"><header className="card p-4 sm:p-6 space-y-3"><h1 className="text-2xl font-bold">FieldHero subscriptions</h1><p className="text-slate-500 text-sm">One monthly subscription covers your entire business. Employees do not pay separately.</p><div className="fh-access-summary grid sm:grid-cols-3 gap-3"><div><p className="text-xs text-slate-500">Current access</p><strong role="status">{label}</strong></div><div><p className="text-xs text-slate-500">{dateLabel}</p><strong>{expiry}</strong></div><div><p className="text-xs text-slate-500">Staff seats</p><strong>{billing.staff_count}{billing.active&&<> / {billing.employee_limit===null?"Unlimited":billing.employee_limit}</>}</strong></div></div>{trial&&<p className="text-sm">Enjoy all available modules with up to 15 staff for seven days. No card is required and no automatic payment is taken at the end of the trial.</p>}{!billing.active&&<p className="text-sm text-amber-600">Your records are preserved. This workspace is locked until a subscription is verified.</p>}</header>
 {!canPay?<p className="card p-5">Only your employer's owner or billing administrator can purchase or manage a subscription. Contact them if access has expired.</p>:checkingRef ? (
   <section className="card p-4 space-y-3">
     <h2 className="font-semibold">Payment verification</h2>
     <p role="status">{issue}</p>
     {!busy && <div className="flex flex-wrap gap-3">
       <button className="btn-primary" onClick={()=>verify(checkingRef)}>Check payment again</button>
       <a className="btn-secondary" href="/subscriptions">Review subscription status</a>
     </div>}
   </section>
 ) : <>{issue&&<div role="status" className="card p-4 space-y-2"><p>{issue}</p>{!config&&<button className="btn-secondary" disabled={busy} onClick={()=>{setIssue("");void load()}}>Refresh billing</button>}</div>}{overview?.failure_at&&<section className="card p-4 space-y-3 border-l-4 border-l-amber-500"><h2 className="font-semibold">Recover a failed subscription payment</h2><p className="text-sm">Last recorded failure: {new Date(overview.failure_at).toLocaleString()}. Update your payment method through Paystack. Access is extended only after a verified successful payment. Do not create a duplicate subscription.</p><div className="flex flex-wrap gap-2"><button className="btn-primary" disabled={busy||!config?.linked} onClick={manage}>Update payment method</button><button className="btn-secondary" disabled={busy} onClick={()=>void load()}>Refresh billing status</button></div></section>}{config?.linked&&<section className="card p-5 space-y-3"><h2 className="font-semibold">Manage existing subscription</h2><p className="text-sm">Manage payment details and cancellation with Paystack. For plan changes, stop renewal, keep the paid period, then authorize the new subscription after cancellation and expiry.</p><button className="btn-primary" disabled={busy} onClick={manage}>Manage on Paystack</button><div className="border-t pt-4 space-y-3"><h3 className="font-semibold">Change plan at the next billing boundary</h3>{overview?.change&&<p className="text-sm">Requested: {overview.change.plan} · {overview.change.status}</p>}<select className="input" value={target} onChange={e=>setTarget(e.target.value as BillingPlanId)}>{billingPlans.map(p=><option key={p.id} value={p.id}>{p.name} — R{p.monthlyCents/100}/month</option>)}</select><button className="btn-secondary" disabled={busy||target===billing.paid_plan||!config.ready[target]} onClick={changePlan}>Request change & stop renewal</button><button className="btn-secondary" disabled={busy} onClick={refreshLink}>Check previous subscription status</button></div></section>}{config?.pending&&<section className="card p-5 space-y-3"><h2 className="font-semibold">Pending {config.pending.plan} checkout</h2><p className="text-sm">Verify a completed payment or resume the same checkout. Do not start a second payment.</p><button className="btn-secondary" disabled={busy} onClick={()=>verify(config.pending!.reference)}>Verify payment</button></section>}{config?.pendingElsewhere&&<p className="card p-4">Another authorized billing user has a pending checkout. Ask them to verify it before starting a new one.</p>}
 <label className="card p-4 flex items-start gap-3"><input type="checkbox" className="mt-1" checked={consent} onChange={e=>setConsent(e.target.checked)}/><span className="text-sm">I understand that choosing a paid plan starts a real monthly recurring ZAR charge through Paystack. I can manage the subscription through Paystack; paying is not automatic after the free trial.</span></label>
 <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">{billingPlans.map(plan=>{const over=plan.employeeLimit!==null&&billing.staff_count>plan.employeeLimit;const blocked=billing.active||!!config?.linked||!!config?.pendingElsewhere||!!config?.pending&&config.pending.plan!==plan.id;return <section key={plan.id} className="card p-4 sm:p-6 space-y-4 flex flex-col"><h2 className="font-bold text-xl">{plan.name}</h2><p className="text-3xl font-bold">R{plan.monthlyCents/100}<span className="text-sm font-normal"> / month</span></p><ul className="space-y-2 text-sm flex-1">{plan.features.map(f=><li key={f}>✓ {f}</li>)}</ul>{over&&<p className="text-sm text-amber-600">Reduce staff seats to {plan.employeeLimit} before selecting this plan.</p>}<button className="btn-primary w-full" disabled={busy||!consent||!config?.ready[plan.id]||blocked||over} onClick={()=>checkout(plan.id)}>{paid&&billing.plan===plan.id?"Current plan":trial?"Available when trial ends":config?.linked?"Manage existing subscription":!config?(issue?"Check unavailable":"Checking Paystack…"):config.ready[plan.id]?(config.pending?.plan===plan.id?"Resume checkout":"Subscribe via Paystack"):"Live checkout unavailable"}</button></section>})}</div>
 <section className="card p-5 space-y-3"><div className="flex flex-wrap gap-3 justify-between"><h2 className="font-semibold">Staff seat management</h2><button className="btn-secondary" onClick={()=>setShowStaff(x=>!x)}>{showStaff?"Hide":"Manage staff"}</button></div>{showStaff&&<>{staffIssue?<p role="status">{staffIssue}</p>:staff.map(e=><div key={e.id} className="border-t pt-3 flex flex-wrap gap-3 justify-between items-center"><div><p>{e.name}</p><p className="text-xs">{e.email||"No email"} · {e.linked?"Linked account":"Profile only"}</p></div><button disabled={busy} className="btn-secondary" onClick={()=>deactivate(e.id)}>Deactivate profile</button></div>)}<TeamAccess/></>}</section><p className="text-sm text-slate-500">Live availability is verified against Paystack plan configuration. If checkout is unavailable, no real payment can be started.</p></>}</div>
}
export default function SubscriptionPage(){return <AppShell><Plans/></AppShell>}
