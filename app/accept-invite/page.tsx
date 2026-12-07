"use client";
import {useEffect,useMemo,useState} from "react";
import Link from "next/link";
import {createClient} from "@/lib/supabase/client";
import {useRouter} from "next/navigation";
export default function Page(){
 const db=useMemo(()=>createClient(),[]),router=useRouter();
 const [ready,setReady]=useState(false),[message,setMessage]=useState("Checking your invitation..."),[password,setPassword]=useState(""),[confirmPassword,setConfirmPassword]=useState(""),[busy,setBusy]=useState(false);
 useEffect(()=>{let active=true;const params=new URLSearchParams(location.hash.slice(1));const access=params.get("access_token"),refresh=params.get("refresh_token");const query=new URLSearchParams(location.search),code=query.get("code");
 (async()=>{if(params.get("type")==="invite"&&access&&refresh){const r=await db.auth.setSession({access_token:access,refresh_token:refresh});if(r.error)throw r.error;}else if(code){const r=await db.auth.exchangeCodeForSession(code);if(r.error)throw r.error;}else throw Error("Open the original invitation link from your email.");
 history.replaceState(null,"",location.pathname);
 const u=await db.auth.getUser();if(u.error||!u.data.user)throw Error("Invitation session unavailable.");
 const m=await db.from("business_members").select("role").eq("user_id",u.data.user.id).limit(1).maybeSingle();if(m.error||!m.data)throw Error("Workspace invitation unavailable.");
 if(active){setReady(true);setMessage("");}
 })().catch(()=>{if(active)setMessage("This invitation could not be verified. Ask your employer for assistance or sign in if your account is already set up.")});return()=>{active=false}},[db]);
 async function save(e:React.FormEvent){e.preventDefault();if(!ready||busy)return;if(password.length<12||password!==confirmPassword){setMessage("Use at least 12 characters and matching passwords.");return}setBusy(true);try{const r=await db.auth.updateUser({password});if(r.error)throw r.error;router.replace("/dashboard");router.refresh()}catch(e){setMessage(e instanceof Error?e.message:"Unable to set password.");setBusy(false)}}
 return <main className="fh-auth min-h-screen grid place-items-center p-5"><section className="card max-w-md w-full p-6 space-y-5"><h1 className="text-2xl font-bold">Join your FieldHero team</h1><p className="text-sm text-slate-500">Your employer pays for your workspace. Set your own password, then sign in to view assigned jobs and company updates. Never share your password with your employer or FieldHero support.</p>{message&&<p role="status" className="text-sm">{message}</p>}{ready&&<form className="space-y-4" onSubmit={save}><label className="label">New password<input className="input" type="password" autoComplete="new-password" minLength={12} required value={password} onChange={e=>setPassword(e.target.value)}/></label><label className="label">Confirm password<input className="input" type="password" autoComplete="new-password" required value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)}/></label><button className="btn-primary w-full" disabled={busy}>Set password and join team</button></form>}<Link href="/login" className="btn-secondary w-full">Return to sign in</Link></section></main>
}
