"use client";
import {createContext,useContext,useEffect,useState} from "react";
import {useWorkspace} from "@/lib/use-workspace";
import type {BillingStatus} from "@/lib/billing-plans";
import {isBillingStatus} from "@/lib/billing-response";
function useBillingState(enabled:boolean){
 const {db,workspace,error}=useWorkspace();
 const scope=workspace?workspace.userId+":"+workspace.id+":"+workspace.role:"";
 const id=workspace?.id;
 const [result,setResult]=useState<{scope:string;billing:BillingStatus|null;issue:string}|null>(null);
 useEffect(()=>{
   if(!enabled)return;
   if(!id||!scope){setResult(null);return;}
   let active=true,running=false,recheck=false,revision=0,lastStarted=0;
   function publish(billing:BillingStatus|null) {
     if(!active)return;
     const issue=billing?"":"Could not verify subscription status.";
     // Most checks are unchanged. Keep the same context instead of re-rendering every page.
     setResult(previous=>previous?.scope===scope && previous.issue===issue &&
       JSON.stringify(previous.billing)===JSON.stringify(billing) ? previous : {scope,billing,issue});
   }
   async function load(){
     if(!active||running)return;
     running=true;lastStarted=Date.now();const attempt=revision;
     try{
       const r=await db.rpc("workspace_billing_status",{p_business:id});
       if(attempt===revision)publish(!r.error&&isBillingStatus(r.data)?r.data:null);
     }catch{if(attempt===revision)publish(null)}
     finally{
       running=false;
       if(recheck&&active){recheck=false;void load()}
     }
   }
   // A payment callback can arrive while an older status request is in flight.
   const changed=()=>{revision++;if(running)recheck=true;else void load()};
   const check=()=>{if(document.visibilityState==="visible"&&Date.now()-lastStarted>=5000)void load()};
   void load();
   const interval=setInterval(check,30000);
   window.addEventListener("focus",check);
   document.addEventListener("visibilitychange",check);
   window.addEventListener("online",changed);
   window.addEventListener("fh-billing-changed",changed);
   return()=>{
     active=false;
     clearInterval(interval);
     window.removeEventListener("focus",check);
     document.removeEventListener("visibilitychange",check);
     window.removeEventListener("online",changed);
     window.removeEventListener("fh-billing-changed",changed);
   };
 },[db,id,scope,enabled]);
 return {billing:scope&&result?.scope===scope?result.billing:null,workspace,error:error||(result?.scope===scope?result?.issue||"":""),db};
}
const BillingContext=createContext<ReturnType<typeof useBillingState>|null>(null);
export function BillingProvider({children}:{children:React.ReactNode}){
 const value=useBillingState(true);
 return <BillingContext.Provider value={value}>{children}</BillingContext.Provider>;
}
export function useBilling(){const shared=useContext(BillingContext);const fallback=useBillingState(!shared);return shared??fallback;}
