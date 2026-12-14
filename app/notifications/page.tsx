"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import {useAnnouncements} from "@/lib/use-announcements";
import {useWorkspace} from "@/lib/use-workspace";
type Notice={id:string;title:string;detail:string;href:string;kind:string};
function day(d:Date){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
function Notifications(){
 const announcements=useAnnouncements();
 const {db,workspace,error,manage}=useWorkspace();const [result,setResult]=useState<{scope:string;items:Notice[]}|null>(null),[filter,setFilter]=useState("all"),[issue,setIssue]=useState(""),[loading,setLoading]=useState(true),[refresh,setRefresh]=useState(0);
 const scope=workspace?`${workspace.userId}:${workspace.id}:${workspace.role}`:"";
 const items=result?.scope===scope?result.items:[];
 useEffect(()=>{const update=()=>{if(document.visibilityState==="visible")setRefresh(x=>x+1)};window.addEventListener("focus",update);document.addEventListener("visibilitychange",update);const timer=window.setInterval(update,60000);return()=>{window.removeEventListener("focus",update);document.removeEventListener("visibilitychange",update);window.clearInterval(timer)}},[]);
 useEffect(()=>{if(!workspace)return;let active=true;setLoading(true);(async()=>{
 const today=day(new Date()),until=day(new Date(Date.now()+7*86400000));
 const [jobs,invoices,quotes]=await Promise.all([db.from("jobs").select("id,title,scheduled_date,status").eq("business_id",workspace.id).in("status",["scheduled","in-progress"]).lte("scheduled_date",until).order("scheduled_date").limit(100),manage?db.from("invoices").select("id,invoice_number,total,amount_paid,due_date,status").eq("business_id",workspace.id).lt("due_date",today).not("status","in","(draft,void,cancelled,paid)").order("due_date").limit(100):Promise.resolve({data:[],error:null}),manage?db.from("quotes").select("id,quote_number,valid_until,status").eq("business_id",workspace.id).in("status",["draft","sent"]).lte("valid_until",until).limit(100):Promise.resolve({data:[],error:null})]);
 if(!active)return;const next:Notice[]=[];
 for(const j of jobs.data||[])next.push({id:"j"+j.id,title:j.title,detail:(j.scheduled_date<today?"Past scheduled date: ":"Scheduled: ")+j.scheduled_date,href:"/jobs?job="+encodeURIComponent(j.id),kind:"Jobs"});
 for(const i of invoices.data||[])if(!["draft","void","cancelled"].includes(i.status)&&Number(i.total)>Number(i.amount_paid))next.push({id:"i"+i.id,title:"Overdue invoice "+i.invoice_number,detail:"Payment due "+i.due_date,href:"/invoices?invoice="+encodeURIComponent(i.id),kind:"Invoices"});
 for(const q of quotes.data||[])next.push({id:"q"+q.id,title:"Quote "+q.quote_number,detail:"Validity ends "+q.valid_until,href:"/quotes?quote="+encodeURIComponent(q.id),kind:"Quotes"});
 setResult({scope,items:next});setIssue([jobs,invoices,quotes].some(r=>r.error)?"Some reminders could not load.":"");
 })().catch(()=>{if(active)setIssue("Could not load reminders.")}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[db,workspace,manage,refresh,scope]);
 const combined:Notice[]=[...announcements.items.filter(a=>!a.is_read).map(a=>({id:"a"+a.id,title:a.title,detail:"Company "+a.category+" · "+a.priority,href:"/announcements",kind:"Announcements"})),...items];
 if(error)return <p role="alert">{error}</p>;
 return <div className="space-y-5"><div className="flex flex-wrap justify-between gap-3"><div><h1 className="text-2xl font-bold">Notification centre</h1><p className="text-sm text-slate-500">Company announcements and live reminders from your workspace.</p></div><button className="btn-secondary" onClick={()=>setRefresh(x=>x+1)}>Refresh</button></div><Link href="/announcements" className="btn-primary">Company announcements ({announcements.unread} unread)</Link><div className="flex flex-wrap gap-2">{["all","Announcements","Jobs","Invoices","Quotes"].filter(x=>manage||["all","Announcements","Jobs"].includes(x)).map(x=><button key={x} aria-pressed={filter===x} className={filter===x?"btn-primary":"btn-secondary"} onClick={()=>setFilter(x)}>{x==="all"?"All":x}</button>)}</div>{issue&&<p role="alert">{issue}</p>}{loading?<p>Loading reminders...</p>:<section className="card p-4 divide-y divide-slate-200">{combined.filter(i=>filter==="all"||i.kind===filter).length===0?<p className="p-4">No reminders to display.</p>:combined.filter(i=>filter==="all"||i.kind===filter).map(i=><article key={i.id} className="py-4 flex flex-wrap items-center gap-3 justify-between"><div><p className="font-semibold">{i.title}</p><p className="text-sm text-slate-500">{i.detail}</p></div><Link className="btn-secondary" href={i.href}>Open {i.kind.toLowerCase()}</Link></article>)}</section>}</div>
}
export default function Page(){return <AppShell><Notifications/></AppShell>}
