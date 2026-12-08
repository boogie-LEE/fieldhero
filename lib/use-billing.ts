"use client";
import {useEffect,useState} from "react";
import {useWorkspace} from "@/lib/use-workspace";
import type {BillingStatus} from "@/lib/billing-plans";
const pending=new WeakMap<object,Map<string,Promise<any>>>();
function billingRequest(db:ReturnType<typeof useWorkspace>["db"],id:string){let m=pending.get(db);if(!m){m=new Map();pending.set(db,m)}const old=m.get(id);if(old)return old;const req=Promise.resolve(db.rpc("workspace_billing_status",{p_business:id}));m.set(id,req);const clear=()=>{if(m?.get(id)===req)m.delete(id)};void req.then(clear,clear);return req;}
export function useBilling(){
 const {db,workspace,error}=useWorkspace();
 const [result,setResult]=useState<{id:string;billing:BillingStatus|null;issue:string}|null>(null);
 const id=workspace?.id;
 useEffect(()=>{if(!id)return;let active=true;const load=async()=>{try{const r=await billingRequest(db,id);if(!active)return;setResult({id,billing:r.error?null:r.data,issue:r.error?"Could not verify subscription status.":""})}catch{if(active)setResult({id,billing:null,issue:"Could not verify subscription status."})}};void load();const interval=setInterval(()=>{if(document.visibilityState==="visible")void load()},30000);window.addEventListener("focus",load);return()=>{active=false;clearInterval(interval);window.removeEventListener("focus",load)}},[db,id]);
 return {billing:result?.id===id?result?.billing??null:null,workspace,error:error||(result?.id===id?result?.issue||"":""),db};
}
