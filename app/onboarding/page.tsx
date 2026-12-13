"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import {useWorkspace} from "@/lib/use-workspace";
import {playMode} from "@/lib/play-mode";
const managerSteps=[["business","Set your business details","Add contact information, logo, currency and your own tax settings.","/settings"],["customer","Add your first customer","Use fictional records during testing, or contact details you are authorised to process.","/customers"],["quote","Prepare a quotation","Review line items and amounts before sharing.","/quotes"],["job","Create and schedule a job","Add a customer first, then choose dates and assign work after checking availability.","/jobs?new=1"],["invoice","Review your invoice","Complete and approve the job, then review the draft invoice before issuing it.","/invoices"],["team","Invite your team (optional)","Create employee profiles and send only authorised invitations.","/employees"],["security","Protect your account","Review recovery and passkeys.","/security"]];
const staffSteps=[["jobs","Review assigned jobs","Open the jobs assigned to you.","/jobs"],["announcements","Read company announcements","Check your company's updates.","/announcements"],["security","Protect your account","Review your security and recovery options.","/security"]];
function Tutorial(){
 const {workspace,manage,error}=useWorkspace();
 const items=manage?managerSteps:staffSteps;
 const key=workspace?"fh-onboarding-v2-"+workspace.userId+"-"+workspace.id+"-"+(manage?"manager":"staff"):"";
 const [state,setState]=useState<{key:string;done:string[];current:number}>({key:"",done:[],current:0});
 useEffect(()=>{if(!key)return;let done:string[]=[];try{const raw=JSON.parse(localStorage.getItem(key)||"[]");if(Array.isArray(raw))done=Array.from(new Set(raw.filter(x=>typeof x==="string"&&items.some(i=>i[0]===x))))}catch{}const next=items.findIndex(i=>!done.includes(i[0]));setState({key,done,current:next<0?0:next})},[key,items]);
 const ready=!!key&&state.key===key;
 const done=ready?state.done:[],current=ready?state.current:0;
 const complete=done.length===items.length;
 function change(next:string[],index:number){if(!ready)return;setState({key,done:next,current:index});try{localStorage.setItem(key,JSON.stringify(next))}catch{}}
 function mark(){const next=Array.from(new Set([...done,items[current][0]]));const target=items.findIndex((x,i)=>i>current&&!next.includes(x[0]));const remaining=items.findIndex(x=>!next.includes(x[0]));change(next,target>=0?target:remaining>=0?remaining:current)}
 if(!ready)return <p role="status" className="card p-5">{error||"Loading your workspace setup…"}</p>;
 return <div className="space-y-4 max-w-3xl"><header><h1 className="text-2xl font-bold">Get started with FieldHero</h1><p className="text-sm text-slate-500">Your next steps for {workspace?.name}</p></header>
 <section className="card p-4 sm:p-5 space-y-4"><p role="status" className="font-medium">{complete?"You're ready to explore your workspace.":done.length+" of "+items.length+" steps complete"}</p><progress aria-label="Setup progress" className="w-full" max={items.length} value={done.length}/>
 <div className="grid gap-2">{items.map((x,i)=><button key={x[0]} aria-current={i===current?"step":undefined} className={"text-left p-3 rounded-lg border flex gap-3 items-center "+(i===current?"border-blue-600 bg-blue-50 dark:bg-slate-800":"border-slate-200 dark:border-slate-700")} onClick={()=>change(done,i)}><span className="font-semibold shrink-0">{done.includes(x[0])?"✓":i+1}</span><span>{x[1]}</span></button>)}</div>
 <div className="space-y-2"><h2 className="text-lg font-bold">{items[current][1]}</h2><p className="text-sm">{items[current][2]}</p><div className="flex flex-wrap gap-2"><Link href={items[current][3]} className="btn-primary">Open feature</Link>{!done.includes(items[current][0])?<button className="btn-secondary" onClick={mark}>Mark complete & continue</button>:<button className="btn-secondary" onClick={()=>change(done.filter(x=>x!==items[current][0]),current)}>Mark incomplete</button>}</div></div>
 <p className="text-xs text-slate-500">Progress is self-reported and saved for this account and workspace on this device. It does not verify business or legal setup.</p>{complete&&<Link href="/dashboard" className="btn-primary">Go to dashboard</Link>}</section>
 {!playMode&&<Link href="/demo" className="btn-secondary">Explore fictional sample workspace</Link>}</div>
}
export default function Page(){return <AppShell><Tutorial/></AppShell>}
