"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import {useWorkspace} from "@/lib/use-workspace";
import {playMode} from "@/lib/play-mode";

type Step = [id:string, title:string, detail:string, path:string, action:string];
const managerSteps:Step[]=[
  ["business","Set your business details","Check your currency and tax settings before quoting. You can add a logo later.","/settings","Open business settings"],
  ["customer","Add a customer","Enter the name and contact details you need. Use fictional information when testing.","/customers?new=1","Add customer"],
  ["quote","Prepare a quotation","Choose the saved customer. Check prices, quantities and tax before saving the draft.","/quotes?new=1","New quotation"],
  ["job","Schedule the work","For an accepted quote, use Create job or Open linked job in Quotes. Otherwise create a job for your customer.","/jobs?new=1","New job"],
  ["invoice","Check the invoice","After you complete and approve a job, check for an existing draft. If needed, generate one from the approved job. Check the amount before issuing it.","/invoices?view=draft","Review draft invoices"],
  ["team","Add team members if needed","If you work alone, mark this step as done. Otherwise add an employee and check their role before inviting them.","/employees","Open employees"],
  ["security","Protect your account","Review account recovery and your passkeys.","/security","Review security"],
];
const staffSteps:Step[]=[
  ["jobs","Review assigned jobs","Open a job to check your instructions and scheduled time.","/jobs","View my jobs"],
  ["announcements","Read company announcements","Check for changes from your team.","/announcements","View announcements"],
  ["security","Protect your account","Review account recovery and your passkeys.","/security","Review security"],
];

function Tutorial(){
 const {workspace,manage,error}=useWorkspace();
 const items=manage?managerSteps:staffSteps;
 const key=workspace?"fh-onboarding-v2-"+workspace.userId+"-"+workspace.id+"-"+(manage?"manager":"staff"):"";
 const [state,setState]=useState<{key:string;done:string[];current:number}>({key:"",done:[],current:0});
 const [temporary,setTemporary]=useState(false);

 useEffect(()=>{
   if(!key)return;
   let done:string[]=[];
   setTemporary(false);
   try{
     const raw=JSON.parse(localStorage.getItem(key)||"[]");
     if(Array.isArray(raw))done=Array.from(new Set(raw.filter(x=>typeof x==="string"&&items.some(i=>i[0]===x))));
   }catch{setTemporary(true)}
   const next=items.findIndex(i=>!done.includes(i[0]));
   setState({key,done,current:next<0?0:next});
 },[key,items]);

 if(error||!key||state.key!==key)return <p role="status" className="card p-5">{error||"Loading your workspace setup…"}</p>;
 const {done,current}=state;
 const [id,title,detail,path,action]=items[current];
 const complete=done.length===items.length;
 function change(next:string[],index:number){
   setState({key,done:next,current:index});
   try{localStorage.setItem(key,JSON.stringify(next));setTemporary(false)}
   catch{setTemporary(true)}
 }
 function mark(){
   const next=Array.from(new Set([...done,id]));
   const after=items.findIndex((x,i)=>i>current&&!next.includes(x[0]));
   const first=items.findIndex(x=>!next.includes(x[0]));
   change(next,after>=0?after:first>=0?first:current);
 }
 return <div className="space-y-4 max-w-3xl">
  <header>
   <h1 className="text-2xl font-bold">Get started with FieldHero</h1>
   <p className="text-sm text-slate-500 break-words">{workspace?.name}</p>
  </header>
  <section className="card p-4 sm:p-5 space-y-3" aria-label="Getting started checklist">
   <p role="status" className="font-medium">{complete?"Checklist complete":done.length+" of "+items.length+" steps complete"}</p>
   <progress aria-label="Setup progress" className="w-full" max={items.length} value={done.length}/>
   {complete&&<Link href="/dashboard" className="btn-primary min-h-11">Go to dashboard</Link>}
   <div className="space-y-2" aria-live="polite">
    <h2 className="text-lg font-bold">{title}</h2>
    <p className="text-sm">{detail}</p>
    <div className="flex flex-wrap gap-2">
     {id==="job"&&<Link href="/quotes" className="btn-primary min-h-11">Open quotes</Link>}
     <Link href={path} className={(id==="job"?"btn-secondary":"btn-primary")+" min-h-11 max-w-full whitespace-normal"}>{action}</Link>
     {id==="invoice"&&<Link href="/jobs" className="btn-secondary min-h-11">Review jobs</Link>}
     {done.includes(id)
       ?<button type="button" className="btn-secondary min-h-11" onClick={()=>change(done.filter(x=>x!==id),current)}>Mark incomplete</button>
       :<button type="button" className="btn-secondary min-h-11" onClick={mark}>Mark as done</button>}
    </div>
   </div>
   <p className="text-sm text-slate-500">After each task, return here and mark it as done. Ticking a step only updates this checklist on this device.</p>
   {temporary&&<p role="alert" className="text-sm">This browser could not save checklist progress. Your business records are unaffected.</p>}
   <div className="grid gap-2">
    {items.map(([step,label],i)=><button type="button" key={step} aria-current={i===current?"step":undefined}
     className={"text-left p-3 rounded-lg border flex gap-3 items-center "+(i===current?"border-blue-600 bg-blue-50 dark:bg-slate-800":"border-slate-200 dark:border-slate-700")}
     onClick={()=>change(done,i)}>
     <span className="font-semibold shrink-0">{done.includes(step)?<><span aria-hidden="true">✓</span><span className="sr-only">Completed</span></>:i+1}</span>
     <span>{label}</span>
    </button>)}
   </div>
  </section>
  {!playMode&&<Link href="/demo" className="btn-secondary">Explore fictional sample workspace</Link>}
 </div>
}
export default function Page(){return <AppShell><Tutorial/></AppShell>}
