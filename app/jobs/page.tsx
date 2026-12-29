"use client";
import {labels,presets} from "@/lib/pilot-labels";
import { useEffect, useState, useRef, useMemo } from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {useWorkspace} from "@/lib/use-workspace";
import {whatsappLink} from "@/lib/whatsapp";
import { Modal } from "@/components/ui/Modal";
import {useRecordDraft} from "@/components/RecordDrafts";
import { Confirm } from "@/components/ui/Confirm";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { money, formatDate } from "@/lib/utils";
import { Briefcase, Plus, Pencil, Trash2, Camera, MapPin, Calendar as CalIcon, CheckCircle2, XCircle, DollarSign, Upload } from "lucide-react";
import {recurringDates,type RepeatCadence} from "@/lib/recurring-dates";
import type { Job, Customer, Employee } from "@/lib/types";
import { useBusinessRole } from "@/lib/business-context";
import { useBusinessCurrency } from "@/lib/business-context";

const empty = {
  title: "", description: "", status: "scheduled", scheduled_date: "", scheduled_time: "",
  address: "", estimated_hours: 0, actual_hours: 0, labor_rate: 0, material_cost: 0,
  customer_id: "", assigned_employee_id: "", approval_status: "pending", approval_notes: "", auto_invoice:false,
};

