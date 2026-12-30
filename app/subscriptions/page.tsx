"use client";
import {accessSummary,billingPlans} from "@/lib/billing-plans";
import {useBilling} from "@/lib/use-billing";
export default function SubscriptionPage(){
  const {billing,workspace,error}=useBilling();
  if(error)return <p role="alert">{error}</p>;
  if(!workspace||!billing)return <p role="status">Checking workspace subscription…</p>;
  if(!["owner","admin"].includes(workspace.role))return <p>Owner or admin access required.</p>;
  const {label,date}=accessSummary(billing);
  return <div className="fh-subscriptions space-y-4">
    <section className="card p-4 sm:p-6 space-y-3">
      <h1 className="text-2xl font-bold">FieldHero subscriptions</h1>
      <div className="fh-access-summary grid sm:grid-cols-2 gap-3">
        <div>Current access <strong>{label}</strong></div>
        <div>Access ends <strong>{date?new Date(date).toLocaleString("en-ZA",{timeZone:"Africa/Johannesburg"})+" SAST":"Unavailable"}</strong></div>
      </div>
      <p className="text-sm">This workspace is for testing. No paid subscription is active. Checkout and automatic renewal are disabled.</p>
    </section>
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">{billingPlans.map(plan=>
      <section className="card p-5 space-y-3" key={plan.id}>
        <h2 className="font-bold">{plan.name}</h2>
        <p className="text-lg">R{plan.monthlyCents/100} per month</p>
        <ul className="list-disc pl-5 space-y-2 text-sm">{plan.features.map(feature=><li key={feature}>{feature}</li>)}</ul>
      </section>)}</div>
  </div>
}
