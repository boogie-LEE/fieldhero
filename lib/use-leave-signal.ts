"use client";
import {useEffect,useRef,useState} from "react";
import {useWorkspace} from "@/lib/use-workspace";
// Minimal recipient-scoped events; the payload itself is never trusted or rendered.
// A fresh RLS-protected read supplies the latest event. Polling covers missed changes.
export function useLeaveSignal(enabled:boolean,onUpdate:()=>void){
 const {db,workspace}=useWorkspace();
 const id=workspace?.id,user=workspace?.userId,role=workspace?.role;
 const callback=useRef(onUpdate);callback.current=onUpdate;
 const [connected,setConnected]=useState(false);
 useEffect(()=>{
  setConnected(false);if(!enabled||!id||!user)return;
  let alive=true,running=false,again=false,initialized=false,last:string|null=null;
  let channel:ReturnType<typeof db.channel>|null=null,interval:ReturnType<typeof setInterval>|undefined;
  async function refresh(){
   if(!alive)return;if(running){again=true;return}running=true;
   try{
    const r=await db.from("leave_update_events").select("id").eq("business_id",id).eq("recipient_id",user).order("created_at",{ascending:false}).order("id",{ascending:false}).limit(1);
    if(!alive||r.error)return;
    const latest=r.data?.[0]?.id??null;
    if(initialized&&latest&&latest!==last)callback.current();
    last=latest;initialized=true;
    if(!channel){
      channel=db.channel("leave-updates:"+id+":"+user+":"+crypto.randomUUID()).on("system",{},(payload:{extension?:string;status?:string})=>{if(alive&&payload.extension==="postgres_changes"&&payload.status==="ok"){setConnected(true);void refresh()}}).on("postgres_changes",{event:"INSERT",schema:"public",table:"leave_update_events",filter:"recipient_id=eq."+user},()=>{void refresh()}).subscribe(status=>{if(alive){if(status!=="SUBSCRIBED")setConnected(false);else void refresh()}});
    }
   }catch{/* Access or connectivity unavailable; no assumed event. */}
   finally{running=false;if(again&&alive){again=false;void refresh()}}
  }
  const focus=()=>{if(document.visibilityState==="visible")void refresh()};
  interval=setInterval(()=>{if(document.visibilityState==="visible")void refresh()},30000);void refresh();window.addEventListener("focus",focus);window.addEventListener("online",focus);document.addEventListener("visibilitychange",focus);
  return()=>{alive=false;if(interval)clearInterval(interval);if(channel)void db.removeChannel(channel);window.removeEventListener("focus",focus);window.removeEventListener("online",focus);document.removeEventListener("visibilitychange",focus)};
 },[db,id,user,role,enabled]);
 return connected;
}
