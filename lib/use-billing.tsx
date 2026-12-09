"use client";
import {createContext,useContext,useEffect,useState} from "react";
import {useWorkspace} from "@/lib/use-workspace";
import type {BillingStatus} from "@/lib/billing-plans";
function useBillingState(enabled:boolean){
 const {db,workspace,error}=useWorkspace();
 const scope=workspace?workspace.userId+":"+workspace.id+":"+workspace.role:"";
 const id=workspace?.id;
 const [result,setResult]=useState<{scope:string;billing:BillingStatus|null;issue:string}|null>(null);
 useEffect(()=>{if(!enabled)return;if(!id||!scope){setResult(null);return;}let active=true,running=false;
 const load=async()=>{if(running)return;running=true;try{const r=await db.rpc("workspace_billing_status",{p_business:id});if(active)setResult({scope,billing:r.error?null:r.data,issue:r.error?"Could not verify subscription status.":""})}catch{if(active)setResult({scope,billing:null,issue:"Could not verify subscription status."})}finally{running=false}};
 void load();const interval=setInterval(()=>{if(document.visibilityState==="visible")void load()},30000);window.addEventListener("focus",load);window.addEventListener("fh-billing-changed",load);return()=>{active=false;clearInterval(interval);window.removeEventListener("focus",load);window.removeEventListener("fh-billing-changed",load)}},[db,id,scope,enabled]);
 return {billing:scope&&result?.scope===scope?result.billing:null,workspace,error:error||(result?.scope===scope?result?.issue||"":""),db};
}
const BillingContext=createContext<ReturnType<typeof useBillingState>|null>(null);
export function BillingProvider({children}:{children:React.ReactNode}){
 const value=useBillingState(true);
 return <BillingContext.Provider value={value}>{children}</BillingContext.Provider>;
}
export function useBilling(){const shared=useContext(BillingContext);const fallback=useBillingState(!shared);return shared??fallback;}
