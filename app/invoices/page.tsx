"use client";
import {useCopy} from "@/components/pilot/Language";
import {calendarDate, insertFinancialRecord, FinancialSaveError} from "@/lib/financial-record";
import {lineSubtotal,taxOn,plusTax,validAmount} from "@/lib/record-amounts";
import { useEffect, useState, useRef, useMemo } from "react";
import {useWorkspace} from "@/lib/use-workspace";
import Link from "next/link";
import {whatsappLink} from "@/lib/whatsapp";
import { Modal } from "@/components/ui/Modal";
import {useRecordDraft} from "@/components/RecordDrafts";
import { Confirm } from "@/components/ui/Confirm";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { LineItemsEditor } from "@/components/jobs/LineItemsEditor";
import { printDocument } from "@/lib/print-document";
import { money, formatDate } from "@/lib/utils";
import { Receipt, Plus, Pencil, Trash2, Bell, CheckCircle2 } from "lucide-react";
import type { Invoice, Customer, LineItem } from "@/lib/types";
import { useBusinessCurrency, useBusinessTax, useBusinessRole } from "@/lib/business-context";

type ReviewedInvoice=Invoice & {stored_status: string};
const empty = { customer_id: "", invoice_number: "", line_items: [] as LineItem[], tax: 0, amount_paid: 0, status: "unpaid", due_date: "" };

function invoiceStatus(total: number, amountPaid: number, dueDate?: string | null) {
  if (total > 0 && amountPaid >= total) return "paid";
  if (amountPaid > 0) return "partial";
  const todayKey = calendarDate();
  return dueDate && dueDate < todayKey ? "overdue" : "unpaid";
}

