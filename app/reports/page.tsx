"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { money, formatDate } from "@/lib/utils";
import {useWorkspace} from "@/lib/use-workspace";
import { useBusinessCurrency, useBusinessRole } from "@/lib/business-context";
import { BarChart3, Download, RefreshCw, Receipt, TrendingUp, Briefcase, FileText } from "lucide-react";

type InvoiceRow = {
  invoice_number: string;
  total: number;
  amount_paid: number;
  status: string;
  due_date: string | null;
  created_at: string;
};

type QuoteRow = {
  quote_number: string;
  total: number;
  status: string;
  created_at: string;
};

type JobRow = {
  title: string;
  status: string;
  estimated_hours: number;
  labor_rate: number;
  actual_hours: number;
  material_cost: number;
  created_at: string;
};

function localDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export default function ReportsPage() {
  const supabase = useMemo(() => createClient(), []);
  const currency = useBusinessCurrency();
  const role = useBusinessRole();
  const {workspace}=useWorkspace();
  const today = localDateKey(new Date());
  const monthStart = localDateKey(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [fromDate, setFromDate] = useState(monthStart);
  const [toDate, setToDate] = useState(today);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [quotes, setQuotes] = useState<QuoteRow[]>([]);
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [cash, setCash] = useState<{received:number;expenses:number}|null>(null);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");

  const requestId=useRef(0);
  const load = useCallback(async () => {
    if(!workspace)return;
    const id=++requestId.current;
    if (!fromDate || !toDate || fromDate > toDate) {
      setError("Choose a valid reporting date range."); setLoaded(false); setLoading(false); setCash(null);
      return;
    }
    setLoading(true);
    setLoaded(false); setCash(null);
    setError("");

    const start = new Date(`${fromDate}T00:00:00`).toISOString();
    const end = new Date(`${toDate}T23:59:59.999`).toISOString();

    const [invoiceResult, quoteResult, jobResult, paymentResult, expenseResult] = await Promise.all([
      supabase.from("invoices").select("invoice_number,total,amount_paid,status,due_date,created_at")
        .eq("business_id",workspace.id).gte("created_at", start).lte("created_at", end).order("created_at", { ascending: false }),
      supabase.from("quotes").select("quote_number,total,status,created_at")
        .eq("business_id",workspace.id).gte("created_at", start).lte("created_at", end).order("created_at", { ascending: false }),
      supabase.from("jobs").select("title,status,estimated_hours,labor_rate,actual_hours,material_cost,created_at")
        .eq("business_id",workspace.id).gte("created_at", start).lte("created_at", end).order("created_at", { ascending: false }),
      supabase.from("invoice_payment_history").select("amount_change").eq("business_id",workspace.id).gte("recorded_at",start).lte("recorded_at",end),
      supabase.from("expenses").select("amount").eq("business_id",workspace.id).gte("incurred_on",fromDate).lte("incurred_on",toDate),
    ]);
    if(id!==requestId.current)return;
    if(!paymentResult.error && !expenseResult.error) setCash({received:(paymentResult.data||[]).reduce((s,r)=>s+Number(r.amount_change),0),expenses:(expenseResult.data||[]).reduce((s,r)=>s+Number(r.amount),0)});

    const failure = invoiceResult.error || quoteResult.error || jobResult.error;
    if (failure) {
      setError(failure.message);
      setLoading(false);
      return;
    }

    setInvoices((invoiceResult.data || []).filter(i=>!["draft","void","cancelled"].includes(i.status)));
    setQuotes(quoteResult.data || []);
    setJobs(jobResult.data || []);
    setLoaded(true);
    setLoading(false);
  }, [fromDate, toDate, supabase,workspace]);

  useEffect(() => {
    if (["owner","admin","manager"].includes(role)) void load();
    return ()=>{requestId.current++;};
  }, [load,role]);

  const totals = useMemo(() => {
    const invoiced = invoices.reduce((sum, row) => sum + Number(row.total || 0), 0);
    const received = invoices.reduce((sum, row) => sum + Number(row.amount_paid || 0), 0);
    const outstanding = invoices.reduce((sum, row) =>
      sum + Math.max(0, Number(row.total || 0) - Number(row.amount_paid || 0)), 0);
    const quoted = quotes.reduce((sum, row) => sum + Number(row.total || 0), 0);
    const activeJobs = jobs.filter((row) => ["scheduled", "in-progress"].includes(row.status)).length;
    const completedJobs = jobs.filter((row) => row.status === "completed").length;
    const estimatedRevenue = jobs.reduce((sum, row) =>
      sum + Number(row.estimated_hours || 0) * Number(row.labor_rate || 0), 0);
    const materials = jobs.reduce((sum, row) => sum + Number(row.material_cost || 0), 0);
    return { invoiced, received, outstanding, quoted, activeJobs, completedJobs, estimatedRevenue, materials };
  }, [invoices, quotes, jobs]);

  function exportCsv() {
    const rows = [
      ["Type", "Reference", "Status", "Created", "Total", "Paid", "Balance"],
      ...invoices.map((row) => [
        "Invoice", row.invoice_number, row.status, row.created_at,
        String(row.total), String(row.amount_paid),
        String(Math.max(0, Number(row.total) - Number(row.amount_paid))),
      ]),
      ...quotes.map((row) => ["Quote", row.quote_number, row.status, row.created_at, String(row.total), "", ""]),
      ...jobs.map((row) => ["Job", row.title, row.status, row.created_at, "", "", ""]),
    ];
    const csv = rows.map((row) => row.map((value) =>
      `"${String(value ?? "").replace(/^[\s]*[=+@-]/,m=>"'"+m).replace(/"/g, '""')}"`
    ).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `fieldhero-report-${fromDate}-to-${toDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  if (role === "loading") {
    return <div className="card h-40 animate-pulse" />;
  }

  if (role === "employee") {
    return (
      <div className="card p-6">
        <h1 className="text-xl font-semibold">Access restricted</h1>
        <p className="text-sm text-slate-500 mt-2">Financial reports are available to business owners, admins and managers.</p>
      </div>
    );
  }

  const cards = [
    { label: "Invoiced", value: money(totals.invoiced, currency), icon: Receipt },
    { label: "Paid on period invoices", value: money(totals.received, currency), icon: TrendingUp },
    { label: "Outstanding", value: money(totals.outstanding, currency), icon: FileText },
    { label: "Quotes issued", value: money(totals.quoted, currency), icon: BarChart3 },
    { label: "Active jobs", value: String(totals.activeJobs), icon: Briefcase },
    { label: "Completed jobs", value: String(totals.completedJobs), icon: Briefcase },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Financial reports</h1>
          <p className="text-sm text-slate-500 mt-1">Review invoices, payments, quotes and job activity for your workspace.</p>
        </div>
        <button className="btn-secondary" onClick={exportCsv} disabled={!loaded || loading}>
          <Download className="h-4 w-4" /> Export CSV
        </button>
      </div>

      <div className="card p-4 flex flex-col sm:flex-row gap-3 sm:items-end">
        <div className="flex-1">
          <label className="label" htmlFor="report-from">From</label>
          <input id="report-from" className="input" type="date" value={fromDate}
            max={toDate || undefined} onChange={(e) => setFromDate(e.target.value)} />
        </div>
        <div className="flex-1">
          <label className="label" htmlFor="report-to">To</label>
          <input id="report-to" className="input" type="date" value={toDate}
            min={fromDate || undefined} max={today} onChange={(e) => setToDate(e.target.value)} />
        </div>
        <button className="btn-primary" onClick={load} disabled={loading}>
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          {loading ? "Updating..." : "Update report"}
        </button>
      </div>

      {error && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {cards.map((card) => (
          <div key={card.label} className="card p-4">
            <div className="w-9 h-9 rounded-lg bg-brand-50 text-brand-700 grid place-items-center">
              <card.icon className="h-4 w-4" />
            </div>
            <p className="text-xs text-slate-500 mt-3">{card.label}</p>
            <p className="text-lg md:text-xl font-bold mt-1 break-words">{loaded ? card.value : "—"}</p>
          </div>
        ))}
      </div>

      <section className="card p-5 space-y-4"><h2 className="font-semibold">Recorded cash movement</h2>{cash && loaded ? <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">{[{label:"Net payment adjustments",value:cash.received},{label:"Recorded expenses",value:cash.expenses},{label:"Difference",value:cash.received-cash.expenses}].map(x=><div key={x.label} className="rounded-lg bg-slate-50 p-3"><p className="text-sm">{x.label}</p><p className="font-bold break-words">{money(x.value,currency)}</p></div>)}</div>:<p className="text-sm text-slate-500">Payment history and expense data unavailable or loading.</p>}<p className="text-xs text-slate-500">Recorded adjustments and expenses, not bank reconciliation or net profit. Historical payments may be missing.</p></section>
      <div className="card p-5 space-y-3">
        <h2 className="font-semibold">Job cost overview</h2>
        <div className="grid sm:grid-cols-2 gap-3 text-sm">
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-slate-500">Estimated job revenue</p>
            <p className="text-lg font-semibold">{loaded ? money(totals.estimatedRevenue, currency) : "—"}</p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-slate-500">Recorded material costs</p>
            <p className="text-lg font-semibold">{loaded ? money(totals.materials, currency) : "—"}</p>
          </div>
        </div>
        <p className="text-xs text-slate-500">
          Job revenue is an estimate based on estimated hours and the job's hourly rate. Material costs are recorded costs; this is not a complete net-profit calculation because this estimate does not include employee wages or all operating expenses.
        </p>
      </div>

      <div className="card overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <h2 className="font-semibold">Invoice activity</h2>
          <p className="text-xs text-slate-500 mt-1">{invoices.length} invoices created in the selected period</p>
        </div>
        {invoices.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">No invoices in this date range.</p>
        ) : (
          <><div className="sm:hidden divide-y divide-slate-100">{invoices.map((row,index)=><article key={index} className="p-4 space-y-3"><div className="flex flex-wrap justify-between gap-2"><strong>{row.invoice_number}</strong><span className="capitalize">{row.status}</span></div><p className="text-sm text-slate-500">{formatDate(row.created_at)}</p>{[{label:"Total",value:row.total},{label:"Paid",value:row.amount_paid},{label:"Balance",value:Math.max(0,Number(row.total)-Number(row.amount_paid))}].map(x=><div key={x.label} className="flex justify-between gap-3"><span>{x.label}</span><strong>{money(x.value,currency)}</strong></div>)}</article>)}</div><div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr><th className="p-3">Invoice</th><th className="p-3">Created</th><th className="p-3">Status</th><th className="p-3 text-right">Total</th><th className="p-3 text-right">Paid</th><th className="p-3 text-right">Balance</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((row, index) => (
                  <tr key={row.invoice_number + index}>
                    <td className="p-3 font-mono text-xs">{row.invoice_number}</td>
                    <td className="p-3">{formatDate(row.created_at)}</td>
                    <td className="p-3 capitalize">{row.status}</td>
                    <td className="p-3 text-right">{money(row.total, currency)}</td>
                    <td className="p-3 text-right">{money(row.amount_paid, currency)}</td>
                    <td className="p-3 text-right">{money(Math.max(0, Number(row.total) - Number(row.amount_paid)), currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div></>
        )}
      </div>
    </div>
  );
}
