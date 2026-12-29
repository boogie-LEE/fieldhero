"use client";
import {useCopy} from "./Language";
import {useState} from "react";
import {Amount,Field,Panel} from "./Controls";
import {rand,time,qty,sum,title,exportRegister,totals,formValues,cents,type DeskProps,type Snapshot,type Entry} from "./model";
export function Receipt({row}:{row:Entry}){
 const tr=useCopy();
 const r=row.result;
 const receipt=[tr("FieldHero · Beta receipt"),row.id,time(row.happened)+" SAST",row.staff||tr("Owner"),...(r.lines||[]).map(l=>l.label+" · "+l.packs+tr(" packs + ")+l.singles+tr(" units · ")+rand(l.gross)),
 tr("Discount ")+rand(r.discount),tr("Total ")+rand(r.total),tr("Included tax ")+rand(r.tax),tr("Cash ")+rand(r.cash)+tr(" · Card ")+rand(r.card)+" · EFT "+rand(r.eft),tr("Simulation only")].join("\n");
 return <div className="space-y-2"><pre className="text-xs font-sans whitespace-pre-wrap break-words">{receipt}</pre>
 <a className="btn-secondary" href={"data:text/plain;charset=utf-8,"+encodeURIComponent(receipt)} download={"Receipt-"+row.id.slice(0,8)+".txt"}>{tr("Save receipt")}</a></div>;
}
export function Register({data,send,event}:DeskProps){
 const tr=useCopy();
 const rows=data.entries,report=totals(rows,data.expenses),gross=report.net-report.cogs;
 const [limit,show]=useState(30);
 const measures:[string,number][]=[[tr("Net sales"),report.net],[tr("Tax included"),report.tax],[tr("Cost of goods sold"),report.cogs],[tr("Gross profit"),gross],
 [tr("Ticket receipts"),report.tickets],[tr("Stock usage & losses"),report.used],[tr("Operating expenses"),report.expenses],[tr("Approved pay"),report.wages],
 [tr("Contract fees"),report.fees],[tr("Estimated result"),report.profit],[tr("Stock on hand"),sum(data.products,i=>i.value)]];
 const byProduct=new Map<string,{sales:number;cost:number}>();
 for(const row of rows){
  if(!["sale","refund"].includes(row.kind))continue;
  const lines=row.result.lines||[],price=sum(lines,l=>l.gross);let running=0,prior=0;
  for(const l of lines){
   const p=byProduct.get(l.item)||{sales:0,cost:0};running+=l.gross;
   const allocated=price?Math.sign(price)*Math.round(Math.abs((row.result.total-row.result.tax)*running/price)):0;
   p.sales+=allocated-prior;prior=allocated;p.cost-=l.valueChange;byProduct.set(l.item,p);
  }
 }
 return <>
 <div className="card p-4 space-y-3">
 <div className="flex flex-wrap gap-2 items-center justify-between"><h3 className="font-semibold">{tr("Register · all branches")}</h3><button className="btn-secondary" onClick={()=>exportRegister(rows)}>{tr("Accountant CSV")}</button></div>
 <p>{tr("All pilot dates ·")} {report.net>0?(100*gross/report.net).toFixed(1)+"% gross margin":tr("No net sales")}</p>
 <div className="grid grid-cols-2 md:grid-cols-3 gap-3">{measures.map(([l,n])=><div key={l}><p className="text-xs text-slate-500">{tr(l)}</p><strong className="text-base">{rand(n)}</strong></div>)}</div>
 <p>{tr("Cash")} {rand(report.cash)} {tr("· Card")} {rand(report.card)} · EFT {rand(report.eft)}</p>
 <p className="text-xs">{tr("Register sales use tax-inclusive prices at the workspace rate. Ticket receipts are shown separately. Purchases become stock, then cost of sales or usage as units leave. Includes existing operating expenses. Invoice revenue stays in")} <a className="underline" href="/reports">{tr("Financial reports")}</a>{tr(". Record each cost once. This is a beta estimate.")}</p>
 </div>
 <Panel name={tr("Gross profit by product")} open>{data.products.map(i=>{const p=byProduct.get(i.id);return p&&<div key={i.id}><strong>{i.label} · {i.branch}</strong><p>{tr("Net")} {rand(p.sales)} {tr("· Cost")} {rand(p.cost)} {tr("· Gross")} {rand(p.sales-p.cost)}</p></div>})}</Panel>
 <Panel name={tr("Log an operating expense")}><form className="grid sm:grid-cols-3 gap-3 items-end" onSubmit={async e=>{e.preventDefault();const form=e.currentTarget,f=formValues(form);
 if(await send({kind:"expense",amount:cents(f.amount),event,note:f.note}))form.reset()}}>
 <Field label={tr("Description")} name="note" required/><Amount name="amount" label={tr("Expense")} required/><button className="btn-primary">{tr("Save expense")}</button></form></Panel>
 <h3 className="font-semibold">{tr("Audit trail ·")} {rows.length}</h3>
 {rows.slice(0,limit).map(e=><details className="card p-3" key={e.id}>
 <summary className="cursor-pointer">{time(e.happened)} · {tr(title(e.kind))} · {e.staff||e.title||e.request.label||e.request.note||""} {["sale","refund","ticket"].includes(e.kind)&&rand(e.result.total)}</summary>
 <div className="mt-3 space-y-2">
 <p className="text-xs">#{e.seq} {tr("· Actor")} {e.actor} · {e.title} {e.request.note}</p>
 {e.kind==="cashup"&&<p>{tr("Expected")} {rand(e.result.expected)} {tr("· Difference")} {rand(e.result.difference)}</p>}
 {["sale","refund"].includes(e.kind)?<Receipt row={e}/>:e.result.lines?.map(l=><p key={l.item}>{l.label} · {l.units} {tr("units ·")} {rand(l.valueChange)} {tr("· Balance")} {l.balance}</p>)}
 {e.request.amount!=null&&<p>{rand(e.request.amount)}</p>}
 {e.kind==="sale"&&(rows.some(r=>r.kind==="refund"&&r.request.ref===e.id)?<strong>{tr("Refunded")}</strong>:<form className="flex flex-wrap gap-2 items-end" onSubmit={async ev=>{ev.preventDefault();const f=ev.currentTarget;if(confirm(tr("Return this full sale to stock and reverse the payments?")))await send({kind:"refund",ref:e.id,note:formValues(f).note})}}>
 <Field label={tr("Return reason")} name="note" required/><button className="btn-secondary">{tr("Refund full sale")}</button></form>)}
 </div></details>)}
 {limit<rows.length&&<button className="btn-secondary" onClick={()=>show(limit+30)}>{tr("Show more")}</button>}
 </>
}
export function alerts(data:Snapshot,tr:(v:string)=>string){
 const rows=data.entries,settings=rows.find(e=>e.kind==="settings")?.request||{days:3,drop:25,due:0,variance:0};
 const messages:string[]=[],today=Date.now()+7200000,iso=(n:number)=>new Date(today+n*86400000).toISOString().slice(0,10);
 for(const i of data.products){
  if(qty(i)<=i.meta.low)messages.push(i.label+" · "+i.branch+tr(" · Reorder at ")+i.meta.low+tr(", now ")+qty(i));
  if(i.meta.expiry&&qty(i)&&i.meta.expiry<=iso(settings.days))messages.push(i.label+tr(" · Expiry ")+i.meta.expiry);
 }
 for(const j of data.events)if(j.date&&j.date>=iso(0)&&j.date<=iso(settings.days))messages.push(j.name+" · "+j.date);
 if(data.due>settings.due)messages.push(tr("Outstanding invoices · ")+rand(data.due));
 const cash=rows.find(e=>e.kind==="cashup");if(cash&&Math.abs(cash.result.difference)>settings.variance)messages.push(tr("Last cash difference · ")+rand(cash.result.difference));
 const approved=new Set(rows.filter(e=>e.kind==="approve").map(e=>e.request.ref));
 for(const e of rows)if(e.kind==="count"&&!approved.has(e.id)&&e.result.lines?.[0]?.units)messages.push(tr("Review count · ")+e.result.lines[0].label+" · "+e.result.lines[0].units+tr(" units"));
 const sales=(day:string)=>sum(rows.filter(e=>["sale","refund"].includes(e.kind)&&new Date(Date.parse(e.happened)+7200000).toISOString().startsWith(day)),e=>e.result.total);
 const prior=sales(iso(-2)),last=sales(iso(-1));
 if(prior>0&&last<=prior*(1-settings.drop/100))messages.push(tr("Sales fell ")+Math.round(100*(prior-last)/prior)+"% yesterday");
 return {messages,settings};
}
export function Alerts({data,send}:DeskProps){
 const tr=useCopy();
 const {messages,settings}=alerts(data,tr);
 return <>
 <section className="card p-4 space-y-3"><h3 className="font-semibold">{tr("Alerts ·")} {messages.length}</h3>{messages.length?messages.map((s,i)=><p key={i} className="border-l-2 border-amber-500 pl-3">{s}</p>):<p>{tr("Nothing needs attention.")}</p>}</section>
 <Panel name={tr("Alert settings")} open><form className="grid gap-3 sm:grid-cols-2 items-end" onSubmit={e=>{e.preventDefault();const f=formValues(e.currentTarget);void send({kind:"settings",days:+f.days,drop:+f.drop,due:cents(f.due),variance:cents(f.variance)})}}>
 <Field label={tr("Event and expiry notice (days)")} name="days" type="number" min={0} max={30} defaultValue={settings.days} required/>
 <Field label={tr("Daily sales drop (%)")} name="drop" type="number" min={1} max={100} defaultValue={settings.drop} required/>
 <Amount label={tr("Outstanding invoices above")} name="due" initial={String(settings.due/100)}/>
 <Amount label={tr("Cash difference above")} name="variance" initial={String(settings.variance/100)}/>
 <button className="btn-primary">{tr("Save thresholds")}</button></form></Panel>
 </>
}
