"use client";
import {useEffect,useState} from "react";
import AppShell from "@/components/AppShell";
import {createClient} from "@/lib/supabase/client";
type Stats={businesses:number;users:number;active_subscriptions:number};
export default function Page(){
 const [stats,setStats]=useState<Stats|null>(null),[message,setMessage]=useState("Checking platform authorization..."),[busy,setBusy]=useState(true);
 async function load(){setBusy(true);setStats(null);try{const {data,error}=await createClient().rpc("platform_statistics");if(error)throw Error(error.message);if(!data||typeof data.businesses!=="number")throw Error("Statistics unavailable");setStats(data);setMessage("");}catch{setMessage("Platform administrator access is required, or the financial migration has not been installed.");}finally{setBusy(false)}}
 useEffect(()=>{void load()},[]);
 return <AppShell><div className="space-y-5"><div className="flex flex-wrap justify-between gap-3"><div><h1 className="text-2xl font-bold">Platform administration</h1><p className="text-sm text-slate-500">FieldHero-wide statistics for authorized platform operators.</p></div><button className="btn-secondary" disabled={busy} onClick={load}>Refresh</button></div>{message&&<p role="status" className="card p-5">{message}</p>}{stats&&<div className="grid sm:grid-cols-3 gap-4">{[{label:"Registered businesses",value:stats.businesses},{label:"User accounts",value:stats.users},{label:"Recorded active subscriptions",value:stats.active_subscriptions}].map(c=><section key={c.label} className="card p-6"><p className="text-sm text-slate-500">{c.label}</p><p className="text-3xl font-bold mt-3">{c.value}</p></section>)}</div>}<p className="text-sm text-slate-500">Platform access is controlled in the database independently of business ownership. Billing statistics are based on recorded subscription status, not Paystack reconciliation.</p></div></AppShell>
}
