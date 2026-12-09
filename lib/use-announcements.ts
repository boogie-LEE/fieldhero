"use client";
import {useEffect,useState,useRef,useCallback} from "react";
import {useWorkspace} from "@/lib/use-workspace";
export type Announcement={id:string;title:string;body:string;category:string;priority:string;meeting_at:string|null;meeting_location:string|null;created_at:string;is_read:boolean;read_count:number|null};
const pending=new WeakMap<object,Map<string,Promise<any>>>();
function inbox(db:ReturnType<typeof useWorkspace>["db"],id:string){let m=pending.get(db);if(!m){m=new Map();pending.set(db,m)}const old=m.get(id);if(old)return old;const req=Promise.resolve(db.rpc("announcement_inbox",{p_business:id}));m.set(id,req);const clear=()=>{if(m?.get(id)===req)m.delete(id)};void req.then(clear,clear);return req;}
export function useAnnouncements(){
 const {db,workspace,manage,error:workspaceError}=useWorkspace();
 const scope=workspace?workspace.userId+":"+workspace.id+":"+workspace.role:"";
 const [loadedScope,setLoadedScope]=useState("");
 const [items,setItems]=useState<Announcement[]>([]),[unread,setUnread]=useState(0),[error,setError]=useState(""),[loading,setLoading]=useState(true);
 const seq=useRef(0);
 const refresh=useCallback(async()=>{if(!workspace)return;const n=++seq.current;const r=await inbox(db,workspace.id);if(n!==seq.current)return;setLoadedScope(scope);if(r.error){setItems([]);setUnread(0);setError(r.error.message)}else{setItems(r.data?.items||[]);setUnread(Number(r.data?.unread||0));setError("")}setLoading(false)},[db,workspace,scope]);
 useEffect(()=>{if(!workspace)return;void refresh();const interval=window.setInterval(()=>{if(document.visibilityState==="visible")void refresh()},30000);const focus=()=>void refresh();window.addEventListener("focus",focus);window.addEventListener("fh-announcements-changed",focus);return()=>{seq.current++;clearInterval(interval);window.removeEventListener("focus",focus);window.removeEventListener("fh-announcements-changed",focus)}},[refresh,workspace]);
 async function action(name:string,params:Record<string,unknown>){if(!workspace)throw Error("Workspace unavailable.");const r=await db.rpc(name,{p_business:workspace.id,...params});if(r.error)throw Error(r.error.message);await refresh();window.dispatchEvent(new Event("fh-announcements-changed"));return r.data}
 return {workspace,manage,items:scope&&scope===loadedScope?items:[],unread:scope&&scope===loadedScope?unread:0,error:workspaceError||(scope===loadedScope?error:""),loading:loading||scope!==loadedScope,refresh,action};
}
