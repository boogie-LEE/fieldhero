"use client";
import {useEffect,useState} from "react";
import {useWorkspace} from "@/lib/use-workspace";
type Member={user_id:string;email:string;role:string;joined_at:string};
export default function TeamAccess(){
 const {db,workspace}=useWorkspace(),[members,setMembers]=useState<Member[]>([]),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const allowed=workspace&&["owner","admin"].includes(workspace.role);
 async function load(){if(!workspace||!allowed)return;const r=await db.rpc("list_team_access",{p_business:workspace.id});if(r.error){setMembers([]);setMessage("Team access unavailable: "+r.error.message)}else setMembers(r.data||[])}
 useEffect(()=>{void load()},[workspace]);
 async function change(member:Member,role:string){if(!workspace||!allowed||busy||!confirm(role==="revoke"?"Remove this person's access? Their previous work history will be retained.":"Change this member's workspace permissions?"))return;setBusy(true);try{const r=await db.rpc("manage_team_access",{p_business:workspace.id,p_user:member.user_id,p_role:role});if(r.error)throw Error(r.error.message);setMessage("Team access updated.");await load()}catch(e){setMessage(e instanceof Error?e.message:"Access change failed")}finally{setBusy(false)}}
 if(!allowed)return null;
 return <section className="card p-5 space-y-4"><h2 className="font-semibold">Team account access</h2><p className="text-sm text-slate-500">Manage who can sign in to your business. Removing access keeps employee records and history; it does not delete their FieldHero account or access to other businesses. To revoke access, use this section instead of only marking an employee inactive.</p>{message&&<p role="status" className="text-sm">{message}</p>}{members.map(m=><div key={m.user_id} className="border-t pt-3 flex flex-wrap justify-between gap-3 items-center"><div className="min-w-0"><p className="font-medium break-all">{m.email}</p><p className="text-xs capitalize text-slate-500">{m.role}</p></div>{["employee","manager"].includes(m.role)&&<div className="flex flex-wrap gap-2"><button className="btn-secondary" disabled={busy} onClick={()=>change(m,m.role==="employee"?"manager":"employee")}>{m.role==="employee"?"Make manager":"Make employee"}</button><button className="btn-danger" disabled={busy} onClick={()=>change(m,"revoke")}>Remove access</button></div>}</div>)}<button className="btn-secondary" disabled={busy} onClick={load}>Refresh team</button></section>
}
