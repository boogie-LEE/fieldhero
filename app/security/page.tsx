"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import RecoveryPhone from "@/components/RecoveryPhone";
import AppShell from "@/components/AppShell";
import {createClient} from "@/lib/supabase/client";
function SessionControls(){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[email,setEmail]=useState(""),[level,setLevel]=useState(""),[password,setPassword]=useState("");
 useEffect(()=>{const db=createClient();let active=true;Promise.all([db.auth.getUser(),db.auth.mfa.getAuthenticatorAssuranceLevel()]).then(([u,a])=>{if(active){setEmail(u.data.user?.email||"");setLevel(a.data?.currentLevel||"unknown")}}).catch(()=>{if(active)setMessage("Could not check session information.")});return()=>{active=false}},[]);
 async function revoke(){if(busy||!password)return;setBusy(true);setMessage("");try{const db=createClient();const u=await db.auth.getUser();if(!u.data.user?.email)throw Error("Sign in again.");const a=await db.auth.signInWithPassword({email:u.data.user.email,password});if(a.error||a.data.user?.id!==u.data.user.id)throw Error("Password verification failed.");const r=await db.auth.signOut({scope:"others"});if(r.error)throw Error(r.error.message);setMessage("Other refresh sessions revoked. Existing access tokens can remain valid until expiry.");}catch(e){setMessage(e instanceof Error?e.message:"Operation failed")}finally{setBusy(false);setPassword("")}}
 return <section className="card p-5 space-y-4"><h2 className="font-semibold">Account & session security</h2><p className="text-sm break-words">Signed in as {email||"Unknown"}</p><p className="text-sm">Current authentication assurance: {level||"Checking..."}</p><p className="text-sm text-slate-500">Sign out other sessions if you suspect unauthorized access. This does not immediately invalidate all issued access tokens.</p><label className="label">Current password<input type="password" autoComplete="current-password" className="input" value={password} onChange={e=>setPassword(e.target.value)}/></label><button className="btn-danger" disabled={busy||!password} onClick={()=>{if(confirm("Revoke other sessions?"))void revoke()}}>Sign out other sessions</button><p role="status" className="text-sm">{message}</p></section>
}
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
 return <AppShell><div className="max-w-xl space-y-4"><h1 className="text-2xl font-bold">Security centre</h1><SessionControls/><RecoveryPhone/><section className="card p-5 space-y-3"><h2 className="font-semibold">Delete your account and associated data</h2><p className="text-sm">Start a verified deletion request. This is permanent once processed; it is not just account deactivation.</p><Link href="/account-deletion" className="btn-secondary">Request account deletion</Link></section><section className="card p-5 space-y-4"><h2 className="font-semibold">Passkeys</h2><p className="text-sm">Register a passkey to sign in with your device. Your password remains available. Device verification may use biometrics or a PIN.</p><label className="label" htmlFor="confirm-password">Confirm your current password</label><input id="confirm-password" type="password" autoComplete="current-password" className="input" value={password} onChange={e=>setPassword(e.target.value)}/><button className="btn-primary" disabled={busy||!password} onClick={()=>void change()}>Register passkey</button>{keys.map(k=><div key={k.id} className="border-t pt-3 flex flex-wrap gap-3 items-center justify-between"><span>{k.friendly_name||"Passkey"}</span><button className="btn-secondary" disabled={busy||!password} onClick={()=>{if(window.confirm("Remove this passkey?"))void change(k.id);}}>Remove</button></div>)}<p role="status" className="text-sm">{busy?"Please wait…":message}</p></section></div></AppShell>;
}
