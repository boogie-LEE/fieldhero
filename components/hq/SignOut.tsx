"use client";
import {useState} from "react";
import {createClient} from "@/lib/supabase/client";
export default function HQSignOut(){const [error,setError]=useState("");return <><button className="btn-secondary" onClick={async()=>{const r=await createClient().auth.signOut({scope:"local"});if(r.error)setError("Sign out failed.");else window.location.replace("/hq/login")}}>Sign out</button>{error&&<p role="alert">{error}</p>}</>}
