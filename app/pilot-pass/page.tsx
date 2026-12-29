"use client";
import {useEffect,useState} from "react";
import Desk from "@/components/pilot/Desk";
export default function Pass(){
 const [token,setToken]=useState<string|null>(null);
 useEffect(()=>{
  function openLink(){
  const value=location.hash.slice(1);
  if(!value)return;
  history.replaceState(null,"",location.pathname);
  setToken(/^[0-9a-f]{64}$/.test(value)?value:"");
  }
  openLink();window.addEventListener("hashchange",openLink);return()=>window.removeEventListener("hashchange",openLink);
 },[]);
 return <main className="max-w-2xl mx-auto p-5 space-y-4">
 <h1 className="text-xl font-bold">FieldHero · Private beta</h1>
 <p>Sample data only. No charges. Keep your link private.</p>
 {token?<Desk key={token} capability={token}/>:<p>Open your original invitation to continue.</p>}
 </main>;
}
