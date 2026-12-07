"use client";
import {useEffect,useState} from "react";
import {useWorkspace} from "@/lib/use-workspace";
import type {BillingStatus} from "@/lib/billing-plans";
const pending=new WeakMap<object,Map<string,Promise<any>>>();
function billingRequest(db:ReturnType<typeof useWorkspace>["db"],id:string){let m=pending.get(db);if(!m){m=new Map();pending.set(db,m)}const old=m.get(id);if(old)return old;const req=Promise.resolve(db.rpc("workspace_billing_status",{p_business:id}));m.set(id,req);const clear=()=>{if(m?.get(id)===req)m.delete(id)};void req.then(clear,clear);return req;}
export function useBilling(){
 const {db,workspace,error}=useWorkspace();
 const [billing,setBilling]=useState<BillingStatus|null>(null),[issue,setIssue]=useState("");
 useEffect(()=>{if(!workspace)return;let active=true;const load=async()=>{const r=await billingRequest(db,workspace.id);if(!active)return;if(r.error){setBilling(null);setIssue("Could not verify subscription status.")}else{setBilling(r.data);setIssue("")}};void load();const interval=setInterval(()=>{if(document.visibilityState==="visible")void load()},30000);window.addEventListener("focus",load);return()=>{active=false;clearInterval(interval);window.removeEventListener("focus",load)}},[db,workspace]);
 return {billing,workspace,error:error||issue,db};
}