export default function JobsPage() {
  const {db:supabase,workspace}=useWorkspace();const terms=labels(workspace?.industry);
  const router=useRouter();
  const { push } = useToast();
  const role = useBusinessRole();
  const canManage = ["owner","admin","manager"].includes(role);
  const currency = useBusinessCurrency();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<Job[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Job | null>(null);
  const [form, setForm] = useState<any>(empty);
  const draft=useRecordDraft("job",modal&&!editing,form);
  const [saving, setSaving] = useState(false);
  const saveLock=useRef(false);
  const requestSequence=useRef(0);
  const [online,setOnline]=useState(true);
  useEffect(()=>{const update=()=>setOnline(navigator.onLine);update();window.addEventListener("online",update);window.addEventListener("offline",update);return()=>{window.removeEventListener("online",update);window.removeEventListener("offline",update)}},[]);
  const [repeat,setRepeat]=useState<"once"|RepeatCadence>("once");
  const [repeatCount,setRepeatCount]=useState(4);
  const dates=useMemo(()=>{try{return repeat==="once"?[]:recurringDates(form.scheduled_date,repeat,repeatCount)}catch{return []}},[form.scheduled_date,repeat,repeatCount]);
  const customerById=useMemo(()=>new Map(customers.map(c=>[c.id,c])),[customers]);
  const employeeById=useMemo(()=>new Map(employees.map(e=>[e.id,e])),[employees]);
  const [delTarget, setDelTarget] = useState<Job | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [staffFilter,setStaffFilter]=useState(""),[filter, setFilter] = useState("all"),[customerFilter,setCustomerFilter]=useState(""),[jobFilter,setJobFilter]=useState(""),[search,setSearch]=useState("");
  useEffect(()=>{const q=new URLSearchParams(window.location.search);setCustomerFilter(q.get("customer")||"");setJobFilter(q.get("job")||"");setStaffFilter(q.get("employee")||"");if(q.get("view")==="active")setFilter("active")},[]);
  const businessId=workspace?.id||null;
  const scope=workspace?`${workspace.userId}:${workspace.id}:${role}`:"";
  const liveScope=useRef(scope);liveScope.current=scope;
  const [photoUrls, setPhotoUrls] = useState<Record<string, { before?: string; after?: string }>>({});

  const [photoOpen,setPhotoOpen]=useState<Record<string,boolean>>({});
  async function openPhotos(j:Job){setPhotoOpen(old=>({...old,[j.id]:true}));const resolved:{before?:string;after?:string}={};await Promise.all((["before","after"] as const).map(async which=>{const stored=which==="before"?j.before_photo_url:j.after_photo_url;if(!stored)return;if(!stored.startsWith(`${j.business_id}/${j.id}/${which}-`))return;const r=await supabase.storage.from("job-photos").createSignedUrl(stored,60);if(r.data?.signedUrl)resolved[which]=r.data.signedUrl;else if(liveScope.current===scope)push("Photo preview unavailable. Reconnect and reopen job photos.","error")}));if(liveScope.current!==scope)return;setPhotoUrls(old=>({...old,[j.id]:{...old[j.id],...resolved}}))}
  async function load() {
    const workspaceId=workspace?.id;
    if(!workspaceId)return;
    const request=++requestSequence.current;
    const [j,c,e]=await Promise.all([
      (jobFilter?supabase.from("jobs").select("*").eq("business_id",workspaceId).eq("id",jobFilter):supabase.from("jobs").select("*").eq("business_id",workspaceId)).order("created_at",{ascending:false}),
      supabase.from("customers").select("id,user_id,business_id,name,email,phone,address,whatsapp_opt_in,created_at").eq("business_id",workspaceId).order("name"),
      supabase.from("employees").select("id,user_id,business_id,name,role,hourly_rate,active,created_at").eq("business_id",workspaceId).order("name")
    ]);
    if(request!==requestSequence.current||liveScope.current!==scope)return;
    const jobs = j.data || [];
    setPhotoUrls({});setPhotoOpen({});
    setItems(jobs);
    setCustomers(c.data || []);
    setEmployees(e.data || []);
    if (j.error) push(j.error.message, "error");
    if(c.error||e.error)push(c.error?.message||e.error?.message||"Related records unavailable","error");
    setLoading(false);
  }
  useEffect(() => { setLoading(true);setItems([]);setCustomers([]);setEmployees([]);setModal(false);setEditing(null);setPhotoUrls({});setPhotoOpen({});if(workspace?.id)void load();return()=>{requestSequence.current++}; }, [scope,jobFilter]);

  useEffect(()=>{const create=()=>{if(canManage&&customers.length>0)openNew();else push("Add a customer or check your workspace permissions first.","error")};window.addEventListener("fh-create-record",create);return()=>window.removeEventListener("fh-create-record",create)},[canManage,customers,customerFilter,push]);
  function openNew() { setRepeat("once");setRepeatCount(4);setEditing(null); setForm(draft.restore({ ...empty, customer_id: customerFilter||customers[0]?.id||"" })); setModal(true); }
  useEffect(()=>{if(!loading&&canManage&&customers.length&&new URLSearchParams(window.location.search).get("new")==="1")openNew()},[loading,canManage,customerFilter]);
  function openEdit(j: Job) {
    setRepeat("once");setEditing(j);
    setForm({ ...empty, ...j, customer_id: j.customer_id, assigned_employee_id: j.assigned_employee_id || "" });
    setModal(true);
  }

  async function save() {
    if(saveLock.current)return;
    if(!navigator.onLine){push("You are offline. Keep your draft and reconnect before saving.","error");return;}
    if(!businessId||!canManage){push("Workspace or permissions unavailable","error");return;}
    if(!editing&&repeat!=="once"&&(!dates.length||form.assigned_employee_id||form.status!=="scheduled"||Number(form.actual_hours)!==0)){push("Repeat jobs require a valid date, unassigned employee, scheduled status and zero actual hours.","error");return;}
    if(!editing&&repeat!=="once"&&!confirm("Create "+dates.length+" separate unassigned jobs on these dates? Review staffing in Schedule afterwards."))return;
    saveLock.current=true;
    try {
    if (!form.customer_id) { push("Select a customer", "error"); return; }
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user||user.id!==workspace?.userId||liveScope.current!==scope) { push("Your session or workspace changed. Reopen the job before saving.","error"); return; }
    const payload = {
      title:form.title,description:form.description||null,status:form.status,customer_id:form.customer_id,address:form.address||null,scheduled_time:form.scheduled_time||null,auto_invoice:!!form.auto_invoice,
      estimated_hours: Number(form.estimated_hours) || 0,
      actual_hours: Number(form.actual_hours) || 0,
      labor_rate: Number(form.labor_rate) || 0,
      material_cost: Number(form.material_cost) || 0,
      assigned_employee_id: form.assigned_employee_id || null,
      scheduled_date: form.scheduled_date || null,
    };
    if (editing) {
      const { error } = await supabase.from("jobs").update(payload).eq("business_id",businessId).eq("id", editing.id).select("id").single();
      if(liveScope.current!==scope)return;
      if (error) push(error.message, "error");
      else { await load(); push("Job updated"); setModal(false); }
    } else if(repeat!=="once"){
      const {data,error}=await supabase.from("jobs").insert(dates.map(date=>({...payload,scheduled_date:date,assigned_employee_id:null,actual_hours:0,status:"scheduled",auto_invoice:false,user_id:user.id,business_id:businessId}))).select();
      if(liveScope.current!==scope)return;
      if(error||data?.length!==dates.length){push("Could not confirm creation. Check Jobs before retrying"+(error?": "+error.message:"."),"error");}
      else {setItems(p=>[...(data||[]),...p]);draft.clear();push(dates.length+" scheduled jobs created");setModal(false);setRepeat("once");}
    } else {
      const { data, error } = await supabase.from("jobs").insert({ ...payload, user_id: user.id,business_id:businessId }).select().single();
      if(liveScope.current!==scope)return;
      if (error) push(error.message, "error");
      else { setItems((p) => [data, ...p]); draft.clear();push("Job created"); setModal(false); }
    }
    } catch {push("Could not confirm the save. Check Jobs before retrying.","error");}
    finally {saveLock.current=false;setSaving(false);}
  }

  async function confirmDelete() {
    if(!delTarget||!businessId||!canManage||deleting||liveScope.current!==scope)return;
    setDeleting(true);
    const {data,error}=await supabase.from("jobs").delete().eq("business_id",businessId).eq("id",delTarget.id).select("id").maybeSingle();
    if(liveScope.current!==scope){setDeleting(false);return;}
    if(error||!data)push(error?.message||"Job changed or access unavailable. Refresh and try again.","error");
    else { setItems((p) => p.filter((x) => x.id !== delTarget.id)); push("Job deleted"); }
    setDeleting(false);
    setDelTarget(null);
  }

  async function updateStatus(j: Job, status: string) {
    if(!businessId||j.business_id!==businessId||liveScope.current!==scope||(!canManage&&role!=="employee"))return;
    const result = role === "employee"
      ? await supabase.rpc("employee_update_job_status", { target_job_id: j.id, new_status: status })
      : await supabase.from("jobs").update({status}).eq("business_id",businessId).eq("id",j.id).eq("status",j.status).select("id").maybeSingle();
    if(liveScope.current!==scope)return;
    if(result.error||(role!=="employee"&&!result.data)){push(result.error?.message||"Job changed or access unavailable. Refresh and try again.","error");await load();return;}
    await load();push(`Marked ${status}`);
  }

  async function setApproval(j: Job, status: "approved" | "rejected") {
    if(!businessId||!canManage||j.business_id!==businessId||liveScope.current!==scope)return;
    if(status==="approved"&&(j.status!=="completed"||!confirm("Approve the completed work? If automatic invoicing is enabled, a review-only invoice draft may be generated.")))return;
    const {data,error}=await supabase.from("jobs").update({approval_status:status}).eq("business_id",businessId).eq("id",j.id).eq("status",j.status).select("id").maybeSingle();
    if(liveScope.current!==scope)return;
    if(error||!data){push(error?.message||"Job changed or access unavailable. Refresh and try again.","error");await load();}else{push(`Approval: ${status}`);await load();}
  }

  const [invoiceBusy,setInvoiceBusy]=useState<string|null>(null);
  async function generateInvoice(j:Job){if(!businessId||invoiceBusy||!confirm("Generate or open a review-only invoice draft? Linked accepted quotes use their agreed amounts; otherwise actual billable hours × hourly rate and configured tax. Review all charges before issuing."))return;setInvoiceBusy(j.id);try{const r=await supabase.rpc("generate_job_invoice",{p_business:businessId,p_job:j.id});if(r.error)throw r.error;router.push("/invoices?invoice="+encodeURIComponent(r.data))}catch(e){push((e as {message?:string}).message||"Unable to generate invoice","error")}finally{setInvoiceBusy(null)}}
  async function uploadPhoto(j: Job, which: "before" | "after", file: File) {
    if(!businessId||j.business_id!==businessId||liveScope.current!==scope||(!canManage&&role!=="employee")){
      push("Your workspace or permissions are unavailable.","error");
      return;
    }
    if (!navigator.onLine) { push("Reconnect before uploading job photos.", "error"); return; }
    if (!file.size || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      push("Choose a JPG, PNG or WebP image.", "error");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      push("Images must be smaller than 10 MB.", "error");
      return;
    }

    const safeName = crypto.randomUUID()+"."+file.type.split("/")[1];
    const path = `${businessId}/${j.id}/${which}-${Date.now()}-${safeName}`;
    const { error: uploadError } = await supabase.storage.from("job-photos").upload(path, file, {
      contentType: file.type,
      upsert: false,
    });
    if (uploadError) { push(uploadError.message, "error"); return; }

    const { data: signed, error: signedError } = await supabase.storage
      .from("job-photos").createSignedUrl(path, 60);
    if (signedError || !signed?.signedUrl) {
      await supabase.storage.from("job-photos").remove([path]);
      push(signedError?.message || "Could not preview the uploaded image.", "error");
      return;
    }

    const field = which === "before" ? "before_photo_url" : "after_photo_url";
    const result = role === "employee"
      ? await supabase.rpc("employee_set_job_photo", {
          target_job_id: j.id,
          photo_kind: which,
          object_path: path,
        })
      : await supabase.from("jobs").update({[field]:path}).eq("business_id",businessId).eq("id",j.id).select("id").maybeSingle();
    if(result.error||(role!=="employee"&&!result.data)){
      // A lost response can follow a successful commit. Never delete an ambiguously linked file.
      if(!result.error)await supabase.storage.from("job-photos").remove([path]);
      push(result.error?.message||"Could not confirm the photo was linked.","error");
      return;
    }
    if(liveScope.current!==scope)return;
    setPhotoUrls((previous) => ({
      ...previous,
      [j.id]: { ...previous[j.id], [which]: signed.signedUrl },
    }));
    setItems((previous) => previous.map((job) =>
      job.id === j.id ? { ...job, [field]: path } : job
    ));
    push(`${which === "before" ? "Before" : "After"} photo uploaded`);
  }

  const filtered = items.filter(j=>(!customerFilter||j.customer_id===customerFilter)&&(!jobFilter||j.id===jobFilter)&&(!staffFilter||j.assigned_employee_id===staffFilter)&&(filter==="all"||(filter==="active"?["scheduled","in-progress"].includes(j.status):j.status===filter))&&(!search.trim()||[j.title,j.description,customerById.get(j.customer_id)?.name,j.assigned_employee_id?employeeById.get(j.assigned_employee_id)?.name:undefined].some(x=>x?.toLowerCase().includes(search.toLowerCase()))));

  const profit = (j: Job) => {
    const revenue = Number(j.estimated_hours) * Number(j.labor_rate);
    const assignedEmployee = j.assigned_employee_id?employeeById.get(j.assigned_employee_id):undefined;
    const laborCost = Number(j.actual_hours) * Number(assignedEmployee?.hourly_rate || 0);
    return revenue - laborCost - Number(j.material_cost || 0);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{terms.jobs}</h1>
          <a className="text-sm text-brand-600 underline" href="/inventory?view=events">Events, tickets & contractors</a>
          <p className="text-sm text-slate-500 mt-1">Track, schedule and approve work.</p>
        </div>
        {canManage&&<button className="btn-primary self-start sm:self-auto" onClick={openNew} disabled={customers.length === 0}>
          <Plus className="h-4 w-4" /> New {terms.one}
        </button>}
      </div>

      {customers.length === 0 && !loading && (
        <div className="card p-4 bg-amber-50 border-amber-200 text-sm text-amber-800">
          Add a customer first before creating jobs.
        </div>
      )}

      <input className="input" placeholder="Search jobs, customers or staff" aria-label="Search jobs" value={search} onChange={e=>setSearch(e.target.value)}/>{canManage&&<select className="input" aria-label="Filter by employee" value={staffFilter} onChange={e=>setStaffFilter(e.target.value)}><option value="">All employees</option>{employees.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select>}{(customerFilter||jobFilter||staffFilter)&&<button className="btn-secondary" onClick={()=>{setCustomerFilter("");setJobFilter("");setStaffFilter("")}}>Clear linked record filter</button>}
      <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
        {["all", "active", "scheduled", "in-progress", "completed", "cancelled"].map((s) => (
          <button key={s} onClick={() => setFilter(s)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap transition ${
              filter === s ? "bg-brand-600 text-white" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
            {s === "all" ? "All" : s.replace("-", " ")}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-2">{[...Array(4)].map((_, i) => <div key={i} className="card h-24 animate-pulse" />)}</div>
      ) : filtered.length === 0 ? (
        <div className="card">
          <EmptyState icon={<Briefcase className="h-6 w-6" />} title="No jobs here" description="Create a job to start tracking work and get approval from customers."
            action={canManage ? <button className="btn-primary" onClick={openNew} disabled={customers.length === 0}><Plus className="h-4 w-4" /> New {terms.one}</button> : undefined} />
        </div>
      ) : (
        <div className="grid gap-3">
          {filtered.map((j) => {
            const cust = customerById.get(j.customer_id);
            const emp = j.assigned_employee_id?employeeById.get(j.assigned_employee_id):undefined;
            return (
              <div key={j.id} className="card p-4">
                <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-semibold truncate">{j.title}</h3>
                      <StatusBadge status={j.status} />
                      {j.approval_status !== "pending" && <StatusBadge status={j.approval_status} />}
                    </div>
                    <p className="text-sm text-slate-500 mt-1 line-clamp-2">{j.description || "No description"}</p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 mt-2">
                      <span>👤 {cust?.name || "—"}</span>
                      <span className="flex items-center gap-1"><CalIcon className="h-3 w-3" /> {formatDate(j.scheduled_date)}</span>
                      {emp && <span>🧑‍🔧 {emp.name}</span>}
                      {j.address && <span className="flex items-center gap-1 truncate"><MapPin className="h-3 w-3" />{j.address}</span>}
                      {canManage && <span className="flex items-center gap-1 text-emerald-700"><DollarSign className="h-3 w-3" />Estimated profit: {money(profit(j), currency)}</span>}
                    </div>
                  </div>
                  {canManage && <div className="flex gap-1 shrink-0">
                    <button className="p-1.5 rounded hover:bg-slate-100" onClick={() => openEdit(j)}><Pencil className="h-3.5 w-3.5" /></button>
                    <button className="p-1.5 rounded hover:bg-red-50 text-red-600" onClick={() => setDelTarget(j)}><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>}
                </div>

                <button type="button" className="btn-secondary mt-3" aria-expanded={!!photoOpen[j.id]} onClick={()=>photoOpen[j.id]?setPhotoOpen(old=>({...old,[j.id]:false})):void openPhotos(j)}>{photoOpen[j.id]?"Hide job photos":"View / upload job photos"}</button>{photoOpen[j.id]&&<div className="fh-job-photos grid grid-cols-2 gap-2 mt-3">
                  <PhotoBox label="Before" url={photoUrls[j.id]?.before} onUpload={(f) => uploadPhoto(j, "before", f)} />
                  <PhotoBox label="After" url={photoUrls[j.id]?.after} onUpload={(f) => uploadPhoto(j, "after", f)} />
                </div>}

                <div className="flex flex-wrap gap-1.5 mt-3">
                  {j.status !== "in-progress" && j.status !== "completed" &&
                    <button className="btn-secondary text-xs" onClick={() => updateStatus(j, "in-progress")}>▶ Start</button>}
                  {j.status !== "completed" &&
                    <button className="btn-secondary text-xs" onClick={() => updateStatus(j, "completed")}><CheckCircle2 className="h-3.5 w-3.5" /> Complete</button>}
                  {canManage && j.status==="completed" && j.approval_status !== "approved" &&
                    <button className="btn-secondary text-xs text-emerald-700" onClick={() => setApproval(j, "approved")}><CheckCircle2 className="h-3.5 w-3.5" /> Approve</button>}
                  {canManage&&j.status==="completed"&&j.approval_status==="approved"&&<button className="btn-primary" disabled={!!invoiceBusy} onClick={()=>generateInvoice(j)}>{invoiceBusy===j.id?"Preparing…":"Generate / open invoice"}</button>}
                  {canManage&&cust&&whatsappLink(cust.phone,!!cust.whatsapp_opt_in,"Hello "+cust.name+", update for "+j.title+": "+j.status+(j.scheduled_date?" · "+j.scheduled_date:"")+(j.scheduled_time?" at "+j.scheduled_time:"")+".")&&<a className="btn-secondary" target="_blank" rel="noopener noreferrer" href={whatsappLink(cust.phone,!!cust.whatsapp_opt_in,"Hello "+cust.name+", update for "+j.title+": "+j.status+(j.scheduled_date?" · "+j.scheduled_date:"")+(j.scheduled_time?" at "+j.scheduled_time:"")+".")!}>WhatsApp update</a>}
                  {canManage && j.approval_status !== "rejected" &&
                    <button className="btn-secondary text-xs text-red-600" onClick={() => setApproval(j, "rejected")}><XCircle className="h-3.5 w-3.5" /> Reject</button>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {canManage && <Modal open={modal} onClose={() => setModal(false)} title={(editing?"Edit ":"New ")+terms.one}
        footer={<>{!editing&&<button className="btn-secondary" disabled={saving} onClick={()=>{draft.clear();setModal(false)}}>Discard draft</button>}<button className="btn-secondary" onClick={() => setModal(false)}>{editing?"Cancel":"Keep draft & close"}</button>
          <button className="btn-primary" onClick={save} disabled={!online || saving || !form.title || !form.customer_id || (!editing&&repeat!=="once"&&!dates.length)}>{saving ? "Saving..." : "Save"}</button></>}>
        <div className="space-y-3">
          <div>{!online&&<p role="status" className="text-sm text-amber-600">Offline: keep this draft open or close without saving. Reconnect before submitting.</p>}<label className="label" htmlFor="job-title">Title *</label><input id="job-title" className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
          <div><label className="label">Customer *</label>
            <select className="input" value={form.customer_id} onChange={(e) => setForm({ ...form, customer_id: e.target.value })}>
              <option value="">Select customer</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label" htmlFor="job-date">Date</label><input id="job-date" className="input" type="date" value={form.scheduled_date || ""} onChange={(e) => setForm({ ...form, scheduled_date: e.target.value })} /></div>
            <div><label className="label">Time</label><input className="input" type="time" value={form.scheduled_time || ""} onChange={(e) => setForm({ ...form, scheduled_time: e.target.value })} /></div>
          </div>
          {!editing&&<fieldset className="rounded-lg border border-slate-200 p-3 space-y-2"><legend className="label">Repeat job (optional)</legend><select aria-label="Repeat frequency" className="input" value={repeat} onChange={e=>{const value=e.target.value as "once"|RepeatCadence;setRepeat(value);if(value!=="once")setForm((old:any)=>({...old,assigned_employee_id:"",status:"scheduled",actual_hours:0,auto_invoice:false}))}}><option value="once">One job</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select>{repeat!=="once"&&<><label className="label">Number of jobs (including first)<input aria-label="Number of jobs" className="input" type="number" min={2} max={12} value={repeatCount} onChange={e=>setRepeatCount(Number(e.target.value))}/></label><p className="text-sm text-slate-500">Creates a fixed series now, unassigned, with automatic invoicing disabled. Assign each job after checking availability. {dates.length?dates.join(" · "):"Choose a valid date and 2–12 jobs."}</p></>}</fieldset>}
          <div><label className="label">Assigned employee</label>
            <select className="input" value={form.assigned_employee_id} onChange={(e) => setForm({ ...form, assigned_employee_id: e.target.value })}>
              <option value="">Unassigned</option>
              {employees.filter((e) => e.active).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select></div>
          <div><label className="label">Address</label><input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
          <div><label className="label">Description</label><textarea className="input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Est. hours</label><input className="input" type="number" step="0.5" value={form.estimated_hours} onChange={(e) => setForm({ ...form, estimated_hours: e.target.value })} /></div>
            <div><label className="label">Actual hours</label><input className="input" type="number" step="0.5" value={form.actual_hours} onChange={(e) => setForm({ ...form, actual_hours: e.target.value })} /></div>
            <div><label className="label">Labor rate ({currency}/hr)</label><input className="input" type="number" step="0.01" value={form.labor_rate} onChange={(e) => setForm({ ...form, labor_rate: e.target.value })} /></div>
            <div><label className="label">Material cost ({currency})</label><input className="input" type="number" step="0.01" value={form.material_cost} onChange={(e) => setForm({ ...form, material_cost: e.target.value })} /></div>
          </div>
          <label className="flex gap-2 text-sm items-start"><input type="checkbox" checked={!!form.auto_invoice} onChange={e=>setForm({...form,auto_invoice:e.target.checked})}/>Automatically generate an invoice draft after manager approval when positive actual hours and hourly rate are recorded. Linked accepted quotes use agreed quotation amounts; other jobs use actual hours × rate plus tax. Review all charges separately.</label><div><label className="label">Status</label>
            <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              {["scheduled", "in-progress", "completed", "cancelled"].map((s) => <option key={s} value={s}>{s}</option>)}
            </select></div>
        </div>
      </Modal>}

      {canManage && <Confirm open={!!delTarget} onClose={() => setDelTarget(null)} onConfirm={confirmDelete} loading={deleting}
        title="Delete job?" message="This job will be permanently removed." />}
    </div>
  );
}

function PhotoBox({ label, url, onUpload }: { label: string; url?: string | null; onUpload: (f: File) => Promise<void> }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy,setBusy]=useState(false);
  const {push}=useToast();
  return (
    <div>
      <p className="text-xs font-medium text-slate-500 mb-1">{label}</p>
      <button aria-label={`Choose ${label} photo`} disabled={busy} onClick={() => ref.current?.click()} type="button"
        className="w-full aspect-video rounded-lg border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 overflow-hidden relative group">
        {url ? <img loading="eager" decoding="async" src={url} alt={label} className="w-full h-full object-cover" /> : (
          <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 text-xs gap-1"><Camera className="h-4 w-4" /> Upload</div>
        )}
        <div className="absolute inset-0 bg-black/40 text-white opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
          <Upload className="h-4 w-4" />
        </div>
      </button>
      <input ref={ref} type="file" aria-label={`${label} image file`} disabled={busy} accept="image/jpeg,image/png,image/webp" className="hidden"
        onChange={async (e) => {
          const f=e.target.files?.[0]; e.target.value="";
          if(!f||busy)return;
          setBusy(true);
          try { await onUpload(f); }
          catch { push("Upload unconfirmed. Reopen this job before retrying.","error"); }
          finally { setBusy(false); }
        }} />
      <button type="button" disabled={busy} onClick={()=>ref.current?.click()} className="btn-secondary mt-1 w-full text-xs">
        {busy?"Uploading…":url?"Replace photo":"Choose photo"}
      </button>
    </div>
  );
}
