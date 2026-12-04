"use client";
import {useEffect,useState} from "react";
import AppShell from "@/components/AppShell";
import {useWorkspace} from "@/lib/use-workspace";
import {money} from "@/lib/utils";
const colors=["#2563eb","#0ea5e9","#14b8a6","#8b5cf6","#f59e0b","#64748b"];
type Point={label:string;value:number};
function Graph({points,mode}:{points:Point[];mode:string}){
 const max=Math.max(1,...points.map(p=>p.value)),total=points.reduce((s,p)=>s+p.value,0);
 const pos=points.map((p,i)=>({x:30+(i+.5)*540/points.length,y:225-190*p.value/max}));
 let angle=-Math.PI/2;
 return <div className="space-y-4">{!total?<p className="text-sm text-slate-500 py-10 text-center">No activity in this period.</p>:mode==="pie"?<svg viewBox="0 0 300 240" className="max-h-72 w-full" role="img" aria-label="Monthly share of selected activity">{points.map((p,i)=>{if(!p.value)return null;const start=angle;angle+=p.value/total*2*Math.PI;const end=angle;if(p.value===total)return <circle key={i} cx="150" cy="120" r="96" fill={colors[i%6]}/>;return <path key={i} fill={colors[i%6]} d={`M150 120 L${150+96*Math.cos(start)} ${120+96*Math.sin(start)} A96 96 0 ${end-start>Math.PI?1:0} 1 ${150+96*Math.cos(end)} ${120+96*Math.sin(end)} Z`}/>})}</svg>:<svg viewBox="0 0 600 260" className="w-full" role="img" aria-label={mode+" chart"}>{[35,82.5,130,177.5,225].map(y=><line key={y} x1="30" x2="570" y1={y} y2={y} stroke="#94a3b8" opacity=".25"/>)}{mode==="line"?<><polyline fill="none" stroke="#2563eb" strokeWidth="4" strokeLinejoin="round" points={pos.map(p=>p.x+","+p.y).join(" ")}/>{pos.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r="5" fill="#2563eb"/>)}</>:pos.map((p,i)=><rect key={i} x={p.x-22} y={p.y} width="44" height={225-p.y} rx="5" fill={colors[i%6]}/>)}{points.map((p,i)=><text key={i} x={pos[i].x} y="249" textAnchor="middle" fontSize="15" fill="currentColor">{p.label}</text>)}</svg>}</div>
}
function Analytics(){
 const {db,workspace,error,manage}=useWorkspace();const [mode,setMode]=useState("line"),[metric,setMetric]=useState("invoices"),[data,setData]=useState<Record<string,Point[]>>({}),[issue,setIssue]=useState(""),[loading,setLoading]=useState(true);
 useEffect(()=>{if(!workspace||!manage)return;let active=true;(async()=>{
 const now=new Date(),months=Array.from({length:6},(_,i)=>new Date(now.getFullYear(),now.getMonth()-5+i,1));const start=months[0].toISOString();
 const results=await Promise.all([db.from("invoices").select("created_at,total,amount_paid").eq("business_id",workspace.id).gte("created_at",start).limit(1000),db.from("jobs").select("created_at").eq("business_id",workspace.id).gte("created_at",start).limit(1000),db.from("customers").select("created_at").eq("business_id",workspace.id).gte("created_at",start).limit(1000),db.from("expenses").select("incurred_on,amount").eq("business_id",workspace.id).gte("incurred_on",months[0].getFullYear()+"-"+String(months[0].getMonth()+1).padStart(2,"0")+"-01").limit(1000)]);
 if(!active)return;
 const [invoices,jobs,customers,expenses]=results;
 const points=(rows:any[],date:string,value:(r:any)=>number)=>months.map(m=>({label:m.toLocaleDateString("en",{month:"short"}),value:rows.filter(r=>{const d=new Date(r[date]);return d.getFullYear()===m.getFullYear()&&d.getMonth()===m.getMonth()}).reduce((s,r)=>s+Math.max(0,value(r)),0)}));
 if(invoices.error||jobs.error||customers.error)throw Error("Business analytics could not load.");
 setData({invoices:points(invoices.data||[],"created_at",r=>Number(r.total)),paid:points(invoices.data||[],"created_at",r=>Number(r.amount_paid)),jobs:points(jobs.data||[],"created_at",()=>1),customers:points(customers.data||[],"created_at",()=>1),...(expenses.error?{}:{expenses:points(expenses.data||[],"incurred_on",r=>Number(r.amount))})});
 setIssue(expenses.error?"Expenses unavailable until financial migration is installed.":results.some(r=>(r.data||[]).length>=1000)?"Results may be incomplete: limited to 1,000 records per category.":"");
 })().catch(e=>{if(active)setIssue(e.message)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[db,workspace,manage]);
 if(error)return <p role="alert">{error}</p>;if(!workspace)return <p>Loading workspace...</p>;if(!manage)return <p>Management access required.</p>;
 const points=data[metric]||[],currency=["invoices","paid","expenses"].includes(metric),fmt=(v:number)=>currency?money(v,workspace.currency):String(v);
 return <div className="space-y-5"><h1 className="text-2xl font-bold">Business analytics</h1><p className="text-sm text-slate-500">Six-month activity by creation date. Paid amounts are attributed to invoice creation month, not receipt month.</p>{issue&&<p role="alert" className="card p-4">{issue}</p>}<section className="card p-5 space-y-4"><label className="label">Metric<select className="input mt-2" value={metric} onChange={e=>setMetric(e.target.value)}><option value="invoices">Invoiced revenue</option><option value="paid">Paid on invoices</option><option value="expenses" disabled={!data.expenses}>Expenses</option><option value="jobs">Jobs created</option><option value="customers">New customers</option></select></label><div className="grid grid-cols-3 gap-3">{["line","bar","pie"].map(x=><button key={x} aria-pressed={mode===x} onClick={()=>setMode(x)} className={mode===x?"btn-primary capitalize":"btn-secondary capitalize"}>{x}</button>)}</div><p className="text-2xl font-bold">{loading?"Loading...":points.length?fmt(points.reduce((s,p)=>s+p.value,0)):"Unavailable"}</p>{points.length>0&&<Graph points={points} mode={mode}/>}<div className="grid grid-cols-2 sm:grid-cols-3 gap-3">{points.map((p,i)=><div key={i} className="rounded-lg bg-slate-50 p-3"><p className="text-xs flex gap-2 items-center"><span style={{background:colors[i%6]}} className="w-3 h-3 rounded-full"/>{p.label}</p><strong className="break-words">{fmt(p.value)}</strong></div>)}</div></section></div>
}
export default function Page(){return <AppShell><Analytics/></AppShell>}
