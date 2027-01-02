"use client";
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import AppShell from "@/components/AppShell";
import {useWorkspace} from "@/lib/use-workspace";
import {useLeaveSignal} from "@/lib/use-leave-signal";
import {alternativeEnd,approvedAwayCounts,daysBetween,leaveReviewer,monthCells,requestDateIssue,todaySast} from "@/lib/leave-calendar";
type Leave={id:string;employee_id:string;requested_by:string;start_date:string;end_date:string;leave_type:string;note:string;status:string;review_note:string|null;original_start_date?:string|null;original_end_date?:string|null};
type Employee={id:string;name:string;auth_user_id:string|null};
function LeaveBoard(){
 const {db,workspace,manage,error}=useWorkspace(),[items,setItems]=useState<Leave[]>([]),[employees,setEmployees]=useState<Employee[]>([]),[employee,setEmployee]=useState(""),[start,setStart]=useState(""),[end,setEnd]=useState(""),[type,setType]=useState("annual"),[note,setNote]=useState(""),[review,setReview]=useState<Record<string,string>>({}),[alternate,setAlternate]=useState<Record<string,string>>({}),[month,setMonth]=useState(()=>todaySast().slice(0,7)),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[notice,setNotice]=useState("");
 const lock=useRef(false),request=useRef(0);const actor=workspace?.userId||"",business=workspace?.id||"",canReview=leaveReviewer(workspace?.role||"");
 const load=useCallback(async(showLoading=false)=>{
  if(!business)return;const seq=++request.current;if(showLoading)setLoading(true);
  try{
   const [a,b]=await Promise.all([db.from("leave_requests").select("*").eq("business_id",business).order("start_date",{ascending:false}).limit(500),db.from("employees").select("id,name,auth_user_id").eq("business_id",business).eq("active",true).limit(1000)]);
   if(seq!==request.current)return;if(a.error||b.error)throw Error("Leave data could not be loaded.");
   const rows=(b.data||[]) as Employee[],choices=manage?rows:rows.filter(x=>x.auth_user_id===actor);
   setItems((a.data||[]) as Leave[]);setEmployees(rows);setEmployee(old=>choices.some(x=>x.id===old)?old:choices[0]?.id||"");
  }catch{if(seq===request.current)setNotice("Could not confirm leave records. Check the connection and refresh.")}
  finally{if(seq===request.current)setLoading(false)}
 },[db,business,actor,manage]);
 useEffect(()=>{void load(true);const refresh=()=>{if(document.visibilityState==="visible"&&!lock.current)void load()};const timer=setInterval(refresh,30000);window.addEventListener("focus",refresh);document.addEventListener("visibilitychange",refresh);return()=>{request.current++;clearInterval(timer);window.removeEventListener("focus",refresh);document.removeEventListener("visibilitychange",refresh)}},[load]);
 const connected=useLeaveSignal(!!business,()=>{void load()});
 async function act(fn:string,p:Record<string,unknown>){
  if(!business||lock.current)return;lock.current=true;setBusy(true);setNotice("");
  try{const r=await db.rpc(fn,{p_business:business,...p});if(r.error)throw Error(r.error.message);await load();setNotice("Leave request updated.");if(fn==="request_leave"){setStart("");setEnd("");setNote("")}}
  catch(e){setNotice(e instanceof Error?e.message:"Could not confirm the request. Refresh before attempting again.")}finally{lock.current=false;setBusy(false)}
 }
 const cells=useMemo(()=>monthCells(month),[month]),dateIssue=start&&end?requestDateIssue(start,end):"";
 const awayCounts=useMemo(()=>approvedAwayCounts(cells,items),[cells,items]);
 const {pending,remaining}=useMemo(()=>({pending:items.filter(i=>i.status==="pending"),remaining:items.filter(i=>i.status!=="pending")}),[items]);
 const employeeNames=useMemo(()=>new Map(employees.map(e=>[e.id,e.name])),[employees]);
 function choose(date:string){setStart(date);setEnd(date)}
 if(error)return <p role="alert">{error}</p>;
 return <div className="space-y-4">
 <header className="space-y-1"><h1 className="text-2xl font-bold">Leave & availability</h1><p className="text-sm text-slate-500">Select a day on the calendar or a range of dates. Leave balances and statutory payroll calculations are not included.</p></header>
 {notice&&<p role="status" className="card p-4">{notice}</p>}{loading&&<p role="status">Loading leave requests…</p>}
 <section className="card p-4 space-y-3"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">Monthly leave calendar</h2><input aria-label="Leave month" className="input max-w-48" type="month" value={month} onChange={e=>{if(e.target.value)setMonth(e.target.value)}}/></div>
 <div className="grid grid-cols-7 gap-1 text-center text-xs">{["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(d=><strong key={d}>{d}</strong>)}</div><div className="grid grid-cols-7 gap-1">{cells.map((d,i)=>d===null?<span key={"blank"+i}/>:<button type="button" key={d} disabled={!employee||busy} aria-label={"Select leave on "+d} aria-pressed={!!start&&d>=start&&d<=end} onClick={()=>choose(d)} className={"rounded-lg border p-2 min-h-14 text-xs "+(start&&d>=start&&d<=end?"bg-brand-50 ring-2 ring-brand-500":"")}>
  <strong>{d.slice(-2)}</strong>{(awayCounts[d]||0)>0&&<p className="text-blue-600">{(awayCounts[d]||0)} away</p>}</button>)}</div>
 <p className="text-xs">Calendar counts reflect only requests visible to your account. {connected?"Live leave updates connected.":"Refreshes every 30 seconds while this page is open."}</p></section>
 {employee?<form className="card p-5 space-y-3" onSubmit={e=>{e.preventDefault();if(!dateIssue&&start&&end)void act("request_leave",{p_employee:employee,p_start:start,p_end:end,p_type:type,p_note:note.trim()})}}><h2 className="font-semibold">Request leave</h2>
 {manage&&<label className="label">Sample employee<select className="input" value={employee} onChange={e=>setEmployee(e.target.value)}>{employees.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select></label>}<p className="text-xs">Sample requests need a different reviewer; real employee access follows the isolated beta seat permissions.</p>
 <div className="grid sm:grid-cols-2 gap-3"><label className="label">From<input className="input" type="date" required value={start} onChange={e=>{setStart(e.target.value);if(!end||end<e.target.value)setEnd(e.target.value)}}/></label><label className="label">To<input className="input" type="date" required min={start} value={end} onChange={e=>setEnd(e.target.value)}/></label></div>
 {dateIssue?<p role="alert">{dateIssue}</p>:start&&end&&<p className="text-sm">{(daysBetween(start,end)??0)+1} calendar day(s) requested</p>}
 <label className="label">Leave type<select className="input" value={type} onChange={e=>setType(e.target.value)}>{["annual","sick","family","unpaid","other"].map(t=><option key={t} value={t}>{t}</option>)}</select></label>
 <label className="label">Optional note (avoid medical details)<textarea className="input" maxLength={1000} value={note} onChange={e=>setNote(e.target.value)}/></label><button className="btn-primary" disabled={busy||!start||!end||!!dateIssue}>Submit request</button></form>:<p className="card p-4 text-sm">Choose or add a sample employee, or link your own active profile if eligible.</p>}
 <h2 className="font-semibold">Pending requests ({pending.length})</h2>{!pending.length&&!loading&&<p>No pending requests visible to your account.</p>}
 {[...pending,...remaining].map(x=>{const replacement=alternate[x.id]||"",newEnd=alternativeEnd(x.start_date,x.end_date,replacement),alternativeReady=Object.prototype.hasOwnProperty.call(x,"original_start_date");return <article className="card p-5 space-y-3" key={x.id}><div className="flex flex-wrap justify-between"><strong>{employeeNames.get(x.employee_id)||"Employee"} · {x.leave_type}</strong><span className={x.status==="approved"?"text-emerald-700":x.status==="rejected"?"text-red-600":"text-slate-600"}>{x.status}</span></div>
 <p>{x.start_date} – {x.end_date}</p>{x.original_start_date&&<p className="text-sm">Originally requested: {x.original_start_date} – {x.original_end_date}</p>}{x.note&&<p className="break-words">{x.note}</p>}{x.review_note&&<p>Review: {x.review_note}</p>}
 {x.status==="pending"&&(x.requested_by===actor?<button className="btn-secondary" disabled={busy} onClick={()=>act("review_leave",{p_id:x.id,p_action:"withdrawn",p_note:""})}>Withdraw request</button>:canReview?<><label className="label">Review note<input className="input" maxLength={1000} value={review[x.id]||""} onChange={e=>setReview({...review,[x.id]:e.target.value})}/></label><div className="flex flex-wrap gap-2"><button className="btn-primary" disabled={busy} onClick={()=>act("review_leave",{p_id:x.id,p_action:"approved",p_note:review[x.id]||""})}>Approve requested dates</button><button className="btn-danger" disabled={busy} onClick={()=>act("review_leave",{p_id:x.id,p_action:"rejected",p_note:review[x.id]||""})}>Decline</button></div>
 {alternativeReady&&<div className="rounded-lg border p-3 space-y-2"><label className="label">Alternative start date<input className="input" type="date" min={todaySast()} value={replacement} onChange={e=>setAlternate({...alternate,[x.id]:e.target.value})}/></label>{newEnd&&<p className="text-sm">Alternative dates: {replacement} – {newEnd} (same requested duration)</p>}<button className="btn-secondary" disabled={busy||!newEnd||replacement<todaySast()||!review[x.id]?.trim()} onClick={()=>{if(confirm("Approve the alternative dates instead of the original request? The original dates will be retained and the requester notified."))void act("review_leave_alternative",{p_id:x.id,p_start:replacement,p_end:newEnd,p_note:review[x.id]})}}>Approve alternative dates</button><p className="text-xs">A review note is required. Existing assignments and leave conflicts are checked by the server.</p></div>}</>:<p className="text-sm">Only the owner or manager may review another person's request.</p>)}</article>})}
 </div>
}
function ScopedLeaveBoard(){const {workspace,error}=useWorkspace();if(error)return <p role="alert">{error}</p>;if(!workspace)return <p role="status">Loading workspace…</p>;return <LeaveBoard key={workspace.id+":"+workspace.userId+":"+workspace.role}/>}
export default function Page(){return <AppShell><ScopedLeaveBoard/></AppShell>}
