"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {useWorkspace} from "@/lib/use-workspace";
export type OwnerOverview={status:string;period_end:string|null;trial_ends_at:string|null;failure_at:string|null;change:{plan:string;status:string;requested_at:string}|null;linked:boolean};
export default function BillingNotices(){const {db,workspace}=useWorkspace();const [overview,setOverview]=useState<OwnerOverview|null>(null);
useEffect(()=>{if(!workspace||!["owner","admin"].includes(workspace.role))return;let alive=true;const load=async()=>{const r=await db.rpc("subscription_owner_overview",{p_business:workspace.id});if(alive)setOverview(r.error?null:r.data)};void load();const timer=setInterval(()=>{if(document.visibilityState==="visible")void load()},60000);return()=>{alive=false;clearInterval(timer)}},[db,workspace]);
if(!overview)return null;
const hours=overview.trial_ends_at?(Date.parse(overview.trial_ends_at)-Date.now())/3600000:null;
const text=overview.failure_at?"A subscription payment failed. Review your payment method; access is not extended until payment is verified.":overview.status==="trial"&&hours!==null&&hours<=72?hours<=0?"Your free trial has ended. Choose a plan to resume work.":`Your free trial ends in ${Math.max(1,Math.ceil(hours))} hours. No automatic charge.`:overview.change?`Plan change requested: ${overview.change.plan}. Review the billing page before your current period ends.`:overview.status==="cancelled"?"Renewal is stopped. Your current paid access ends on the recorded expiry date.":null;
return text?<section role="status" className="card p-4 flex flex-wrap gap-3 items-center justify-between border-l-4 border-l-amber-500"><p className="text-sm">{text}</p><Link href="/subscriptions" className="btn-secondary">Manage billing</Link></section>:null;
}
