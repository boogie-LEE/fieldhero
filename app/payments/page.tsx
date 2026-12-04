"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useBusinessRole } from "@/lib/business-context";
export default function PaymentsPage() {
 const role=useBusinessRole();
 const [mode,setMode]=useState<"loading"|"test"|"live"|"unavailable">("loading");
 useEffect(()=>{if(!["owner","admin"].includes(role))return;let active=true;fetch("/api/payments/config",{cache:"no-store"}).then(async r=>{if(!r.ok)throw new Error();return r.json()}).then(v=>{if(active)setMode(v.mode==="live"?"live":"test")}).catch(()=>{if(active)setMode("unavailable")});return()=>{active=false}},[role]);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 async function run(action:string,reference?:string) {
 setBusy(true);setMessage("");
 try {
 const response=await fetch("/api/payments/test",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,reference})});
 const result=await response.json();
 if(!response.ok) throw new Error(result.error || "Payment request failed");
 if(action==="initialize") window.location.assign(result.url);
 else setMessage(result.verified?"Test payment verified successfully. No invoice or subscription was changed.":"Test payment not completed: "+result.status);
 } catch(e) {setMessage(e instanceof Error?e.message:"Payment request failed");}
 finally {setBusy(false);}
 }
 useEffect(()=>{const ref=new URLSearchParams(window.location.search).get("reference");if(ref && mode==="test" && ["owner","admin"].includes(role)) void run("verify",ref);},[role,mode]);
 if(role==="loading") return <p>Loading...</p>;
 if(!["owner","admin"].includes(role)) return <p>Owner or admin access required.</p>;
 if(mode==="loading")return <p>Loading payment configuration...</p>;
 if(mode==="unavailable")return <p>Payment configuration unavailable. Refresh to retry.</p>;
 if(mode==="live")return <div className="space-y-5"><h1 className="text-2xl font-bold">Payments</h1><section className="card p-6 space-y-4"><h2 className="font-semibold">FieldHero billing</h2><p>Live subscription checkout is configured separately from customer invoice collections. Check available plans before paying.</p><Link className="btn-primary" href="/subscriptions">View subscription plans</Link><p className="text-sm text-slate-500">Customer invoice payment collection is not enabled.</p></section></div>;
 return <div className="space-y-4"><h1 className="text-2xl font-bold">Payments</h1><div className="card p-5 space-y-4"><h2 className="font-semibold">Paystack sandbox</h2><p className="text-sm text-slate-600">Run a R10.00 test checkout. No real money is collected, and no invoice or subscription is updated.</p><button className="btn-primary" disabled={busy} onClick={()=>run("initialize")}>{busy?"Please wait...":"Start test payment"}</button>{message && <p role="status" className="text-sm">{message}</p>}</div></div>;
}
