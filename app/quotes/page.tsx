"use client";
import {whatsappLink} from "@/lib/whatsapp";
import {useCopy} from "@/components/pilot/Language";
import {insertFinancialRecord, FinancialSaveError} from "@/lib/financial-record";
import {lineSubtotal,taxOn,plusTax,validAmount} from "@/lib/record-amounts";
import { useEffect, useState, useRef, useMemo } from "react";
import {useWorkspace} from "@/lib/use-workspace";
import Link from "next/link";
import {useRouter} from "next/navigation";
import { Modal } from "@/components/ui/Modal";
import {useRecordDraft} from "@/components/RecordDrafts";
import { Confirm } from "@/components/ui/Confirm";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { LineItemsEditor } from "@/components/jobs/LineItemsEditor";
import { printDocument } from "@/lib/print-document";
import { money, formatDate } from "@/lib/utils";
import { FileText, Plus, Pencil, Trash2 } from "lucide-react";
import type { Quote, Customer, LineItem } from "@/lib/types";
import { useBusinessCurrency, useBusinessTax, useBusinessRole } from "@/lib/business-context";

const empty = { customer_id: "", quote_number: "", line_items: [] as LineItem[], tax: 0, status: "draft", notes: "", valid_until: "" };

export default function QuotesPage() {
  const tr=useCopy();
  const {db:supabase,workspace}=useWorkspace();
  const router=useRouter();
  const { push } = useToast();
  const currency = useBusinessCurrency();
  const role = useBusinessRole();
  const taxSettings = useBusinessTax();
  const [loading, setLoading] = useState(true);
  const [loadError,setLoadError]=useState("");
  const scope=workspace?`${workspace.userId}:${workspace.id}:${role}`:"";
  const liveScope=useRef(scope);liveScope.current=scope;
  const requestSequence=useRef(0),saveLock=useRef(false);
  const [recordFilter,setRecordFilter]=useState<string|null>(null);
  useEffect(()=>{setRecordFilter(new URLSearchParams(window.location.search).get("quote")||"")},[]);
  const [items, setItems] = useState<Quote[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const customerById=useMemo(()=>new Map(customers.map(c=>[c.id,c])),[customers]);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Quote | null>(null);
  const [form, setForm] = useState<any>(empty);
  const draft=useRecordDraft("quote",modal&&!editing,form);
  const [saveError,setSaveError]=useState("");
  const [saving, setSaving] = useState(false);
  const [delTarget, setDelTarget] = useState<Quote | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function load() {
    if(!workspace||liveScope.current!==scope)return;
    const sequence=++requestSequence.current;
    setLoading(true);setLoadError("");
    const [q, c] = await Promise.all([
      (recordFilter?supabase.from("quotes").select("*").eq("business_id",workspace.id).eq("id",recordFilter):supabase.from("quotes").select("*").eq("business_id",workspace.id)).order("created_at", { ascending: false }),
      supabase.from("customers").select("id,user_id,business_id,name,email,phone,whatsapp_opt_in,created_at").eq("business_id",workspace.id).order("name"),
    ]);
    if(sequence!==requestSequence.current||liveScope.current!==scope)return;
    if(q.error||c.error){setLoadError("Unable to load quotes. Please retry.");setLoading(false);return;}
    setItems(q.data || []);
    setCustomers(c.data || []);
    setLoading(false);
  }
  useEffect(() => {setItems([]);setCustomers([]);setModal(false);setEditing(null);setDelTarget(null);setLoading(true);if(workspace && recordFilter!==null)void load();return()=>{requestSequence.current++};}, [scope,recordFilter]);
  useEffect(()=>{if(!loading&&customers.length&&new URLSearchParams(window.location.search).get("new")==="1"&&!modal)openNew()},[loading,customers.length]);

  useEffect(()=>{const create=()=>{if(["owner","admin","manager"].includes(role)&&customers.length>0)openNew();else push("Add a customer or check your workspace permissions first.","error")};window.addEventListener("fh-create-record",create);return()=>window.removeEventListener("fh-create-record",create)},[role,customers,push]);
  function openNew() {
    if(saveLock.current)return;
    setEditing(null);
    setForm(draft.restore({ ...empty, createId: crypto.randomUUID(), fixedTax: false, quote_number: "Q-"+crypto.randomUUID().slice(0,8).toUpperCase(), customer_id: customers[0]?.id || "", line_items: [{ description: "", qty: 1, rate: 0 }] }));
    setSaveError("");setModal(true);
  }
  function openEdit(q: Quote) {
    setEditing(q);
    setForm({ ...empty, ...q, customer_id: q.customer_id, line_items: q.line_items || [] });
    setSaveError("");setModal(true);
  }

  function subtotal() { return lineSubtotal(form.line_items || []); }
  function total() { return plusTax(subtotal(),Number(form.tax || 0)); }

  const defaultTax = taxOn(subtotal(), Number(taxSettings.rate));
  const fixedTax = form.fixedTax ?? (Number(form.tax) !== defaultTax);
  const previewTotal = total();
  function closeForm() { if(!saveLock.current)setModal(false); }

  async function save() {
    if(saveLock.current)return;
    setSaveError("");
    if(!workspace||liveScope.current!==scope){setSaveError("Workspace changed. Reopen this form.");return;}
    if(!["owner","admin","manager"].includes(workspace.role)){setSaveError("You don't have permission to save a quote.");return;}
    if(!customerById.has(form.customer_id)){setSaveError("Select an available customer.");return;}
    if (!String(form.quote_number || "").trim()) { setSaveError("Enter a quote number."); return; }
    const lineItems = (form.line_items || []) as LineItem[];
    if (lineItems.length === 0 || lineItems.some((item) =>
      !String(item.description || "").trim() ||
      !Number.isFinite(Number(item.qty)) || Number(item.qty) <= 0 ||
      !Number.isFinite(Number(item.rate)) || Number(item.rate) < 0
    )) {
      setSaveError("Add valid quote line items with a description, quantity above zero and a non-negative rate.");
      return;
    }
    const taxAmount = form.tax===""?0:Number(form.tax);
    if (!Number.isFinite(taxAmount) || taxAmount < 0) {
      setSaveError("Tax must be a non-negative amount.");
      return;
    }
    const calculatedSubtotal = lineSubtotal(lineItems);
    if(!validAmount(taxAmount)){setSaveError("Use no more than two decimal places for tax.");return;}
    if(!Number.isFinite(plusTax(calculatedSubtotal,taxAmount))){setSaveError("Check the size and precision of your line items.");return;}
    saveLock.current=true;setSaving(true);
    try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user||user.id!==workspace.userId||liveScope.current!==scope) { setSaveError("Session or workspace changed. Reopen the record.");return; }
    const payload = {
      customer_id:form.customer_id,quote_number:String(form.quote_number).trim(),status:form.status,notes:form.notes||null,
      line_items: lineItems,
      subtotal: calculatedSubtotal,
      total: plusTax(calculatedSubtotal,taxAmount),
      tax: taxAmount,
      valid_until: form.valid_until || null,
    };
    if (editing) {
      let query=supabase.from("quotes").update(payload).eq("business_id",workspace.id).eq("id",editing.id).eq("status",editing.status)
         .eq("customer_id",editing.customer_id).eq("subtotal",editing.subtotal).eq("total",editing.total).eq("tax",editing.tax);
       for(const [field,previous] of Object.entries({quote_number:editing.quote_number,valid_until:editing.valid_until,notes:editing.notes,line_items:editing.line_items==null?null:JSON.stringify(editing.line_items)})){
         query=previous==null?query.is(field,null):query.eq(field,previous);
       }
       const {data,error}=await query.select("id").maybeSingle();
      if(liveScope.current!==scope)return;
      if (error||!data) setSaveError("Could not confirm the update. Refresh the quote and review its latest details before retrying.");
      else { setItems((p) => p.map((x) => (x.id === editing.id ? { ...x, ...payload } : x))); push("Quote updated"); setModal(false); }
    } else {
      const data = await insertFinancialRecord(supabase, "quotes", {
        ...payload, id: form.createId, user_id: user.id, business_id: workspace.id,
      });
      if(liveScope.current!==scope)return;
      setItems((p) => [data, ...p.filter(row => row.id !== data.id)]);
      draft.clear();push("Quote created");setModal(false);
    }
    }catch(error){
      if(liveScope.current===scope)setSaveError(error instanceof FinancialSaveError ? error.message : "Could not confirm the save. Check your records before retrying.");
    }
    finally{saveLock.current=false;setSaving(false);}
  }

  const [converting,setConverting]=useState<string|null>(null);
  async function convertToInvoice(q: Quote) {
    if(!workspace||q.business_id!==workspace.id||converting||q.status!=="accepted")return;
    setConverting(q.id);
    try{
      const r=await supabase.rpc("convert_accepted_quote",{p_business:workspace.id,p_quote:q.id});
      if(r.error||!r.data)throw Error(r.error?.message||"Invoice unavailable");
      push("Review the invoice before issuing it.");
      router.push("/invoices?invoice="+encodeURIComponent(String(r.data)));
    }catch(e){push(e instanceof Error?e.message:"Conversion failed","error")}finally{setConverting(null)}
  }
  async function createJob(q:Quote){
    if(!workspace||q.business_id!==workspace.id||converting||q.status!=="accepted")return;
    if(q.job_id){router.push("/jobs?job="+encodeURIComponent(q.job_id));return;}
    if(!window.confirm("Create an unscheduled job using this accepted quotation? Review the job before assigning staff."))return;
    setConverting(q.id);
    try{const r=await supabase.rpc("quote_to_job",{p_business:workspace.id,p_quote:q.id});if(r.error||!r.data)throw Error(r.error?.message||"Job unavailable");push("Review and schedule the linked job.");router.push("/jobs?job="+encodeURIComponent(String(r.data)));}
    catch(e){push(e instanceof Error?e.message:"Job conversion failed","error")}finally{setConverting(null)}
  }
  function revise(q:Quote){
    setEditing(null);
    setForm({...empty,createId:crypto.randomUUID(),customer_id:q.customer_id,quote_number:"Q-"+crypto.randomUUID().slice(0,8).toUpperCase(),line_items:q.line_items.map(x=>({...x})),tax:q.tax,notes:q.notes||"",valid_until:"",status:"draft"});
    setSaveError("");setModal(true);
  }

  function emailQuote(q: Quote) {
    const customer = customerById.get(q.customer_id);
    if (!customer?.email) { push("Customer has no email on file", "error"); return; }
    const body = ["Quotation " + q.quote_number, ...q.line_items.map(x => x.description + " × " + x.qty + " @ " + money(x.rate, currency)), "Total: " + money(q.total, currency), "Valid until: " + formatDate(q.valid_until), q.notes || ""].join("\n");
    window.location.href = "mailto:" + encodeURIComponent(customer.email) + "?subject=" + encodeURIComponent("Quotation " + q.quote_number) + "&body=" + encodeURIComponent(body);
  }

  async function confirmDelete() {
    if(!delTarget||!workspace||!["owner","admin","manager"].includes(workspace.role)||deleting||liveScope.current!==scope)return;
    setDeleting(true);
    let query=supabase.from("quotes").delete().eq("business_id",workspace.id).eq("id",delTarget.id).eq("status",delTarget.status).neq("status","accepted").eq("customer_id",delTarget.customer_id).eq("subtotal",delTarget.subtotal).eq("total",delTarget.total).eq("tax",delTarget.tax);
    for(const [field,previous] of Object.entries({quote_number:delTarget.quote_number,valid_until:delTarget.valid_until,notes:delTarget.notes,line_items:delTarget.line_items==null?null:JSON.stringify(delTarget.line_items)}))query=previous==null?query.is(field,null):query.eq(field,previous);
    const {data,error}=await query.select("id").maybeSingle();
    if(liveScope.current!==scope){setDeleting(false);return;}
    if(error||!data)push(error?.message||"Record changed or access unavailable. Refresh and try again.","error");
    else { setItems((p) => p.filter((x) => x.id !== delTarget.id)); push("Quote deleted"); }
    setDeleting(false);
    setDelTarget(null);
  }

  if (role === "loading") {
    return <div className="card h-40 animate-pulse" />;
  }

  if (role === "employee") {
    return (
      <div className="card p-6">
        <h1 className="text-xl font-semibold">Access restricted</h1>
        <p className="text-sm text-slate-500 mt-2">Only a business owner, admin or manager can access financial records.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Quotes</h1>
          <p className="text-sm text-slate-500 mt-1">Professional quotations for your clients.</p>
        </div>
        <button className="btn-primary self-start sm:self-auto" onClick={openNew} disabled={customers.length === 0}>
          <Plus className="h-4 w-4" /> New quote
        </button>
      </div>

      {recordFilter&&<button className="btn-secondary" onClick={()=>setRecordFilter("")}>Show all quotations</button>}
      {!loading&&!customers.length&&<div className="card p-4 text-sm">Add a customer before creating a quote. <Link href="/customers?new=1" className="underline text-blue-600">Add customer</Link></div>}
      {loadError ? (<div className="card space-y-3" role="alert"><p>{loadError}</p><button className="btn-secondary" onClick={()=>void load()}>Retry</button></div>) : loading ? (
        <div className="space-y-2">{[...Array(3)].map((_, i) => <div key={i} className="card h-20 animate-pulse" />)}</div>
      ) : items.length === 0 ? (
        <div className="card">
          <EmptyState icon={<FileText className="h-6 w-6" />} title="No quotes yet" description="Generate a quote to send to your customers."
            action={<button className="btn-primary" onClick={openNew} disabled={customers.length === 0}><Plus className="h-4 w-4" /> New quote</button>} />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <ul className="divide-y divide-slate-100">
            {items.map((q) => {
              const c = customerById.get(q.customer_id);
              const share=c&&whatsappLink(c.phone,!!c.whatsapp_opt_in,tr("Beta example")+" · "+tr("Quote")+" "+q.quote_number+" · "+money(q.total,currency)+(q.valid_until?" · "+tr("Valid until")+" "+formatDate(q.valid_until):""));
              return (
                <li key={q.id} className="p-4 flex flex-wrap items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="min-w-0 [overflow-wrap:anywhere] font-mono text-xs bg-slate-100 px-2 py-0.5 rounded">{q.quote_number}</span>
                      <StatusBadge status={q.status} />
                    </div>
                    <p className="font-medium mt-1 truncate">{c?.name || "—"}</p>
                    <p className="text-xs text-slate-500">Total: {money(q.total, currency)} · Valid until {formatDate(q.valid_until)}</p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <button className="btn-secondary" onClick={async () => { const popup = window.open("", "_blank", "width=850,height=900"); if (!popup) { push("Allow popups to print this document", "error"); return; } popup.opener=null; const { data } = await supabase.from("businesses").select("name,email,phone,address,logo_url,bank_details").eq("id", q.business_id).maybeSingle(); if (!data) { popup.close(); push("Business details unavailable", "error"); return; } if (!printDocument({title:"Quotation", reference:q.quote_number || "", customer:c?.name || "", business:data.name, logo:data.logo_url||undefined, bankDetails:data.bank_details||undefined, contact:[data.email,data.phone].filter(Boolean).join(" · "), address:data.address || undefined, dueDate:q.valid_until || undefined, currency, items:q.line_items, subtotal:q.subtotal, tax:q.tax, total:q.total, notes:q.notes || undefined },popup)) push("Allow popups to print this document", "error"); }}>Print / PDF</button><button className="btn-secondary" onClick={async()=>{try{const {data,error}=await supabase.from("businesses").select("name,email,phone,address,logo_url,bank_details").eq("id",q.business_id).single();if(error||!data)throw Error("Business details unavailable");const {downloadDocumentPDF}=await import("@/lib/download-pdf");await downloadDocumentPDF({title:"Quotation",reference:q.quote_number||"",business:data.name,customer:c?.name||"",currency,contact:[data.email,data.phone].filter(Boolean).join(" · "),address:data.address||undefined,logo:data.logo_url||undefined,bankDetails:data.bank_details||undefined,items:q.line_items,subtotal:q.subtotal,tax:q.tax,total:q.total,notes:q.notes||undefined,dueDate:q.valid_until||undefined});push("PDF generated")}catch(e){push(e instanceof Error?e.message:"PDF download failed","error")}}}>Download PDF</button>
                    {share&&<a className="btn-secondary" target="_blank" rel="noopener noreferrer" href={share}>{tr("WhatsApp quote")}</a>}
                      <button className="btn-secondary" onClick={() => emailQuote(q)}>Email</button>
                    {q.status==="accepted"&&<><button className="btn-primary" disabled={!!converting} onClick={()=>createJob(q)}>{converting===q.id?"Preparing…":q.job_id?"Open linked job":"Create job"}</button>{!q.job_id&&<button className="btn-secondary" disabled={!!converting} onClick={()=>convertToInvoice(q)}>Review invoice directly</button>}</>}
                    {q.status==="accepted"?<button className="btn-secondary" onClick={()=>revise(q)}>New revision</button>:<button aria-label="Edit quote" className="min-h-11 min-w-11 grid place-items-center rounded hover:bg-slate-100" onClick={() => openEdit(q)}><Pencil className="h-3.5 w-3.5" /></button>}
                    {q.status!=="accepted"&&<button aria-label="Delete quote" className="p-1.5 rounded hover:bg-red-50 text-red-600" onClick={() => setDelTarget(q)}><Trash2 className="h-3.5 w-3.5" /></button>}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <Modal error={saveError} open={modal} onClose={closeForm} title={editing ? "Edit quote" : "New quote"}
        footer={<><button className="btn-secondary" onClick={closeForm} disabled={saving}>{editing?"Cancel":"Keep draft"}</button>
          <button className="btn-primary fh-save-record" onClick={save} disabled={saving}>{saving ? "Saving..." : "Save quote"}</button></>}>
        <fieldset disabled={saving} className="min-w-0 space-y-3" onChangeCapture={()=>setSaveError("")}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label className="label">Quote #</label><input className="input" aria-label="Quote number" value={form.quote_number} onChange={(e) => setForm({ ...form, quote_number: e.target.value })} /></div>
            <div><label className="label">Status</label>
              <select className="input" aria-label="Quote status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {["draft", "sent", "accepted", "declined"].map((s) => <option key={s} value={s}>{s}</option>)}
              </select></div>
          </div>
          <div><label className="label">Customer *</label>
            <select className="input" aria-label="Customer" value={form.customer_id} onChange={(e) => setForm({ ...form, customer_id: e.target.value })}>
              <option value="">Select customer</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select></div>
          <div><label className="label">Line items</label>
            <LineItemsEditor items={form.line_items || []} onChange={(v) => {
              const tax = taxOn(lineSubtotal(v), Number(taxSettings.rate));
              setForm({ ...form, line_items: v, fixedTax, tax: fixedTax ? form.tax : Number.isFinite(tax) ? tax : "" });
            }} /></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label className="label">{taxSettings.label} amount ({currency})</label><input className="input" aria-label="Tax amount" type="number" inputMode="decimal" min="0" step="0.01" value={form.tax} onChange={(e) => setForm({ ...form, fixedTax: true, tax: e.target.value })} />
              {fixedTax && <button type="button" className="min-h-11 text-sm text-brand-600 underline" disabled={!Number.isFinite(defaultTax)} onClick={() => setForm({...form, fixedTax: false, tax: defaultTax})}>Use default tax ({taxSettings.rate}%)</button>}
            </div>
            <div><label className="label">Valid until</label><input className="input" aria-label="Valid until" type="date" value={form.valid_until || ""} onChange={(e) => setForm({ ...form, valid_until: e.target.value })} /></div>
          </div>
          <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm space-y-1 [overflow-wrap:anywhere]">
            <div className="flex justify-between gap-2"><span>Total</span><strong>{Number.isFinite(previewTotal) ? money(previewTotal, currency) : "Check amounts"}</strong></div>
          </div>
          <div><label className="label">Notes</label><textarea className="input" aria-label="Notes" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          {!editing&&<button type="button" className="btn-ghost text-red-600" disabled={saving} onClick={()=>{draft.clear();setModal(false)}}>Discard draft</button>}
        </fieldset>
      </Modal>

      <Confirm open={!!delTarget} onClose={() => setDelTarget(null)} onConfirm={confirmDelete} loading={deleting}
        title="Delete quote?" message="This quote will be permanently deleted." />
    </div>
  );
}
