"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {useWorkspace} from "@/lib/use-workspace";
export type OwnerOverview={status:string;period_end:string|null;trial_ends_at:string|null;failure_at:string|null;change:{plan:string;status:string;requested_at:string}|null;linked:boolean};
export default function BillingNotices(){const {db,workspace}=useWorkspace();const [result,setResult]=useState<{scope:string;overview:OwnerOverview}|null>(null);
const scope=workspace?`${workspace.userId}:${workspace.id}:${workspace.role}`:"";
const overview=workspace&&["owner","admin"].includes(workspace.role)&&result?.scope===scope?result.overview:null;
useEffect(()=>{if(!workspace||!["owner","admin"].includes(workspace.role))return;let alive=true;const load=async()=>{const r=await db.rpc("subscription_owner_overview",{p_business:workspace.id});if(alive)setResult(r.error||!r.data?null:{scope,overview:r.data})};void load();const timer=setInterval(()=>{if(document.visibilityState==="visible")void load()},60000);return()=>{alive=false;clearInterval(timer)}},[db,workspace,scope]);
if(!overview)return null;
const hours=overview.period_end?(Date.parse(overview.period_end)-Date.now())/3600000:null;
const text=overview.failure_at?"A subscription payment failed. Review your payment method; access is not extended until payment is verified.":overview.status==="trial"&&hours!==null&&hours<=72?hours<=0?"Your free trial has ended. Choose a plan to resume work.":`Your free trial ends in ${Math.max(1,Math.ceil(hours))} hours. No automatic charge.`:overview.change?`Plan change requested: ${overview.change.plan}. Review the billing page before your current period ends.`:overview.status==="cancelled"?"Renewal is stopped. Your current paid access ends on the recorded expiry date.":overview.status==="active"&&overview.linked&&hours!==null&&hours>0&&hours<=72?`Your current paid period ends in ${Math.max(1,Math.ceil(hours))} hours. Review your next renewal and payment details.`:null;
return text?<section role="status" className="card p-4 flex flex-wrap gap-3 items-center justify-between border-l-4 border-l-amber-500"><p className="text-sm">{text}</p><Link href="/subscriptions" className="btn-secondary">Manage billing</Link></section>:null;
}
