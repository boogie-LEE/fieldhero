"use client";
import {createContext,useContext,useEffect,useMemo,useState} from "react";
import {createClient} from "@/lib/supabase/client";
type Workspace={industry:string;id:string;userId:string;role:string;currency:string;name:string;taxRate:number;taxLabel:string;email:string};
type Client=ReturnType<typeof createClient>;
// Share only concurrent requests, never persist authenticated results across sessions.
const pending=new WeakMap<Client,Promise<Workspace>>();
const invalidation=new WeakSet<Client>();
function invalidateOnce(db:Client){if(invalidation.has(db))return;invalidation.add(db);pending.delete(db);queueMicrotask(()=>invalidation.delete(db));}
function loadWorkspace(db:Client):Promise<Workspace>{
 const existing=pending.get(db);if(existing)return existing;
 const request=(async()=>{const {data:{user},error:authError}=await db.auth.getUser();if(authError||!user)throw Error("Sign in again.");
 const m=await db.from("business_members").select("business_id,role").eq("user_id",user.id).order("created_at").order("business_id").limit(1).maybeSingle();
 if(m.error||!m.data)throw Error("Workspace unavailable.");
 const r=await db.from("businesses").select("currency_code,name,tax_rate,tax_label,industry").eq("id",m.data.business_id).single();if(r.error)throw Error(r.error.message);
 return {industry:r.data.industry,id:m.data.business_id,userId:user.id,role:m.data.role,currency:r.data.currency_code||"ZAR",name:r.data.name||"FieldHero",taxRate:Math.min(100,Math.max(0,Number(r.data.tax_rate||0))),taxLabel:r.data.tax_label||"VAT",email:user.email||""};
 })();pending.set(db,request);void request.then(()=>{if(pending.get(db)===request)pending.delete(db)},()=>{if(pending.get(db)===request)pending.delete(db)});return request;
}
function useWorkspaceState(enabled:boolean){const db=useMemo(()=>createClient(),[]);const [workspace,setWorkspace]=useState<Workspace|null>(null),[error,setError]=useState("");
 useEffect(()=>{
   if(!enabled)return;
   let active=true,sequence=0,expectedUser:string|undefined;
   let timer:ReturnType<typeof setTimeout>|undefined;
   const refresh=async()=>{
     const attempt=++sequence;
     try{
       const next=await loadWorkspace(db);
       if(!active||attempt!==sequence)return;
       if(expectedUser && next.userId!==expectedUser)throw Error("Sign in again.");
       expectedUser=next.userId;
       setError("");
       setWorkspace(previous=>previous&&Object.keys(next).every(key=>previous[key as keyof Workspace]===next[key as keyof Workspace])?previous:next);
     }catch(e){
       if(!active||attempt!==sequence)return;
       // A sign-in can resolve while the first getUser is still reading an older
       // session. Retry once with the current identity before showing any data.
       if(attempt===1 && expectedUser){timer=setTimeout(refresh,0);return}
       setWorkspace(null);
       setError(e instanceof Error?e.message:"Workspace unavailable.");
     }
   };
   const changed=()=>{invalidateOnce(db);void refresh()};
   void refresh();
   const {data:{subscription}}=db.auth.onAuthStateChange((event,session)=>{
     if(!active)return;
     const userId=session?.user.id;
     if(event==="SIGNED_IN" && userId){
       if(userId===expectedUser)return;
       if(!expectedUser && sequence===1 && pending.has(db)){
         // Initial SIGNED_IN and getUser often overlap on a mobile reload.
         // Finish the verified request only if its identity matches the event.
         expectedUser=userId;
         return;
       }
     }
     if(event==="SIGNED_OUT"||event==="SIGNED_IN"||event==="USER_UPDATED"){
       expectedUser=event==="SIGNED_OUT"?undefined:userId;
       sequence++;
       invalidateOnce(db);
       setWorkspace(null);
       setError(event==="SIGNED_OUT"?"Sign in again.":"");
       if(timer)clearTimeout(timer);
       if(event!=="SIGNED_OUT")timer=setTimeout(refresh,0);
     }
   });
   window.addEventListener("fh-business-updated",changed);
   return()=>{
     active=false;
     subscription.unsubscribe();
     if(timer)clearTimeout(timer);
     window.removeEventListener("fh-business-updated",changed);
   };
 },[db,enabled]);
 return {db,workspace,error,manage:!!workspace&&["owner","admin","manager"].includes(workspace.role)};
}

const WorkspaceContext=createContext<ReturnType<typeof useWorkspaceState>|null>(null);
export function WorkspaceProvider({children}:{children:React.ReactNode}){
 const value=useWorkspaceState(true);
 return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}
export function useWorkspace(enabled=true){
 const shared=useContext(WorkspaceContext);
 const fallback=useWorkspaceState(enabled&&!shared);
 return shared??fallback;
}
