"use client";
import {useEffect,useState} from "react";
import AppShell from "@/components/AppShell";
import {useBusinessRole} from "@/lib/business-context";
import {billingPlans,type BillingPlanId} from "@/lib/billing-plans";
type Config={mode:"test"|"live";ready:boolean;links:Partial<Record<BillingPlanId,string>>};
function Plans(){
 const role=useBusinessRole();const [config,setConfig]=useState<Config|null>(null);const [error,setError]=useState("");
 useEffect(()=>{if(!["owner","admin"].includes(role))return;let active=true;fetch("/api/payments/config",{cache:"no-store"}).then(async r=>{if(!r.ok)throw new Error("Billing settings unavailable");return r.json()}).then(v=>{if(active)setConfig(v)}).catch(()=>{if(active)setError("Could not load billing settings. Refresh to retry.");});return()=>{active=false}},[role]);
 if(role==="loading")return <p>Loading...</p>;
 if(!["owner","admin"].includes(role))return <p>Owner or admin access required.</p>;
 return <div className="space-y-5"><h1 className="text-2xl font-bold">Subscriptions</h1><p className="text-sm text-slate-600">{config?.ready?"Live checkout is available. Paystack handles recurring payments. Subscription status in FieldHero is subject to manual verification; it is not updated automatically.":config?.mode==="live"?"Live checkout is not fully configured. No payment can be initiated here.":"Monthly plan preview. Live checkout is not enabled."}</p>{error&&<p role="alert">{error}</p>}<div className="grid grid-cols-1 lg:grid-cols-3 gap-4">{billingPlans.map(plan=><section key={plan.id} className="card p-6 space-y-5"><h2 className="font-semibold text-lg">{plan.name}</h2><p className="text-3xl font-bold">R{plan.monthlyCents/100}<span className="text-sm font-normal"> / month</span></p><p>{plan.employeeLimit===null?"Larger teams":"Proposed allowance: up to "+plan.employeeLimit+" employees"}</p><p className="text-sm text-slate-500">Essential account security included. Plan limits are not yet enforced.</p>{config?.ready&&config.links[plan.id]?<><p className="text-sm">Real recurring charges. Check the merchant, price and interval on Paystack before authorizing. Do not subscribe again if you already have an active plan.</p><a className="btn-primary w-full" href={config.links[plan.id]}>Continue to Paystack</a></>:<button disabled className="btn-secondary w-full">Checkout unavailable</button>}</section>)}</div></div>;
}
export default function SubscriptionPage(){return <AppShell><Plans/></AppShell>;}
