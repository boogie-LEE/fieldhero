"use client";
import {useEffect,useState} from "react";
import {useWorkspace} from "@/lib/use-workspace";
import type {BillingStatus} from "@/lib/billing-plans";
export function useBilling(){
 const {db,workspace,error}=useWorkspace();
 const [billing,setBilling]=useState<BillingStatus|null>(null),[issue,setIssue]=useState("");
 useEffect(()=>{if(!workspace)return;let active=true;const load=async()=>{const r=await db.rpc("workspace_billing_status",{p_business:workspace.id});if(!active)return;if(r.error){setBilling(null);setIssue("Could not verify subscription status.")}else{setBilling(r.data);setIssue("")}};void load();const interval=setInterval(load,30000);window.addEventListener("focus",load);return()=>{active=false;clearInterval(interval);window.removeEventListener("focus",load)}},[db,workspace]);
 return {billing,workspace,error:error||issue,db};
}