export default function InvoicesPage() {
  const tr=useCopy();
  const { push } = useToast();
  const currency = useBusinessCurrency();
  const role = useBusinessRole();
  const {db:supabase,workspace}=useWorkspace();
  const [view,setView]=useState("all"),[customerFilter,setCustomerFilter]=useState(""),[invoiceFilter,setInvoiceFilter]=useState<string|null>(null);
  useEffect(()=>{const q=new URLSearchParams(window.location.search);const v=q.get("view");setView(["outstanding","received","overdue","draft"].includes(v||"")?v!:"all");setCustomerFilter(q.get("customer")||"");setInvoiceFilter(q.get("invoice")||"")},[]);
  const taxSettings = useBusinessTax();
  const [loading, setLoading] = useState(true);
  const [loadError,setLoadError]=useState("");
  const scope=workspace?`${workspace.userId}:${workspace.id}:${role}`:"";
  const liveScope=useRef(scope);liveScope.current=scope;
  const requestSequence=useRef(0),saveLock=useRef(false);
  const [customerError,setCustomerError]=useState("");
  const [items, setItems] = useState<ReviewedInvoice[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const customerById=useMemo(()=>new Map(customers.map(c=>[c.id,c])),[customers]);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Invoice | null>(null);
  const [form, setForm] = useState<any>(empty);
  const draft=useRecordDraft("invoice",modal&&!editing,form);
  const [saveError,setSaveError]=useState("");
  const [saving, setSaving] = useState(false);
  const [delTarget, setDelTarget] = useState<ReviewedInvoice | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function load() {
    if(!workspace||liveScope.current!==scope)return;
    const sequence=++requestSequence.current;
    setLoading(true);setLoadError("");
    const [i, c] = await Promise.all([
      (invoiceFilter?supabase.from("invoices").select("*").eq("business_id",workspace.id).eq("id",invoiceFilter):supabase.from("invoices").select("*").eq("business_id",workspace.id)).order("created_at", { ascending: false }),
      supabase.from("customers").select("id,user_id,business_id,name,email,phone,whatsapp_opt_in,created_at").eq("business_id",workspace.id).order("name"),
    ]);
    if(sequence!==requestSequence.current||liveScope.current!==scope)return;
    if(i.error){setLoadError("Unable to load invoices. Please retry.");setLoading(false);return;}
    setItems((i.data || []).map((invoice) => ({
      ...invoice,stored_status:invoice.status,
      status: ["draft","cancelled","void"].includes(invoice.status)?invoice.status:invoiceStatus(Number(invoice.total || 0), Number(invoice.amount_paid || 0), invoice.due_date),
    })));
    setCustomers(c.data || []);
    setCustomerError(c.error?.message || "");
    setLoading(false);
  }
  useEffect(() => {setItems([]);setCustomers([]);setModal(false);setEditing(null);setDelTarget(null);setLoading(true);if(workspace && invoiceFilter!==null)void load();return()=>{requestSequence.current++};}, [scope,invoiceFilter]);

  useEffect(()=>{if(!loading&&customers.length&&new URLSearchParams(window.location.search).get("new")==="1"&&!modal)openNew()},[loading,customers.length]);
  useEffect(()=>{const create=()=>{if(["owner","admin","manager"].includes(role)&&customers.length>0)openNew();else push("Add a customer or check your workspace permissions first.","error")};window.addEventListener("fh-create-record",create);return()=>window.removeEventListener("fh-create-record",create)},[role,customers,push]);
  function openNew() {
    if(saveLock.current)return; setSaveError("");
    setEditing(null);
    setForm(draft.restore({
      ...empty, createId: crypto.randomUUID(), fixedTax: false, invoice_number: "INV-"+crypto.randomUUID().slice(0,8).toUpperCase(),
      customer_id: customerFilter ? (customerById.has(customerFilter) ? customerFilter : "") : customers[0]?.id || "", line_items: [{ description: "", qty: 1, rate: 0 }],
      due_date: calendarDate(new Date(), 14),
    }));
    setModal(true);
  }
  function openEdit(i: Invoice) {
    setSaveError("");
    setEditing(i);
    setForm({ ...empty, ...i, customer_id: i.customer_id, line_items: i.line_items || [] });
    setModal(true);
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
    if(!["owner","admin","manager"].includes(workspace.role)){setSaveError("You don't have permission to save this record.");return;}
    if(editing&&["void","cancelled"].includes(editing.status)){setSaveError("Cancelled or void invoices cannot be edited.");return;}
    if (!customerById.has(form.customer_id)) { setSaveError(customerError?"Customers could not load. Close and retry.":customers.length?"Select an available customer.":"Create a customer before saving an invoice."); return; }
    if (!String(form.invoice_number || "").trim()) { setSaveError("Enter an invoice number."); return; }
    const lineItems = (form.line_items || []) as LineItem[];
    if (lineItems.length === 0 || lineItems.some((item) =>
      !String(item.description || "").trim() ||
      !Number.isFinite(Number(item.qty)) || Number(item.qty) <= 0 ||
      !Number.isFinite(Number(item.rate)) || Number(item.rate) < 0
    )) {
      setSaveError("Add valid invoice line items with a description, quantity above zero and a non-negative rate.");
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
    const calculatedTotal = plusTax(calculatedSubtotal,taxAmount);
    const amountPaid = Number(form.amount_paid);
    if(!validAmount(amountPaid)){setSaveError("Enter a non-negative payment with at most two decimal places.");return;}
    if (amountPaid > calculatedTotal) {
      setSaveError("Amount paid must be between zero and the invoice total.");
      return;
    }

    saveLock.current=true;setSaving(true);
    try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user||user.id!==workspace.userId||liveScope.current!==scope) { setSaveError("Session or workspace changed. Reopen the record.");return; }
    const dueDate = form.due_date || null;
    const status = editing?.status==="draft"?"draft":invoiceStatus(calculatedTotal, amountPaid, dueDate);
    if(status==="draft"&&amountPaid!==0){setSaveError("Issue the draft before recording payment.");setSaving(false);return;}
    const paidAt = status === "paid" ? (editing?.paid_at || form.paymentTime || new Date().toISOString()) : null;
    if(!editing && paidAt !== form.paymentTime) setForm({ ...form, paymentTime: paidAt });
    const payload = {
      customer_id: form.customer_id,
      invoice_number: String(form.invoice_number).trim(),
      line_items: lineItems,
      subtotal: calculatedSubtotal,
      total: calculatedTotal,
      tax: taxAmount,
      amount_paid: amountPaid,
      status,
      due_date: dueDate,
      paid_at: paidAt,
    };
    if (editing) {
      let query=supabase.from("invoices").update(payload).eq("business_id",workspace.id).eq("id",editing.id).eq("total",editing.total).eq("amount_paid",editing.amount_paid)
         .eq("customer_id",editing.customer_id).eq("subtotal",editing.subtotal).eq("tax",editing.tax);
       // Equal totals do not mean equal documents: another manager may have changed the terms or lines.
       for(const [field,previous] of Object.entries({invoice_number:editing.invoice_number,due_date:editing.due_date,paid_at:editing.paid_at,line_items:editing.line_items==null?null:JSON.stringify(editing.line_items)})){
         query=previous==null?query.is(field,null):query.eq(field,previous);
       }
      query=editing.status==="draft"?query.eq("status","draft"):query.in("status",["unpaid","overdue","partial","paid"]);
      const {data,error}=await query.select("id").maybeSingle();
      if(liveScope.current!==scope)return;
      if (error||!data) setSaveError("Could not confirm the update. Refresh the invoice and review its latest details before retrying.");
      else { setItems((p) => p.map((x) => (x.id === editing.id ? { ...x, ...payload,stored_status:payload.status } : x))); push("Invoice updated"); setModal(false); }
    } else {
      const data = await insertFinancialRecord(supabase, "invoices", {
        ...payload, id: form.createId, user_id: user.id, business_id: workspace.id,
      });
      if(liveScope.current!==scope)return;
      setItems((p) => [{...data,stored_status:data.status}, ...p.filter(row => row.id !== data.id)]);
      draft.clear();push("Invoice created");setModal(false);
    }
    }catch(error){
      if(liveScope.current===scope)setSaveError(error instanceof FinancialSaveError ? error.message : "Could not confirm the save. Check your records before retrying.");
    }
    finally{saveLock.current=false;setSaving(false);}
  }

  async function markPaid(i: ReviewedInvoice) {
    if(!workspace||!["owner","admin","manager"].includes(workspace.role)||i.business_id!==workspace.id||liveScope.current!==scope)return;
    const paidAt = new Date().toISOString();
    let query=supabase.from("invoices").update({status:"paid",amount_paid:i.total,paid_at:paidAt}).eq("business_id",workspace.id).eq("id",i.id).eq("total",i.total).eq("amount_paid",i.amount_paid).eq("status",i.stored_status).in("status",["unpaid","overdue","partial"]).eq("customer_id",i.customer_id).eq("subtotal",i.subtotal).eq("tax",i.tax);
    for(const [field,previous] of Object.entries({invoice_number:i.invoice_number,due_date:i.due_date,paid_at:i.paid_at,line_items:i.line_items==null?null:JSON.stringify(i.line_items)}))query=previous==null?query.is(field,null):query.eq(field,previous);
    const {data,error}=await query.select("id").maybeSingle();
    if(liveScope.current!==scope)return;
    if(error||!data){push(error?.message||"Invoice changed or access unavailable. Refresh and try again.","error");await load();return;}
    setItems(p=>p.map(x=>x.id===i.id?{...x,status:"paid",stored_status:"paid",amount_paid:i.total,paid_at:paidAt}:x));push("Marked as paid");
  }

  function reminder(i: Invoice) {
    const c = customerById.get(i.customer_id);
    const subject = encodeURIComponent(`Payment reminder: ${i.invoice_number}`);
    const body = encodeURIComponent(
      `Hi ${c?.name || "there"},\n\nThis is a friendly reminder that invoice ${i.invoice_number} for ${money(Math.max(0,Number(i.total)-Number(i.amount_paid||0)), currency)} remains outstanding, with a due date of ${formatDate(i.due_date)}.\n\nPlease let us know if you have any questions.\n\nThank you!`
    );
    if (c?.email) window.location.href = `mailto:${c.email}?subject=${subject}&body=${body}`;
    else push("Customer has no email on file", "error");
  }

  async function confirmDelete() {
    if(!delTarget||!workspace||!["owner","admin","manager"].includes(workspace.role)||deleting||liveScope.current!==scope)return;
    setDeleting(true);
    let query=supabase.from("invoices").delete().eq("business_id",workspace.id).eq("id",delTarget.id).eq("total",delTarget.total).eq("amount_paid",delTarget.amount_paid).eq("status",delTarget.stored_status).eq("customer_id",delTarget.customer_id).eq("subtotal",delTarget.subtotal).eq("tax",delTarget.tax);
    for(const [field,previous] of Object.entries({invoice_number:delTarget.invoice_number,due_date:delTarget.due_date,paid_at:delTarget.paid_at,line_items:delTarget.line_items==null?null:JSON.stringify(delTarget.line_items)}))query=previous==null?query.is(field,null):query.eq(field,previous);
    const {data,error}=await query.select("id").maybeSingle();
    if(liveScope.current!==scope){setDeleting(false);return;}
    if(error||!data)push(error?.message||"Record changed or access unavailable. Refresh and try again.","error");
    else { setItems((p) => p.filter((x) => x.id !== delTarget.id)); push("Invoice deleted"); }
    setDeleting(false);
    setDelTarget(null);
  }

  const today = calendarDate();
  const visible=items.filter(i=>(!customerFilter||i.customer_id===customerFilter)&&(!invoiceFilter||i.id===invoiceFilter)&&(view==="all"||(view==="draft"?i.status==="draft":!["draft","void","cancelled"].includes(i.status)&&(view==="received"?Number(i.amount_paid)>0:view==="overdue"?Number(i.total)>Number(i.amount_paid)&&!!i.due_date&&i.due_date<today:Number(i.total)>Number(i.amount_paid)))));
  async function issueDraft(i:Invoice){if(!workspace||!["owner","admin","manager"].includes(workspace.role)||i.business_id!==workspace.id||liveScope.current!==scope)return;if(!window.confirm("Issue this reviewed invoice? This records an outstanding balance but does not send a message."))return;const status=invoiceStatus(Number(i.total),0,i.due_date);let query=supabase.from("invoices").update({status}).eq("business_id",workspace.id).eq("id",i.id).eq("total",i.total).eq("amount_paid",0).eq("status","draft").eq("customer_id",i.customer_id).eq("subtotal",i.subtotal).eq("tax",i.tax);for(const [field,previous] of Object.entries({invoice_number:i.invoice_number,due_date:i.due_date,line_items:i.line_items==null?null:JSON.stringify(i.line_items)}))query=previous==null?query.is(field,null):query.eq(field,previous);const r=await query.select("id").maybeSingle();if(liveScope.current!==scope)return;if(r.error||!r.data)push(r.error?.message||"Draft changed; refresh","error");else{push("Invoice issued");await load()}}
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
          <h1 className="text-2xl font-bold tracking-tight">Invoices</h1>
          <p className="text-sm text-slate-500 mt-1">Send bills, track payments, remind.</p>
        </div>
        <button className="btn-primary self-start sm:self-auto" onClick={openNew} disabled={loading}>
          <Plus className="h-4 w-4" /> New invoice
        </button>
      </div>

      <div className="flex flex-wrap gap-2" aria-label="Invoice filters">{[["all","All"],["outstanding","Outstanding"],["received","With payments"],["overdue","Overdue"],["draft","Drafts"]].map(([id,label])=><button type="button" key={id} aria-pressed={view===id} className={view===id?"btn-primary":"btn-secondary"} onClick={()=>setView(id)}>{label}</button>)}{(customerFilter||invoiceFilter)&&<button className="btn-secondary" onClick={()=>{setCustomerFilter("");setInvoiceFilter("");}}>Clear record filter</button>}</div>{view==="received"&&<p className="text-sm text-slate-500">Invoices with recorded payments, including partial payments. <Link href="/finance#payment-history" className="underline">Payment adjustment history (Pro)</Link></p>}
      {customerError && <div role="alert" className="card p-4 space-y-2"><p>Customers could not be loaded: {customerError}</p><button className="btn-secondary" onClick={load}>Retry</button></div>}
      {loadError ? (<div className="card space-y-3" role="alert"><p>{loadError}</p><button className="btn-secondary" onClick={()=>void load()}>Retry</button></div>) : loading ? (
        <div className="space-y-2">{[...Array(3)].map((_, i) => <div key={i} className="card h-20 animate-pulse" />)}</div>
      ) : visible.length === 0 ? (
        <div className="card">
          <EmptyState icon={<Receipt className="h-6 w-6" />} title="No matching invoices" description="Change the filter or create a new invoice."
            action={<button className="btn-primary" onClick={openNew} disabled={loading}><Plus className="h-4 w-4" /> New invoice</button>} />
        </div>
      ) : (
        <div>
          <ul className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {visible.map((i) => {
              const c = customerById.get(i.customer_id);
              const balance=Math.max(0,Math.round(Number(i.total)*100)-Math.round(Number(i.amount_paid||0)*100))/100;
              const summary=c&&!["draft","void","cancelled"].includes(i.status)&&whatsappLink(c.phone,!!c.whatsapp_opt_in,[
                tr("Beta example"), tr("Invoice")+" "+i.invoice_number,
                tr("Total")+" "+money(i.total,currency),tr("Paid")+" "+money(i.amount_paid,currency),
                tr("Balance")+" "+money(balance,currency),
                ...(balance>0&&i.due_date?[tr("Due")+" "+formatDate(i.due_date)]:[])
              ].join("\n"));
              return (
                <li key={i.id} className="card p-4 sm:p-5">
                  <div className="flex flex-col gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="min-w-0 [overflow-wrap:anywhere] font-mono text-xs bg-slate-100 px-2 py-0.5 rounded">{i.invoice_number}</span>
                        <StatusBadge status={i.status} />
                        {i.status==="partial" && i.due_date && i.due_date<today && <StatusBadge status="overdue" />}
                      </div>
                      <p className="font-semibold mt-3 break-words">{c?.name || "—"}</p>
                      <p className="text-sm text-slate-500 mt-1">Due {formatDate(i.due_date)}</p>
                      <dl className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-xl bg-slate-50 p-3">
                        <div><dt className="text-xs text-slate-500">Total</dt><dd className="font-semibold break-words">{money(i.total,currency)}</dd></div>
                        <div><dt className="text-xs text-slate-500">Paid</dt><dd className="font-semibold break-words">{money(i.amount_paid,currency)}</dd></div>
                        <div className="col-span-2 sm:col-span-1"><dt className="text-xs text-slate-500">Balance</dt><dd className="font-semibold break-words">{money(Math.max(0,Number(i.total)-Number(i.amount_paid||0)),currency)}</dd></div>
                      </dl>
                    </div>
                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 border-t border-slate-200 pt-4">
                      <button className="btn-secondary" onClick={async () => { const popup = window.open("", "_blank", "width=850,height=900"); if (!popup) { push("Allow popups to print this document", "error"); return; } popup.opener=null; const { data } = await supabase.from("businesses").select("name,email,phone,address,logo_url,bank_details").eq("id", i.business_id).maybeSingle(); if (!data) { popup.close(); push("Business details unavailable", "error"); return; } if (!printDocument({title:"Invoice", reference:i.invoice_number || "", customer:c?.name || "", business:data.name, logo:data.logo_url||undefined, bankDetails:data.bank_details||undefined, contact:[data.email,data.phone].filter(Boolean).join(" · "), address:data.address || undefined, dueDate:i.due_date || undefined, currency, items:i.line_items, subtotal:i.subtotal, tax:i.tax, total:i.total, paid:i.amount_paid },popup)) push("Allow popups to print this document", "error"); }}>Print / PDF</button><button className="btn-secondary" onClick={async()=>{try{const {data,error}=await supabase.from("businesses").select("name,email,phone,address,logo_url,bank_details").eq("id",i.business_id).single();if(error||!data)throw Error("Business details unavailable");const {downloadDocumentPDF}=await import("@/lib/download-pdf");await downloadDocumentPDF({title:"Invoice",reference:i.invoice_number||"",business:data.name,customer:c?.name||"",currency,contact:[data.email,data.phone].filter(Boolean).join(" · "),address:data.address||undefined,logo:data.logo_url||undefined,bankDetails:data.bank_details||undefined,items:i.line_items,subtotal:i.subtotal,tax:i.tax,total:i.total,paid:i.amount_paid,dueDate:i.due_date||undefined});push("PDF generated")}catch(e){push(e instanceof Error?e.message:"PDF download failed","error")}}}>Download PDF</button>
                      {summary&&<a className="btn-secondary text-xs" href={summary} target="_blank" rel="noopener noreferrer">{tr("WhatsApp invoice")}</a>}
                      {i.status==="draft"&&<button className="btn-primary" onClick={()=>issueDraft(i)}>Issue reviewed draft</button>}{!["paid","draft","void","cancelled"].includes(i.status) && (
                        <>
                          {c&&whatsappLink(c.phone,!!c.whatsapp_opt_in,"Hello "+c.name+", a reminder that invoice "+i.invoice_number+" has an outstanding balance of "+money(Math.max(0,Number(i.total)-Number(i.amount_paid||0)),currency)+". Please contact us with any questions.")&&<a className="btn-secondary" target="_blank" rel="noopener noreferrer" href={whatsappLink(c.phone,!!c.whatsapp_opt_in,"Hello "+c.name+", a reminder that invoice "+i.invoice_number+" has an outstanding balance of "+money(Math.max(0,Number(i.total)-Number(i.amount_paid||0)),currency)+". Please contact us with any questions.")!}>WhatsApp reminder</a>}<button className="btn-secondary text-xs" onClick={() => reminder(i)}><Bell className="h-3.5 w-3.5" /> Remind</button>
                          <button className="btn-secondary text-xs text-emerald-700" onClick={() => { if(window.confirm("Record this invoice as fully paid? Only confirm if payment has actually been received.")) void markPaid(i); }}><CheckCircle2 className="h-3.5 w-3.5" /> Paid</button>
                        </>
                      )}
                      {!["void","cancelled"].includes(i.status)&&<button className="btn-secondary" onClick={() => openEdit(i)}><Pencil className="h-4 w-4" /> Edit</button>}
                      <button className="btn-secondary text-red-600" onClick={() => setDelTarget(i)}><Trash2 className="h-4 w-4" /> Delete</button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <Modal error={saveError} open={modal} onClose={closeForm} title={editing ? "Edit invoice" : "New invoice"}
        footer={<><button className="btn-secondary" onClick={closeForm} disabled={saving}>{editing?"Cancel":"Keep draft"}</button>
          <button className="btn-primary fh-save-record" onClick={save} disabled={saving}>{saving ? "Saving..." : "Save invoice"}</button></>}>
        <fieldset disabled={saving} className="min-w-0 space-y-3" onChangeCapture={()=>setSaveError("")}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div><label className="label">Invoice #</label><input className="input" aria-label="Invoice number" value={form.invoice_number} onChange={(e) => setForm({ ...form, invoice_number: e.target.value })} /></div>
            <div><label className="label">Payment status</label>
              <div className="input capitalize bg-slate-50">{editing?.status==="draft"?"Draft — issue before recording payment":!Number.isFinite(previewTotal) || !validAmount(Number(form.amount_paid)) || Number(form.amount_paid)>previewTotal ? "Check amounts" : invoiceStatus(previewTotal, Number(form.amount_paid), form.due_date)}</div></div>
          </div>
          <div><label className="label">Customer *</label>
            {customers.length===0 && <p className="text-sm mb-2">{customerError?"Customer loading failed. Close and retry.": "Create a customer before saving an invoice."} <a href="/customers" className="underline text-brand-600">Open customers</a></p>}
            <select className="input" aria-label="Customer" value={form.customer_id} onChange={(e) => setForm({ ...form, customer_id: e.target.value })}>
              <option value="">Select customer</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select></div>
          <div><label className="label">Line items *</label>
            <LineItemsEditor items={form.line_items || []} onChange={(v) => {
              const tax = taxOn(lineSubtotal(v), Number(taxSettings.rate));
              setForm({ ...form, line_items: v, fixedTax, tax: fixedTax ? form.tax : Number.isFinite(tax) ? tax : "" });
            }} /></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label className="label">{taxSettings.label} amount ({currency})</label><input className="input" aria-label="Tax amount" type="number" inputMode="decimal" min="0" step="0.01" value={form.tax} onChange={(e) => setForm({ ...form, fixedTax: true, tax: e.target.value })} />
              {fixedTax && <button type="button" className="min-h-11 text-sm text-brand-600 underline" disabled={!Number.isFinite(defaultTax)} onClick={() => setForm({...form, fixedTax: false, tax: defaultTax})}>Use default tax ({taxSettings.rate}%)</button>}
            </div>
            <div><label className="label">Amount paid ({currency})</label><input className="input" aria-label="Amount paid" type="number" inputMode="decimal" min="0" step="0.01" value={form.amount_paid} onChange={(e) => setForm({ ...form, amount_paid: e.target.value })} /></div>
          </div>
          <div><label className="label">Due date</label><input className="input" aria-label="Due date" type="date" value={form.due_date || ""} onChange={(e) => setForm({ ...form, due_date: e.target.value })} /></div>
          <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm space-y-1 [overflow-wrap:anywhere]">
            <div className="flex justify-between gap-2"><span>Total</span><strong>{Number.isFinite(previewTotal) ? money(previewTotal, currency) : "Check amounts"}</strong></div>
            <div className="flex justify-between gap-2"><span>Balance due</span><strong>{Number.isFinite(previewTotal) && validAmount(Number(form.amount_paid)) && Number(form.amount_paid) <= previewTotal ? money(previewTotal - Number(form.amount_paid), currency) : "Check amounts"}</strong></div>
          </div>
          {!editing&&<button type="button" className="btn-ghost text-red-600" disabled={saving} onClick={()=>{draft.clear();setModal(false)}}>Discard draft</button>}
        </fieldset>
      </Modal>

      <Confirm open={!!delTarget} onClose={() => setDelTarget(null)} onConfirm={confirmDelete} loading={deleting}
        title="Delete invoice?" message="This invoice will be permanently deleted." />
    </div>
  );
}
