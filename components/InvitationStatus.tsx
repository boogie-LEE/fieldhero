"use client";
import {useEffect,useState} from "react";
import {useWorkspace} from "@/lib/use-workspace";
type Invite={email:string;role:string;expires_at:string;accepted_at:string|null};
export default function InvitationStatus(){const {db,workspace,manage}=useWorkspace(),[items,setItems]=useState<Invite[]>([]),[error,setError]=useState("");
async function load(){if(!workspace||!manage)return;const r=await db.rpc("employee_invitation_status",{p_business:workspace.id});if(r.error)setError("Invitation status unavailable");else{setItems(r.data||[]);setError("")}}
useEffect(()=>{void load()},[workspace,manage]);if(!manage)return null;
return <section className="card p-5 space-y-3"><h2 className="font-semibold">Employee invitation tracker</h2><p className="text-sm text-slate-500">Account provisioned means the employee record has been linked, not that they have opened the email or completed password setup. Invitations may expire; verify email and ask staff to sign in or use password recovery if already provisioned.</p><button className="btn-secondary" onClick={load}>Refresh invitations</button>{error&&<p role="alert">{error}</p>}{items.map(x=><article key={x.email} className="border-t pt-2"><p className="break-all">{x.email}</p><p className="text-xs capitalize">{x.role} · {x.accepted_at?"Account provisioned":Date.parse(x.expires_at)<Date.now()?"Expired":"Awaiting account provisioning"}</p></article>)}</section>}
