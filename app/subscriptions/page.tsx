"use client";
import AppShell from "@/components/AppShell";
import {useBusinessRole} from "@/lib/business-context";
import {billingPlans} from "@/lib/billing-plans";
function Plans(){
 const role=useBusinessRole();
 if(role==="loading") return <p>Loading...</p>;
 if(!["owner","admin"].includes(role)) return <p>Owner or admin access required.</p>;
 return <div className="space-y-5"><h1 className="text-2xl font-bold">Subscriptions</h1><p className="text-sm text-slate-500">Preview proposed monthly plans. Billing is not enabled yet.</p><div className="grid grid-cols-1 lg:grid-cols-3 gap-4">{billingPlans.map(plan=><section key={plan.id} className="card p-5 space-y-4"><h2 className="font-semibold">{plan.name}</h2><p className="text-3xl font-bold">R{plan.monthlyCents/100}<span className="text-sm font-normal"> / month</span></p><p>{plan.employeeLimit===null?"Larger teams":"Up to "+plan.employeeLimit+" employees"}</p><p className="text-sm text-slate-500">Essential account security included.</p><button disabled className="btn-secondary w-full">Billing coming soon</button></section>)}</div></div>;
}
export default function SubscriptionPage(){return <AppShell><Plans/></AppShell>;}
