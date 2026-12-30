"use client";
import {labels} from "@/lib/pilot-labels";
import { createWorkspaceRows, WorkspaceSaveError } from "@/lib/workspace-create";
import { useEffect, useState,useRef } from "react";
import Link from "next/link";
import {useWorkspace} from "@/lib/use-workspace";
import {whatsappLink} from "@/lib/whatsapp";
import { Modal } from "@/components/ui/Modal";
import {useRecordDraft} from "@/components/RecordDrafts";
import CustomerImport from "@/components/CustomerImport";
import { Confirm } from "@/components/ui/Confirm";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { Users, Plus, Pencil, Trash2, Mail, Phone, MapPin, Search } from "lucide-react";
import type { Customer } from "@/lib/types";
import { useBusinessRole } from "@/lib/business-context";

const empty = { name: "", email: "", phone: "", address: "", notes: "", whatsapp_opt_in:false };

export default function CustomersPage() {
  const {db:supabase,workspace}=useWorkspace();const terms=labels(workspace?.industry);
  const { push } = useToast();
  const role = useBusinessRole();
  const canManage = ["owner","admin","manager"].includes(role);
  const scope = workspace ? [workspace.id,workspace.userId,role].join("/") : "";
  const liveScope = useRef(scope);
  liveScope.current = scope;
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<Customer[]>([]);
  const [query, setQuery] = useState("");
  const [search,setSearch]=useState("");
  const [field,setField]=useState<"name"|"email"|"phone"|"address">("name");
  const [page,setPage]=useState(0),[count,setCount]=useState(0),[issue,setIssue]=useState(""),[revision,setRevision]=useState(0);
  const request=useRef(0);const pageSize=30;
  const [recordFilter,setRecordFilter]=useState<string|null>(null);
  useEffect(()=>{setRecordFilter(new URLSearchParams(window.location.search).get("customer")||"")},[]);
  useEffect(()=>{const t=setTimeout(()=>{setSearch(query.trim());setPage(0)},300);return()=>clearTimeout(t)},[query]);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [form, setForm] = useState<any>(empty);
  const draft=useRecordDraft("customer",modal&&!editing,form);
  const saveLock=useRef(false);
  const [saveError,setSaveError]=useState("");
  const [saving, setSaving] = useState(false);
  const [delTarget, setDelTarget] = useState<Customer | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function load() {
    if(!workspace)return;
    const seq=++request.current;setLoading(true);setIssue("");
    try{
      let requestQuery=supabase.from("customers").select("id,user_id,business_id,name,email,phone,address,notes,whatsapp_opt_in,created_at",{count:"exact"}).eq("business_id",workspace.id);
      if(recordFilter)requestQuery=requestQuery.eq("id",recordFilter);
      if(search)requestQuery=requestQuery.ilike(field,"%"+search.replace(/[\\%_*]/g,x=>"\\"+x)+"%");
      const r=await requestQuery.order("created_at",{ascending:false}).order("id",{ascending:false}).range(page*pageSize,(page+1)*pageSize-1);
      if(seq!==request.current)return;
      if(r.error)throw Error(r.error.message);
      const total=r.count??0;
      if(page>0&&page*pageSize>=total){setPage(Math.max(0,Math.ceil(total/pageSize)-1));return;}
      setItems(r.data||[]);setCount(total);
    }catch(e){if(seq===request.current){setIssue("Unable to load customers. Check your connection and retry.");setItems([]);setCount(0)}}
    finally{if(seq===request.current)setLoading(false)}
  }
  useEffect(()=>{if(workspace && recordFilter!==null)void load();return()=>{request.current++}},[workspace?.id,search,field,page,revision,recordFilter]);
  function reload(){setRevision(x=>x+1)}

  useEffect(()=>{const create=()=>{if(canManage)openNew();else push("Add a customer or check your workspace permissions first.","error")};window.addEventListener("fh-create-record",create);return()=>window.removeEventListener("fh-create-record",create)},[canManage,push]);
  function openNew() { if(saveLock.current)return; setSaveError(""); setEditing(null); setForm(draft.restore({...empty, draftIds:[crypto.randomUUID()]})); setModal(true); }
  useEffect(()=>{if(canManage&&new URLSearchParams(window.location.search).get("new")==="1")openNew()},[canManage]);
  function openEdit(c: Customer) {
    setSaveError("");
    setEditing(c);
    setForm({ name: c.name, email: c.email || "", phone: c.phone || "", address: c.address || "", notes: c.notes || "",whatsapp_opt_in:!!c.whatsapp_opt_in });
    setModal(true);
  }

  function closeForm() { if (!saveLock.current) setModal(false); }

  async function save() {
    if(!workspace||!canManage||liveScope.current!==scope)return;
    setSaveError("");
    if(!String(form.name||"").trim()){setSaveError("Enter a customer name");return;}
    if(saveLock.current)return;
    saveLock.current=true;
    setSaving(true);
    try {
      const {data:{user}}=await supabase.auth.getUser();
      if(!user || user.id!==workspace.userId || liveScope.current!==scope){
        setSaveError("Session changed. Reopen the record.");
        return;
      }
      const {email,phone,address,notes,whatsapp_opt_in}=form;
      const payload={name:form.name.trim(),email,phone,address,notes,whatsapp_opt_in};
      if(editing){
        const {data,error}=await supabase.from("customers").update(payload)
          .eq("business_id",workspace.id).eq("id",editing.id).select("id").maybeSingle();
        if(liveScope.current!==scope)return;
        if(error || data?.id!==editing.id){
          setSaveError("Could not confirm the save. Check Customers before retrying.");
          return;
        }
      }else{
        const ids = form.draftIds;
        setForm({...form,attempted:true});
        await createWorkspaceRows(supabase,"customers",[
          {...payload,id:ids[0],user_id:user.id,business_id:workspace.id}
        ],ids,!!form.attempted);
        if(liveScope.current!==scope)return;
        setQuery("");setSearch("");setPage(0);setRecordFilter("");draft.clear();
      }
      reload();
      push(editing?"Customer updated":"Customer added");
      setModal(false);
    } catch(error) {
      if(liveScope.current===scope)setSaveError(error instanceof WorkspaceSaveError ? error.message : "Could not confirm the save. Check Customers before retrying.");
    } finally {
      saveLock.current=false;
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if(!delTarget||!workspace||!canManage)return;
    setDeleting(true);
    try{
      const checks=await Promise.all(["jobs","quotes","invoices"].map(table=>supabase.from(table).select("id",{count:"exact",head:true}).eq("business_id",workspace.id).eq("customer_id",delTarget.id)));
      if(checks.some(r=>r.error||r.count===null))throw Error("Unable to verify related records. Customer was not deleted.");
      if(checks.some(r=>(r.count||0)>0))throw Error("This customer has linked business records. Contact support to arrange a safe archive or privacy request.");
      const r=await supabase.from("customers").delete().eq("business_id",workspace.id).eq("id",delTarget.id).select("id").single();
      if(r.error)throw Error(r.error.message);
      reload();push("Customer deleted");
    }catch(e){push(e instanceof Error?e.message:"Unable to delete customer","error")}
    finally{setDeleting(false);setDelTarget(null)}
  }


  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{terms.customers}</h1>
          <p className="text-sm text-slate-500 mt-1">{issue?"Unavailable":loading?"Loading…":count+" "+(search?"matches":"customers")}</p>
        </div>
        {canManage&&<div className="flex flex-wrap gap-2"><CustomerImport onImported={()=>{setRecordFilter("");setQuery("");setPage(0);reload()}}/><button className="btn-primary self-start sm:self-auto" onClick={openNew}>
          <Plus className="h-4 w-4" /> Add customer
        </button></div>}
      </div>

      <div className="flex flex-wrap gap-2"><select aria-label="Search customer field" className="input !w-auto" value={field} onChange={e=>{setField(e.target.value as typeof field);setPage(0)}}><option value="name">Name</option><option value="email">Email</option><option value="phone">Phone</option><option value="address">Address</option></select><div className="relative flex-1 min-w-[160px]">
        <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input className="input pl-9" aria-label="Search customers" placeholder="Search customers..." value={query} onChange={(e) => setQuery(e.target.value)} />
      </div></div>

      {recordFilter&&<button className="btn-secondary" onClick={()=>{setRecordFilter("");setPage(0)}}>Show all customers</button>}
      {issue ? <div className="card p-5 space-y-3" role="alert"><p>{issue}</p><button className="btn-secondary" onClick={reload}>Retry</button></div> : loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[...Array(6)].map((_, i) => <div key={i} className="card h-32 animate-pulse" />)}
        </div>
      ) : items.length === 0 ? (
        <div className="card">
          <EmptyState icon={<Users className="h-6 w-6" />} title={search?"No matching customers":"No customers yet"} description={search?"Try a different search or clear the filter.":"Add your first customer to start scheduling jobs."}
            action={search?<button className="btn-secondary" onClick={()=>setQuery("")}>Clear search</button>:canManage ? <button className="btn-primary" onClick={openNew}><Plus className="h-4 w-4" /> Add customer</button> : undefined} />
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {items.map((c) => (
            <div key={c.id} className="card p-4 hover:shadow-md transition group">
              <div className="flex items-start justify-between gap-2">
                <div className="w-10 h-10 rounded-full bg-brand-50 text-brand-700 grid place-items-center font-bold text-sm shrink-0">
                  {c.name[0]?.toUpperCase()}
                </div>
                {canManage&&<div className="flex gap-1">
                  <button className="min-w-11 min-h-11 grid place-items-center rounded hover:bg-slate-100" aria-label={"Edit "+c.name} onClick={() => openEdit(c)}><Pencil className="h-3.5 w-3.5" /></button>
                  <button className="min-w-11 min-h-11 grid place-items-center rounded hover:bg-red-50 text-red-600" aria-label={"Delete "+c.name} onClick={() => setDelTarget(c)}><Trash2 className="h-3.5 w-3.5" /></button>
                </div>}
              </div>
              <p className="font-semibold mt-3 truncate">{c.name}</p>
              <div className="mt-2 space-y-1 text-xs text-slate-500">
                {c.email && <p className="flex items-center gap-1.5 truncate"><Mail className="h-3 w-3 shrink-0" />{c.email}</p>}
                {c.phone && <p className="flex items-center gap-1.5"><Phone className="h-3 w-3 shrink-0" />{c.phone}</p>}
                {c.address && <p className="flex items-center gap-1.5 truncate"><MapPin className="h-3 w-3 shrink-0" />{c.address}</p>}
              </div><div className="flex flex-wrap gap-2 mt-3">{canManage&&whatsappLink(c.phone,!!c.whatsapp_opt_in,"Hello "+c.name+", we are contacting you about your service request.")&&<a className="btn-secondary" target="_blank" rel="noopener noreferrer" href={whatsappLink(c.phone,!!c.whatsapp_opt_in,"Hello "+c.name+", we are contacting you about your service request.")!}>WhatsApp</a>}<Link href={"/jobs?customer="+encodeURIComponent(c.id)} className="btn-secondary">Jobs</Link>{canManage&&<><Link href={"/jobs?customer="+encodeURIComponent(c.id)+"&new=1"} className="btn-primary">New job</Link><Link href={"/invoices?customer="+encodeURIComponent(c.id)} className="btn-secondary">Invoices</Link></>}</div>
            </div>
          ))}
        </div>
      )}

      {!loading&&!issue&&count>pageSize&&<nav aria-label="Customer list pages" className="flex items-center justify-between gap-3"><button className="btn-secondary" disabled={page===0} onClick={()=>setPage(p=>p-1)}>Previous</button><span className="text-sm">{page*pageSize+1}–{Math.min(count,(page+1)*pageSize)} of {count}</span><button className="btn-secondary" disabled={(page+1)*pageSize>=count} onClick={()=>setPage(p=>p+1)}>Next</button></nav>}
      {canManage && <Modal error={saveError} open={modal} onClose={closeForm} title={editing ? "Edit customer" : "Add customer"}
        footer={<>{!editing&&<button className="btn-secondary" disabled={saving} onClick={()=>{draft.clear();setModal(false)}}>Discard draft</button>}<button className="btn-secondary" disabled={saving} onClick={closeForm}>{editing?"Cancel":"Keep draft & close"}</button>
          <button className="btn-primary" onClick={save} disabled={saving || !form.name}>{saving ? "Saving..." : editing ? "Save changes" : "Add customer"}</button></>}>
        <fieldset className="min-w-0 space-y-3" disabled={saving} onChangeCapture={()=>setSaveError("")}>
          {!editing&&<p className="text-xs text-slate-500">Unfinished new customer details stay in this open session only. Signing out or refreshing clears them.</p>}
          <label className="flex gap-2 items-start text-sm"><input type="checkbox" checked={!!form.whatsapp_opt_in} onChange={e=>setForm({...form,whatsapp_opt_in:e.target.checked})}/> Customer has agreed to receive service updates and reminders on WhatsApp. Uncheck if they opt out.</label><div><label htmlFor="customer-name" className="label">Name *</label><input id="customer-name" className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div><label className="label">Email</label><input className="input" type="email" aria-label="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div><label className="label">Phone</label><input className="input" type="tel" aria-label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          <div><label className="label">Address</label><input className="input" aria-label="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
          <div><label className="label">Notes</label><textarea className="input" rows={3} aria-label="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
        </fieldset>
      </Modal>}

      {canManage && <Confirm open={!!delTarget} onClose={() => setDelTarget(null)} onConfirm={confirmDelete} loading={deleting}
        title="Delete customer?" message={`Delete "${delTarget?.name}" only if no related jobs, quotes or invoices exist.`} />}
    </div>
  );
}
