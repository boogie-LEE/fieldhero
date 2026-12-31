"use client";
import {useEffect,useState} from "react";
import {playMode} from "@/lib/play-mode";
type InstallEvent=Event & {prompt:()=>Promise<void>;userChoice:Promise<{outcome:string}>};

export default function InstallApp(){
 const [prompt,setPrompt]=useState<InstallEvent|null>(null);
 const [updated,setUpdated]=useState(false);
 useEffect(()=>{
  if(playMode)return;
  const listener=(e:Event)=>{e.preventDefault();setPrompt(e as InstallEvent)};
  window.addEventListener("beforeinstallprompt",listener);
  const worker="serviceWorker" in navigator?navigator.serviceWorker:null;
  let current=worker?.controller;
  let lastCheck=Date.now();
  const changed=()=>{
   // Never refresh a working form automatically. The user may still have drafts.
   if(current&&current!==worker?.controller)setUpdated(true);
   current=worker?.controller;
  };
  const check=(force=false)=>{
   if(!worker||document.hidden||!navigator.onLine||(!force&&Date.now()-lastCheck<60000))return;
   lastCheck=Date.now();
   void worker.getRegistration().then(reg=>reg?.update()).catch(()=>{});
  };
  const resume=()=>check();
  const reconnect=()=>check(true);
  // Cover long-running sessions even when a tester never backgrounds the app.
  const timer=worker?window.setInterval(resume,5*60*1000):undefined;
  worker?.addEventListener("controllerchange",changed);
  void worker?.register("/sw.js",{updateViaCache:"none"}).catch(()=>{});
  document.addEventListener("visibilitychange",resume);
  window.addEventListener("online",reconnect);
  return()=>{
    window.clearInterval(timer);
    worker?.removeEventListener("controllerchange",changed);
    document.removeEventListener("visibilitychange",resume);
    window.removeEventListener("online",reconnect);
    window.removeEventListener("beforeinstallprompt",listener);
  };
 },[]);
 if(updated)return <aside role="status" className="fixed inset-x-3 top-4 z-50 mx-auto max-w-sm card p-4 space-y-3 shadow-lg">
  <strong>FieldHero Beta update available</strong>
  <p className="text-sm">Finish and save open forms before reloading.</p>
  <div className="flex gap-2">
    <button className="btn-primary" onClick={()=>window.location.reload()}>Reload</button>
    <button className="btn-secondary" onClick={()=>setUpdated(false)}>Later</button>
  </div>
 </aside>;
 return prompt?<button className="fh-install-prompt btn-primary fixed bottom-6 right-4 z-30 shadow-lg" onClick={async()=>{await prompt.prompt();await prompt.userChoice;setPrompt(null)}}>Install FieldHero Beta</button>:null;
}
