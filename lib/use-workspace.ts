"use client";
import {useEffect,useMemo,useState} from "react";
import {createClient} from "@/lib/supabase/client";
export function useWorkspace(){
 const db=useMemo(()=>createClient(),[]);
 const [workspace,setWorkspace]=useState<{id:string;role:string;currency:string;name:string}|null>(null);
 const [error,setError]=useState("");
 useEffect(()=>{let active=true;const load=async()=>{
 const {data:{user},error:authError}=await db.auth.getUser();if(authError||!user)throw Error("Sign in again.");
 const m=await db.from("business_members").select("business_id,role").eq("user_id",user.id).order("created_at").order("business_id").limit(1).maybeSingle();
 if(m.error||!m.data)throw Error("Workspace unavailable.");
 const r=await db.from("businesses").select("currency_code,name").eq("id",m.data.business_id).single();
 if(r.error)throw Error(r.error.message);
 if(active){setError("");setWorkspace({id:m.data.business_id,role:m.data.role,currency:r.data.currency_code||"ZAR",name:r.data.name||"FieldHero"});}
 };const refresh=()=>{void load().catch(e=>{if(active)setError(e.message)})};refresh();window.addEventListener("fh-business-updated",refresh);return()=>{active=false;window.removeEventListener("fh-business-updated",refresh)}},[db]);
 return {db,workspace,error,manage:!!workspace&&["owner","admin","manager"].includes(workspace.role)};
}
