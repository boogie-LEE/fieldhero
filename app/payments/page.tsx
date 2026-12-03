"use client";
import { useEffect, useState } from "react";
import { useBusinessRole } from "@/lib/business-context";
export default function PaymentsPage() {
 const role=useBusinessRole();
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
 useEffect(()=>{const ref=new URLSearchParams(window.location.search).get("reference");if(ref && ["owner","admin"].includes(role)) void run("verify",ref);},[role]);
 if(role==="loading") return <p>Loading...</p>;
 if(!["owner","admin"].includes(role)) return <p>Owner or admin access required.</p>;
 return <div className="space-y-4"><h1 className="text-2xl font-bold">Payments</h1><div className="card p-5 space-y-4"><h2 className="font-semibold">Paystack sandbox</h2><p className="text-sm text-slate-600">Run a R10.00 test checkout. No real money is collected, and no invoice or subscription is updated.</p><button className="btn-primary" disabled={busy} onClick={()=>run("initialize")}>{busy?"Please wait...":"Start test payment"}</button>{message && <p role="status" className="text-sm">{message}</p>}</div></div>;
}
