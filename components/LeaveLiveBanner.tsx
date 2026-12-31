"use client";
import {useState} from "react";
import Link from "next/link";
import {useLeaveSignal} from "@/lib/use-leave-signal";
export default function LeaveLiveBanner(){
 const [updated,setUpdated]=useState(false);
 useLeaveSignal(true,()=>setUpdated(true));
 return updated?<div role="status" className="card p-3 flex flex-wrap items-center gap-3"><strong>New leave update</strong><Link className="btn-secondary" href="/notifications" onClick={()=>setUpdated(false)}>View notification</Link><button className="btn-ghost" onClick={()=>setUpdated(false)}>Dismiss</button></div>:null;
}
