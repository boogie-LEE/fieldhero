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
  return new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Johannesburg",year:"numeric",month:"2-digit",day:"2-digit"}).format(date);
}

export default function ReportsPage() {
  const supabase = useMemo(() => createClient(), []);
  const currency = useBusinessCurrency();
  const role = useBusinessRole();
  const {workspace}=useWorkspace();
  const today = localDateKey(new Date());
  const monthStart = `${today.slice(0,7)}-01`;
  const [fromDate, setFromDate] = useState(monthStart);
  const [toDate, setToDate] = useState(today);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [quotes, setQuotes] = useState<QuoteRow[]>([]);
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [summary,setSummary]=useState<Record<string,number>|null>(null);
  const [cash, setCash] = useState<{received:number;expenses:number}|null>(null);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");

  const requestId=useRef(0);
  const canReport = ["owner","admin","manager"].includes(role);
  const load = useCallback(async () => {
    if(!workspace || !canReport)return;
    const id=++requestId.current;
    if (!fromDate || !toDate || fromDate > toDate) {
      setError("Choose a valid reporting date range."); setLoaded(false); setLoading(false); setCash(null); setSummary(null); setInvoices([]); setQuotes([]); setJobs([]);
      return;
    }
    setLoading(true);
    setLoaded(false); setCash(null); setSummary(null); setInvoices([]); setQuotes([]); setJobs([]);
    setError("");

    const start = new Date(`${fromDate}T00:00:00+02:00`).toISOString();
    const end = new Date(new Date(`${toDate}T00:00:00+02:00`).getTime()+86400000).toISOString();

    const [invoiceResult, quoteResult, jobResult, summaryResult] = await Promise.all([
      supabase.from("invoices").select("invoice_number,total,amount_paid,status,due_date,created_at")
        .eq("business_id",workspace.id).not("status","in","(draft,void,cancelled)").gte("created_at", start).lt("created_at", end).order("created_at", { ascending: false }).order("id",{ascending:false}),
      supabase.from("quotes").select("quote_number,total,status,created_at")
        .eq("business_id",workspace.id).gte("created_at", start).lt("created_at", end).order("created_at", { ascending: false }).order("id",{ascending:false}),
      supabase.from("jobs").select("title,status,estimated_hours,labor_rate,actual_hours,material_cost,created_at")
        .eq("business_id",workspace.id).gte("created_at", start).lt("created_at", end).order("created_at", { ascending: false }).order("id",{ascending:false}),
      supabase.rpc("workspace_financial_summary",{p_business:workspace.id,p_from:fromDate,p_to:toDate}),
    ]);
    if(id!==requestId.current)return;
    if(!summaryResult.error&&summaryResult.data){const next=summaryResult.data as Record<string,number>;setSummary(next);setCash({received:Number(next.recorded_payments),expenses:Number(next.expenses)});}
    const failure = invoiceResult.error || quoteResult.error || jobResult.error || summaryResult.error || (!summaryResult.data?{message:"Financial summary unavailable. Please refresh."}:null);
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
  }, [fromDate, toDate, supabase,workspace,canReport]);

  useEffect(() => {
    if (canReport) void load();
    return ()=>{requestId.current++;};
  }, [load,role,canReport]);

  const totals = {
    invoiced:Number(summary?.invoiced||0), received:Number(summary?.received||0), outstanding:Number(summary?.outstanding||0),
    quoted:Number(summary?.quoted||0), activeJobs:Number(summary?.active_jobs||0), completedJobs:Number(summary?.completed_jobs||0),
    estimatedRevenue:Number(summary?.estimated_revenue||0), materials:Number(summary?.materials||0),
  };
  const completeDetails=!!summary&&invoices.length===Number(summary.invoice_count)&&quotes.length===Number(summary.quote_count)&&jobs.length===Number(summary.job_count);

  function exportCsv() {
    if(!loaded||!completeDetails)return;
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

  if (!canReport) {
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
          <a className="text-sm text-brand-600 underline" href="/inventory?view=results">Sales, costs & stock profit</a>
          <p className="text-sm text-slate-500 mt-1">Review invoices, payment changes, quotes and job activity in South African time.</p>
        </div>
        <button className="btn-secondary" onClick={exportCsv} disabled={!loaded || loading || !completeDetails}>
          <Download className="h-4 w-4" /> Export CSV
        </button>
      </div>

      <div className="card p-4 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
        <div className="min-w-0">
          <label className="label" htmlFor="report-from">From</label>
          <div className="input report-date-field">
            <input id="report-from" type="date" value={fromDate}
              max={toDate || undefined} onChange={(e) => setFromDate(e.target.value)} />
          </div>
        </div>
        <div className="min-w-0">
          <label className="label" htmlFor="report-to">To</label>
          <div className="input report-date-field">
            <input id="report-to" type="date" value={toDate}
              min={fromDate || undefined} max={today} onChange={(e) => setToDate(e.target.value)} />
          </div>
        </div>
        <button className="btn-primary min-h-11 w-full sm:w-auto" onClick={load} disabled={loading}>
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          {loading ? "Updating..." : "Update report"}
        </button>
      </div>

      {error && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      {loaded&&!completeDetails&&<p role="status" className="card p-4 text-sm">Totals cover the entire period. The detailed list exceeds the response limit; select a shorter date range to export a complete CSV.</p>}
      {loaded&&summary&&<section className="card p-4 space-y-2"><h2 className="font-semibold">All-time payment reconciliation</h2>{Number(summary.affected_invoices)>0?<><p role="status" className="text-sm font-medium text-amber-700">{summary.affected_invoices} invoice(s) differ from the payment-change journal.</p><p className="text-sm">Net difference: {money(Number(summary.reconciliation_net),currency)} · Absolute difference: {money(Number(summary.reconciliation_absolute),currency)}</p><p className="text-xs text-slate-500">Historical balances or corrections may not have journal entries. Verify against bank records before making adjustments. No synthetic payments are added.</p></>:<p className="text-sm">Recorded invoice paid balances match the payment-change journal. This is not bank reconciliation.</p>}</section>}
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
          <p className="text-xs text-slate-500 mt-1">{invoices.length} of {summary?.invoice_count??"—"} issued invoices shown</p>
        </div>
        {!loaded ? <p className="p-6 text-sm text-slate-500">Load a valid report to view invoice activity.</p> : invoices.length === 0 ? (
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
