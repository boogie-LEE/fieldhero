"use client";
import {useState,useCallback} from "react";
import {useWorkspace} from "@/lib/use-workspace";
export function useModule(workspaceEnabled=true){
 const {db,workspace,manage,error}=useWorkspace(workspaceEnabled),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const rpc=useCallback(async(name:string,params:Record<string,unknown>={})=>{if(!workspace)throw Error("Workspace unavailable");const r=await db.rpc(name,{p_business:workspace.id,...params});if(r.error)throw Error(r.error.message);return r.data},[db,workspace]);
 async function run(fn:()=>Promise<void>){if(busy)return;setBusy(true);setNotice("");try{await fn()}catch(e){setNotice(e instanceof Error?e.message:"Operation failed")}finally{setBusy(false)}}
 return {db,workspace,manage,error,rpc,run,busy,notice,setNotice};
}
