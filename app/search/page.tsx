"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {useWorkspace} from "@/lib/use-workspace";
import {Search} from "lucide-react";
type Hit={id:string;label:string;category:string;href:string};
const groups=[{table:"customers",field:"name",title:"Customers",param:"customer"},{table:"jobs",field:"title",title:"Jobs",param:"job"},{table:"quotes",field:"quote_number",title:"Quotes",param:"quote"},{table:"invoices",field:"invoice_number",title:"Invoices",param:"invoice"}] as const;
export default function Page(){
 const {db,workspace,manage,error}=useWorkspace();
 const [input,setInput]=useState(""),[results,setResults]=useState<Hit[]>([]),[busy,setBusy]=useState(false),[issue,setIssue]=useState(""),[retry,setRetry]=useState(0),[done,setDone]=useState("");
 useEffect(()=>{
  let active=true;
  setResults([]);setDone("");setIssue("");
  const value=input.trim();if(!workspace||value.length<2){setBusy(false);return;}
  setBusy(true);
  const controller=new AbortController();
  const timer=setTimeout(async()=>{
   try{
    const pattern="%"+value.replace(/[\\%_*]/g,x=>"\\"+x)+"%";
    const available=groups.filter(g=>manage||g.table==="jobs"||g.table==="customers");
    const replies=await Promise.all(available.map(async g=>{
     const r=await db.from(g.table).select("id,"+g.field).eq("business_id",workspace.id).ilike(g.field,pattern).order(g.field).order("id").limit(10).abortSignal(controller.signal);
     if(r.error)throw Error("Search could not load all categories.");
     return (r.data||[]).map(row=>{const item=row as unknown as Record<string,string>;return {id:item.id,label:item[g.field],category:g.title,href:"/"+g.table+"?"+g.param+"="+encodeURIComponent(item.id)}});
    }));
    if(active){setResults(replies.flat());setDone(value);}
   }catch{if(active)setIssue("Search is unavailable. Check your connection and retry.");}
   finally{if(active)setBusy(false);}
  },300);
  return()=>{active=false;clearTimeout(timer);controller.abort()};
 },[db,workspace?.id,workspace?.userId,manage,input,retry]);
 return <div className="space-y-4 max-w-3xl"><header><h1 className="text-2xl font-bold">Search workspace</h1><p className="text-sm text-slate-500">Find customers by name, jobs by title and, with management access, quotes or invoices by reference. Up to 10 matches per category.</p></header><div className="card p-4 space-y-3"><label htmlFor="workspace-search" className="label">Search records</label><div className="flex items-center gap-2"><Search size={20}/><input id="workspace-search" className="input" maxLength={100} value={input} onChange={e=>setInput(e.target.value)} placeholder="Name, job title or reference" autoComplete="off"/></div>{error&&<p role="alert">{error}</p>}{issue?<div role="alert" className="space-y-2"><p>{issue}</p><button className="btn-secondary" onClick={()=>setRetry(x=>x+1)}>Retry</button></div>:busy?<p role="status">Searching…</p>:input.trim().length<2?<p className="text-sm text-slate-500">Enter at least two characters.</p>:done===input.trim()&&!results.length?<p role="status">No matching records.</p>:null}{done===input.trim()&&results.length>0&&<div className="space-y-2">{results.map(r=><Link key={r.category+":"+r.id} href={r.href} className="block rounded-lg border p-3 hover:bg-slate-50 dark:hover:bg-slate-800"><span className="text-xs text-slate-500">{r.category}</span><p className="font-medium break-words">{r.label||"Unnamed record"}</p></Link>)}</div>}</div></div>;
}
