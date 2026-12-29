"use client";
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {createClient} from "@/lib/supabase/client";
import {labels} from "@/lib/pilot-labels";
import {Stock,Checkout} from "./Stock";
import {People} from "./People";
import {Register,Alerts,Receipt,alerts} from "./Reports";
import {Pick} from "./Controls";
import {rand,time,type Snapshot,type Command,type Result} from "./model";

const tabs=["stock","sell","team","events","results","alerts"];
const words={
 en:["Stock","Sell","Team","Events","Results","Alerts","Refresh","Employee","Job or event","Saved","Clock in","Clock out"],
 af:["Voorraad","Verkoop","Span","Geleenthede","Resultate","Kennisgewings","Herlaai","Werknemer","Werk of geleentheid","Gestoor","Klok in","Klok uit"],
 zu:["Isitoko","Thengisa","Ithimba","Imicimbi","Imiphumela","Izaziso","Vuselela","Isisebenzi","Umsebenzi noma umcimbi","Kulondoloziwe","Ngena emsebenzini","Phuma emsebenzini"]
};
const hex=(buf:ArrayBuffer)=>Array.from(new Uint8Array(buf),v=>v.toString(16).padStart(2,"0")).join("");
const empty={products:[],entries:[],links:[],events:[],employees:[],expenses:0,due:0};
type Props={business?:string;industry?:string;capability?:string};
export default function Desk({business,industry="service",capability}:Props){
 const db=useMemo(()=>createClient(),[]);
 const [data,setData]=useState<Snapshot|null>(null),[event,setEvent]=useState(""),[emp,setEmp]=useState("");
 const [lang,language]=useState<keyof typeof words>("en"),[tab,go]=useState("stock");
 const [busy,setBusy]=useState(false),[message,say]=useState(""),[error,fail]=useState("");
 const [url,share]=useState(""),[pending,queue]=useState<Command|null>(null),[done,finish]=useState(false);
 const [receipt,setReceipt]=useState(""),[reload,key]=useState(0);
 const completed=useRef(false),lock=useRef(false),cache=useRef<Snapshot|null>(null),top=useRef<HTMLDivElement>(null);
 const keyName=business?"fh-pilot-draft:"+business:"";
 const t=words[lang];
 const load=useCallback(async()=>{
  const past=cache.current?.entries||[];
  const {data:r,error:e}=await db.rpc("pilot_desk",{p:{kind:"read",business,after:past[0]?.seq||0},capability:capability||null});
  if(e||!r?.role)throw Error(e?.code==="P0001"?e.message:"Could not refresh. Check your connection and retry.");
  const next:Snapshot={...empty,...r,entries:[...(r.entries||[]),...past]};
  cache.current=next;setData(next);
 },[business,db,capability]);
 function remember(c:Command|null){
  queue(c);if(!keyName)return;
  try{if(c)sessionStorage.setItem(keyName,JSON.stringify(c));else sessionStorage.removeItem(keyName)}catch{}
 }
 useEffect(()=>{
  const q=new URLSearchParams(location.search).get("view");
  if(q&&tabs.includes(q))go(q);
  try{
   const l=localStorage.getItem("fh-desk-language");if(l==="af"||l==="zu")language(l);
   const draft=keyName&&sessionStorage.getItem(keyName);if(draft)queue(JSON.parse(draft));
  }catch{}
  void refresh();
  function online(){if(!completed.current&&!lock.current)void refresh()}
  window.addEventListener("online",online);return()=>window.removeEventListener("online",online);
 },[load,keyName]);
 useEffect(()=>{
   if(!data||done)return;
   const remaining=Date.parse(data.expires)-Date.now();
   const id=setTimeout(()=>{cache.current=null;setData(null);fail("This access period has ended.")},Math.max(0,remaining));
   return()=>clearTimeout(id)
 },[data,done]);
 async function refresh(){
   if(lock.current)return;
   lock.current=true;setBusy(true);fail("");
   try{await load()}catch(e){fail(e instanceof Error?e.message:"Unavailable. Retry shortly.")}finally{setBusy(false);lock.current=false}
 }
 async function send(action:Command,retry=false){
  if(lock.current||!data||pending&&!retry)return false;
  lock.current=true;setBusy(true);fail("");say("");setReceipt("");
  let command:Command=retry?action:{...action,id:crypto.randomUUID(),business};
  const isLink=["staff","invite"].includes(command.kind);
  let link="";
  try{
   if(isLink&&!retry){
    const token=hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
    command.hash=hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token)));
    link=location.origin+"/pilot-pass#"+token;
   }
   if(!isLink&&business)remember(command);
   if(!navigator.onLine)throw Error();
   const {data:result,error:problem}=await db.rpc("pilot_desk",{p:command,capability:capability||null});
   if(problem){
    if(problem.code&&problem.code!=="PGRST000"&&problem.code!=="PGRST001"&&problem.code!=="PGRST002"){
     remember(null);
     fail(problem.code==="P0001"?problem.message:"Could not save. Check the details and refresh.");
     return false;
    }
    throw Error();
   }
   if(!result)throw Error();
   remember(null);
   if(isLink)share(link);
   const r=result as Result;
   say(t[9]+(command.kind==="sale"?" · "+rand(r.total):command.kind==="cashup"?" · Cash difference "+rand(r.difference):command.kind==="admit"?" · "+r.guest:""));
   if(command.kind==="sale"&&business)setReceipt(String(command.id));
   if(data.role==="contractor"){completed.current=true;finish(true);return true}
   if(retry)key(v=>v+1);
   try{await load()}catch{fail("Saved. Refresh to see the latest balances.")}
   return true;
  }catch{
   if(!isLink)remember(command);
   fail(isLink?"Link unconfirmed. Refresh and revoke any unused link before retrying.":"Save unconfirmed. Keep this tab open and retry the same record when connected.");
   return false;
  }finally{lock.current=false;setBusy(false);top.current?.scrollIntoView({block:"start"})}
 }
 const owner=data?.role==="owner";
 const available=owner?tabs:data?.role==="cashier"?["stock","sell"]:["stock"];
 const current=available.includes(tab)?tab:"stock";
 const sale=data?.entries.find(e=>e.id===receipt);
 const props=data?{data,send,industry,event,emp}:null;
 const alertCount=data&&owner?alerts(data).messages.length:0;
 return <div className="space-y-4 text-sm break-words" style={{overflowWrap:"anywhere",scrollMarginTop:"5rem"}} ref={top}>
 {error&&<div role="alert" className="card p-3 border-amber-400">{error} <button className="underline" disabled={busy} onClick={refresh}>{t[6]}</button></div>}
 {message&&<div role="status" className="card p-3 border-emerald-400"><strong>{message}</strong>{sale&&<Receipt row={sale}/>}</div>}
 {pending&&!busy&&<div className="card p-4 space-y-2"><strong>Unconfirmed · {pending.kind}</strong>
 <p>Check the audit trail before discarding. A retry uses the original reference and rejects changed stock.</p>
 <button className="btn-primary" onClick={()=>send(pending,true)}>Retry sync</button>{" "}
 <button className="btn-secondary" onClick={()=>{if(confirm("Remove this local draft only? A saved transaction will remain in the register.")){remember(null);fail("")}}}>Discard draft</button></div>}
 {url&&<section className="card p-4 space-y-2"><strong>Private beta link</strong><p>Anyone holding this link can act in the assigned role. Share privately with a consenting tester only. The link is shown once.</p>
 <input className="input" aria-label="Private link" readOnly value={url} onFocus={e=>e.target.select()}/>
 <button className="btn-primary" onClick={async()=>{try{await navigator.clipboard.writeText(url);say("Link copied")}catch{fail("Select and copy the link above.")}}}>Copy link</button>{" "}
 <button className="btn-secondary" onClick={()=>share("")}>Hide link</button></section>}
 {!data&&!error&&<p role="status">Loading…</p>}
 {data&&props&&!done&&<fieldset disabled={busy||!!pending} className="min-w-0 space-y-4" key={reload}>
 {data.role==="contractor"?<section className="card p-5 space-y-4">
 <h2 className="text-xl font-bold">{data.title}</h2><p>{data.date} {data.time} SAST</p>
 <p className="whitespace-pre-wrap">{data.terms}</p><p>Fee · {rand(data.fee)}</p><p>Respond by {time(data.expires)} SAST. This is a fictional beta booking.</p>
 <button className="btn-primary" onClick={()=>send({kind:"accept"})}>Accept terms</button>{" "}
 <button className="btn-secondary" onClick={()=>send({kind:"decline"})}>Decline</button>
 </section>:<>
 <div className="flex gap-2 flex-wrap items-center justify-between"><h2 className="text-lg font-bold">{owner?labels(industry).stock:data.staff}</h2>
 <div className="flex flex-wrap items-center gap-3"><select className="input" style={{width:"auto"}} aria-label="Navigation language" value={lang} onChange={e=>{language(e.target.value as keyof typeof words);try{localStorage.setItem("fh-desk-language",e.target.value)}catch{}}}><option value="en">English</option><option value="af">Afrikaans</option><option value="zu">isiZulu</option></select>
 <button className="underline whitespace-nowrap" onClick={refresh}>{t[6]}</button></div></div>
 <nav className="grid grid-cols-3 md:flex gap-2 flex-wrap" aria-label="Register">{available.map(v=><button key={v} aria-pressed={v===current} className={v===current?"btn-primary":"btn-secondary"} style={{whiteSpace:"normal",minWidth:0,paddingInline:10}} onClick={()=>{go(v);say("");fail("");setReceipt("");share("")}}>{t[tabs.indexOf(v)]}{v==="alerts"&&alertCount>0?" ("+alertCount+")":""}</button>)}</nav>
 {owner&&current!=="alerts"&&<div className="grid sm:grid-cols-2 gap-3">
 {["sell","team","stock"].includes(current)&&<Pick label={t[7]} empty="Select employee" choices={data.employees} value={emp} change={setEmp}/>}
 <Pick label={t[8]} empty="Select booking" choices={data.events} value={event} change={setEvent}/>
 </div>}
 {!owner&&<div className="flex flex-wrap gap-2"><button className="btn-secondary" onClick={()=>send({kind:"clockIn"})}>{t[10]}</button><button className="btn-secondary" onClick={()=>send({kind:"clockOut"})}>{t[11]}</button></div>}
 {current==="stock"&&<Stock {...props}/>}
 {current==="sell"&&<Checkout {...props}/>}
 {(current==="team"||current==="events")&&<People {...props} key={current+event+emp} mode={current}/>}
 {current==="results"&&<Register {...props}/>}
 {current==="alerts"&&<Alerts {...props}/>}
 </>}
 </fieldset>}
 {done&&<p>Response recorded. You can close this page.</p>}
 </div>
}
