"use client";
import {useEffect,useState} from "react";
import AppShell from "@/components/AppShell";
import {createClient} from "@/lib/supabase/client";
type KeyInfo={id:string;friendly_name?:string|null;created_at:string};
export default function SecurityPage(){
 const [keys,setKeys]=useState<KeyInfo[]>([]);
 const [busy,setBusy]=useState(true);
 const [message,setMessage]=useState("");
 const [password,setPassword]=useState("");
 async function load(){
  const {data,error}=await createClient().auth.passkey.list();
  if(error) throw error;
  setKeys(data||[]);
 }
 useEffect(()=>{load().catch(()=>setMessage("Passkeys unavailable. Check project configuration.")).finally(()=>setBusy(false));},[]);
 async function change(id?:string){
  if(busy)return;
  setBusy(true);setMessage("");
  try{
   const client=createClient();
   const {data:{user},error:authError}=await client.auth.getUser();
   if(authError||!user?.email)throw new Error("Sign in again first.");
   const {data:verified,error}=await client.auth.signInWithPassword({email:user.email,password});
   if(error||verified.user?.id!==user.id)throw new Error("Password verification failed.");
   if(id){
    const {error}=await client.auth.passkey.delete({passkeyId:id});if(error)throw error;
   }else{
    if(!window.isSecureContext||!window.PublicKeyCredential)throw new Error("Passkeys are unavailable in this browser.");
    const {error}=await client.auth.registerPasskey();if(error)throw error;
   }
   await load();setMessage(id?"Passkey removed.":"Passkey registered successfully.");
  }catch(e){setMessage(e instanceof Error?e.message:"Passkey operation failed.");}
  finally{setPassword("");setBusy(false);}
 }
 return <AppShell><div className="max-w-xl space-y-4"><h1 className="text-2xl font-bold">Account security</h1><section className="card p-5 space-y-4"><h2 className="font-semibold">Passkeys</h2><p className="text-sm">Register a passkey to sign in with your device. Your password remains available. Device verification may use biometrics or a PIN.</p><label className="label" htmlFor="confirm-password">Confirm your current password</label><input id="confirm-password" type="password" autoComplete="current-password" className="input" value={password} onChange={e=>setPassword(e.target.value)}/><button className="btn-primary" disabled={busy||!password} onClick={()=>void change()}>Register passkey</button>{keys.map(k=><div key={k.id} className="border-t pt-3 flex flex-wrap gap-3 items-center justify-between"><span>{k.friendly_name||"Passkey"}</span><button className="btn-secondary" disabled={busy||!password} onClick={()=>{if(window.confirm("Remove this passkey?"))void change(k.id);}}>Remove</button></div>)}<p role="status" className="text-sm">{busy?"Please wait…":message}</p></section></div></AppShell>;
}
