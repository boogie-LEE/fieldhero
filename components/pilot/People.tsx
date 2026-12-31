"use client";
import {useCopy} from "./Language";
import {useState} from "react";
import {cents,rand,formValues,time,title,sum,totals,type DeskProps,type Entry} from "./model";
import {Field,Amount,Panel,ReadCode} from "./Controls";
import {shiftPreview} from "@/lib/pack-stock";
const grid="grid gap-3 sm:grid-cols-2 items-end";
function QR({code}:{code:string}){
 const tr=useCopy();
 const [image,setImage]=useState("");
 return image?<div><img src={image} alt="Admission QR" width="180" height="180"/><code className="text-xs break-all">{code}</code></div>
 :<button className="btn-secondary" onClick={async()=>setImage(await (await import("qrcode")).toDataURL(code,{width:360,margin:4}))}>{tr("Show QR ticket")}</button>;
}
export function People({data,event,emp,send,mode}:{mode:"team"|"events"}&DeskProps){
 const tr=useCopy();
 const team=mode==="team",[code,setCode]=useState(""),[type,setType]=useState("ticket"),[shiftStart,setShiftStart]=useState(""),[shiftEnd,setShiftEnd]=useState("");
 const shift=shiftPreview(shiftStart,shiftEnd,emp,data.entries,data.employees.find(e=>e.id===emp)?.rate);
 const attendance=data.entries.find(e=>e.emp===emp&&["clockIn","clockOut"].includes(e.kind));
 const rows=data.entries.filter(e=>team?(!emp||e.emp===emp):e.event===event);
 const tickets=rows.filter(e=>e.kind==="ticket"),admitted=new Set(rows.filter(e=>e.kind==="admit").map(e=>e.request.code));
 const budget=rows.find(e=>e.kind==="budget")?.request.amount||0;
 const summary=totals(rows);
 const review=rows.filter(e=>["withdraw","clockOut","count"].includes(e.kind)&&!data.entries.some(a=>a.kind==="approve"&&a.request.ref===e.id));
 function link(e:Entry){
   const pass=data.links.find(t=>t.id===e.id);if(!pass)return null;
   const open=pass.state==="open"&&Date.parse(pass.expires)>Date.now();
   const paid=sum(rows.filter(t=>t.kind==="deposit"&&t.request.ref===e.id),t=>t.result.paid);
   return <div key={e.id} className="space-y-2 border-t pt-3">
    <p><strong>{team?e.staff:e.request.name}</strong> · {tr(pass.scope)} · {open?"expires "+time(pass.expires):pass.state==="open"?tr("expired"):tr(pass.state)}</p>
    {!team&&<p>{e.request.terms} {tr("· Fee")} {rand(e.request.fee)} {tr("· Paid")} {rand(paid)}</p>}
    {open&&<button className="btn-secondary" onClick={()=>send({kind:"revoke",ref:e.id})}>{tr("Revoke link")}</button>}
    {!team&&pass.state==="accept"&&paid<e.request.fee&&<form className={grid} onSubmit={async ev=>{
     ev.preventDefault();const f=ev.currentTarget;
     if(await send({kind:"deposit",event,ref:e.id,amount:cents(formValues(f).amount)}))f.reset();
    }}><Amount label={tr("Deposit or instalment")} name="amount" required/><button className="btn-secondary">{tr("Record payment")}</button></form>}
   </div>
 }
 if(team)return <>
 <section className="card p-4 space-y-3">
 <h3 className="font-semibold">{tr("Attendance & staff access")}</h3>
 {!emp?<p>{tr("Choose an employee above or")} <a href="/employees" className="underline">{tr("add one")}</a>.</p>:<>
 <div className="flex flex-wrap gap-2"><button className="btn-primary" disabled={attendance?.kind==="clockIn"} onClick={()=>send({kind:"clockIn",emp,event})}>{tr("Clock in")}</button>
 <button className="btn-secondary" disabled={attendance?.kind!=="clockIn"} onClick={()=>send({kind:"clockOut",emp,event})}>{tr("Clock out")}</button></div><p role="status" className="text-sm">{attendance?.kind==="clockIn"?tr("Clocked in since")+" "+time(attendance.happened):tr("Not clocked in")}</p>
 <p>{tr("Issue a 12-hour link for this employee. Both roles can clock in and log stock use. Cashiers can also record sales. Only managers can discount, refund or approve.")}</p>
 <div className="flex flex-wrap gap-2">{["stock","cashier"].map(scope=><button key={scope} className="btn-secondary" onClick={()=>send({kind:"staff",scope,emp,event})}>{tr("Create")} {tr(scope)} {tr("link")}</button>)}</div>
 </>}
 {rows.filter(e=>e.kind==="staff").map(link)}
 </section>
 {emp&&<Panel name={tr("Schedule a shift")} open>
 <form className={grid} onSubmit={async e=>{
  e.preventDefault();const form=e.currentTarget,f=formValues(form);
  if(!shift.ok)return;
  if(await send({kind:"shift",emp,event,start:shiftStart+":00+02:00",end:shiftEnd+":00+02:00",commission:cents(f.commission)})){form.reset();setShiftStart("");setShiftEnd("")}
 }}>
 <Field label={tr("Start (SAST)")} name="start" type="datetime-local" value={shiftStart} onChange={e=>setShiftStart(e.target.value)} required/>
 <Field label={tr("End (SAST)")} name="end" type="datetime-local" value={shiftEnd} onChange={e=>setShiftEnd(e.target.value)} required/>
 <Field label={tr("Commission on net shift sales (%)")} name="commission" type="number" min="0" max="100" step=".01" defaultValue="0"/>
 {shiftStart&&shiftEnd&&<p role="status" className="sm:col-span-2 text-sm">{shift.ok?tr("Planned duration")+": "+Math.floor(shift.minutes/60)+"h "+shift.minutes%60+"m"+(shift.wage===null?"":" · "+tr("Estimated base wage")+": "+rand(shift.wage)):tr(shift.message)}</p>}
 <button className="btn-primary" disabled={!shift.ok}>{tr("Schedule shift")}</button></form>
 <p className="text-xs">{tr("Wages use the employee’s hourly rate. Commission uses sales less tax and refunds during a clocked shift that starts in the scheduled window. Review late refunds separately.")}</p>
 </Panel>}
 <Panel name={tr("Awaiting review · ")+review.length} open={review.length>0}>{review.map(e=><div key={e.id} className="space-y-2">
 <p>{e.staff} · {tr(title(e.kind))} · {time(e.happened)} · {e.request.note}</p>
 {e.kind==="clockOut"?<p>{e.result.minutes} {tr("min · Wage")} {rand(e.result.wages)} {tr("· Commission")} {rand(e.result.commission)}</p>:<p>{e.result.lines?.map(l=>l.label+" × "+l.units)} · {rand(e.result.cost)}</p>}
 <button className="btn-secondary" onClick={()=>send({kind:"approve",ref:e.id,emp:e.emp,event:e.event})}>{tr("Approve record")}</button>
 </div>)}</Panel>
 <Panel name={tr("Shift history")} open>{rows.filter(e=>["shift","clockIn","clockOut"].includes(e.kind)).map(e=><p key={e.id}>{e.staff} · {tr(title(e.kind))} · {e.kind==="shift"?time(e.request.start)+" – "+time(e.request.end)+tr(" · Estimated ")+rand(e.result.estimate):time(e.happened)}</p>)}</Panel>
 </>;
 if(!event)return <div className="card p-4">{tr("Choose a booking above or")} <a href="/jobs?new=1" className="underline">{tr("create a job or event")}</a> {tr("to manage contractors, budgets and guests.")}</div>;
 return <>
 <Panel name={tr("Budget & event results")} open>
 <p>{tr("Budget")} {rand(budget)} {tr("· Committed costs")} {rand(summary.fees+summary.expenses+summary.cogs+summary.used+summary.wages)} {tr("· Result")} {rand(summary.profit)}</p>
 <p className="text-xs">{tr("Includes linked sales, tickets and accepted contractor fees. Deposits reduce the balance owed.")}</p>
 <form className={grid} onSubmit={async e=>{e.preventDefault();const f=e.currentTarget;if(await send({kind:"budget",event,amount:cents(formValues(f).amount)}))f.reset()}}>
 <Amount label={tr("Event budget")} name="amount" required/><button className="btn-secondary">{tr("Set budget")}</button></form>
 </Panel>
 <Panel name={tr("Hire a contractor")} open>
 <form className={grid} onSubmit={async e=>{e.preventDefault();const form=e.currentTarget,f=formValues(form);
 if(await send({kind:"invite",event,name:f.name,terms:f.terms,fee:cents(f.fee)}))form.reset()}}>
 <Field label={tr("Contractor or stage name")} name="name" required/><Amount name="fee" label={tr("Agreed fee")} required/>
 <label className="sm:col-span-2"><span className="label">{tr("Scope, times & terms visible to the contractor")}</span><textarea className="input" name="terms" maxLength={1200} rows={3} required/></label>
 <p>{tr("Use fictional details. A single-use link lasts up to 72 hours.")}</p><button className="btn-primary">{tr("Create hiring link")}</button>
 </form>
 {rows.filter(e=>e.kind==="invite").map(link)}
 </Panel>
 <Panel name={tr("Guest list · ")+admitted.size+" / "+tickets.length+" admitted"} open>
 <form className={grid} onSubmit={async e=>{e.preventDefault();const form=e.currentTarget,f=formValues(form);
 if(await send({kind:"ticket",event,name:f.name,type,amount:type==="ticket"?cents(f.amount):0}))form.reset()}}>
 <Field label={tr("Guest or reservation name")} name="name" required maxLength={80}/>
 <label><span className="label">{tr("Entry type")}</span><select className="input" value={type} onChange={e=>setType(e.target.value)}><option value="ticket">{tr("Paid ticket")}</option><option value="guest">{tr("Guest")}</option><option value="reservation">{tr("Reservation")}</option></select></label>
 {type==="ticket"&&<Amount name="amount" label={tr("Ticket received")} required/>}
 <button className="btn-primary">{tr("Add to list")}</button>
 </form>
 <form className="flex flex-wrap items-end gap-2" onSubmit={async e=>{e.preventDefault();if(await send({kind:"admit",event,code:code.trim()}))setCode("")}}>
 <Field name="admission" label={tr("Ticket code")} value={code} onChange={e=>setCode(e.target.value)} required/><ReadCode onRead={setCode}/><button className="btn-secondary">{tr("Check in")}</button></form>
 {tickets.map(e=><div key={e.id} className="border-t pt-2"><p>{e.request.name} · {tr(e.request.type)} · {rand(e.result.total)}</p>
 {admitted.has(e.result.code)?tr("Admitted"):<QR code={e.result.code}/>}</div>)}
 </Panel></>
}
