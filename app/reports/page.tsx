"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { money } from "@/lib/utils";
import { balance, collectRows, matchInvoices, reportCsv, reportDate, ReportChanged, validSummary,
  type InvoiceRow, type JobRow, type QuoteRow, type Summary } from "@/lib/report-data";
import {useWorkspace} from "@/lib/use-workspace";
import { useBusinessCurrency, useBusinessRole } from "@/lib/business-context";
import { BarChart3, Download, RefreshCw, Receipt, TrendingUp, Briefcase, FileText } from "lucide-react";

const invoiceFields = "id,invoice_number,total,amount_paid,status,created_at";
type Report = { scope: string; summary: Summary; invoices: InvoiceRow[]; mismatch: boolean };

function localDateKey(date: Date) {
  return new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Johannesburg",year:"numeric",month:"2-digit",day:"2-digit"}).format(date);
}

function reportWindow(fromDate: string, toDate: string) {
  const start = new Date(fromDate + "T00:00:00+02:00").toISOString();
  const end = new Date(Date.parse(toDate + "T00:00:00+02:00") + 86400000).toISOString();
  return {start,end};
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
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const canReport = ["owner","admin","manager"].includes(role);
  const scope = JSON.stringify([workspace?.id, workspace?.userId, role, fromDate, toDate]);
  const current = report?.scope === scope && canReport && workspace ? report : null;
  const summary = current?.summary;
  const invoices = current?.invoices ?? [];
  const loaded = !!current;
  const cash = summary && { received: summary.recorded_payments, expenses: summary.expenses };

  // The screen only displays invoice rows. Quote and job details are only needed for CSV.
  const load = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const {signal} = controller;
    setReport(null);
    setExporting(false);
    setLoading(false);
    setError("");
    if (!workspace || !canReport) return;
    if (!fromDate || !toDate || fromDate > toDate || toDate > today) {
      setError("Choose a valid reporting date range.");
      return;
    }
    setLoading(true);
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const {start, end} = reportWindow(fromDate, toDate);
      const [detail, totals] = await Promise.all([
        supabase.from("invoices").select(invoiceFields, {count:"exact"})
          .eq("business_id",workspace.id).not("status","in","(draft,void,cancelled)")
          .gte("created_at",start).lt("created_at",end)
          .order("created_at",{ascending:false}).order("id",{ascending:false}).abortSignal(signal),
        supabase.rpc("workspace_financial_summary",{p_business:workspace.id,p_from:fromDate,p_to:toDate})
          .abortSignal(signal),
      ]);
      if (request.current !== controller) return;
      signal.throwIfAborted();
      if (detail.error || totals.error || !detail.data || !validSummary(totals.data)) {
        throw new Error("Incomplete report");
      }
      const rows = (detail.data as InvoiceRow[]).filter(row => !["draft","void","cancelled"].includes(row.status));
      const summary: Summary = totals.data;
      const mismatch = detail.count !== summary.invoice_count || rows.length !== detail.data.length ||
        rows.length > summary.invoice_count || (rows.length === 0 && summary.invoice_count > 0) ||
        (rows.length === summary.invoice_count && !matchInvoices(rows, summary));
      setReport({scope, summary, invoices: mismatch ? [] : rows, mismatch});
      if (mismatch) setError(new ReportChanged().message);
    } catch {
      if (request.current === controller) {
        controller.abort();
        setError("Couldn’t load the report. Check your connection and access, then update the report.");
      }
    } finally {
      clearTimeout(timer);
      if (request.current === controller) {
        request.current = null;
        setLoading(false);
      }
    }
  }, [fromDate, toDate, today, supabase, workspace, canReport, scope]);

  useEffect(() => {
    void load();
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, [load]);

  const totals = {
    invoiced:Number(summary?.invoiced||0), received:Number(summary?.received||0), outstanding:Number(summary?.outstanding||0),
    quoted:Number(summary?.quoted||0), activeJobs:Number(summary?.active_jobs||0), completedJobs:Number(summary?.completed_jobs||0),
    estimatedRevenue:Number(summary?.estimated_revenue||0), materials:Number(summary?.materials||0),
  };
  async function exportCsv() {
    if (!current || current.mismatch || !workspace || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const {signal} = controller;
    const timer = setTimeout(() => controller.abort(), 60000);
    setExporting(true);
    setError("");
    try {
      const {start, end} = reportWindow(fromDate, toDate);
      const {summary} = current;
      const read = <T extends InvoiceRow | QuoteRow | JobRow,>(table: "invoices" | "quotes" | "jobs",
        fields: string, count: number) => collectRows<T>(count, async (from, to) => {
        let query = supabase.from(table).select(fields, {count:"exact"}).eq("business_id",workspace.id)
          .gte("created_at",start).lt("created_at",end);
        if (table === "invoices") query = query.not("status","in","(draft,void,cancelled)");
        const result = await query.order("created_at",{ascending:false}).order("id",{ascending:false})
          .range(from,to).abortSignal(signal);
        return {...result, data:result.data as unknown as T[] | null};
      }, signal);
      const [rows, quotes, jobs] = await Promise.all([
        read<InvoiceRow>("invoices", invoiceFields, summary.invoice_count),
        read<QuoteRow>("quotes", "id,quote_number,total,status,created_at", summary.quote_count),
        read<JobRow>("jobs", "id,title,status,created_at", summary.job_count),
      ]);
      if (request.current !== controller) return;
      signal.throwIfAborted();
      const completeDetails = rows.length === summary.invoice_count && quotes.length === summary.quote_count &&
        jobs.length === summary.job_count && current.invoices.every((visible, i) => {
          const fresh = rows[i];
          return fresh && fresh.id === visible.id && fresh.invoice_number === visible.invoice_number &&
            fresh.status === visible.status && fresh.created_at === visible.created_at &&
            fresh.total === visible.total && fresh.amount_paid === visible.amount_paid;
        });
      if (!completeDetails) throw new ReportChanged();
      const csv = reportCsv(summary, rows, quotes, jobs);
      const url = URL.createObjectURL(new Blob([csv], {type:"text/csv;charset=utf-8;"}));
      const link = document.createElement("a");
      link.href = url;
      link.download = `fieldhero-report-${fromDate}-to-${toDate}.csv`;
      try { link.click(); } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
    } catch (failure) {
      if (request.current === controller) {
        controller.abort();
        if (failure instanceof ReportChanged) {
          setReport({...current, mismatch:true, invoices:[]});
          setError(failure.message);
        } else {
          setError("Couldn’t export the complete report. Check your connection and try again.");
        }
      }
    } finally {
      clearTimeout(timer);
      if (request.current === controller) {
        request.current = null;
        setExporting(false);
      }
    }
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
        <button className="btn-secondary" onClick={exportCsv} disabled={!current || loading || exporting || current.mismatch}>
          <Download className="h-4 w-4" /> {exporting ? "Checking report…" : "Export CSV"}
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

      {current && !current.mismatch && invoices.length < current.summary.invoice_count &&
        <p role="status" className="card p-4 text-sm">Showing the first {invoices.length} invoices. Export CSV checks all records for this period.</p>}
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
        {!current || current.mismatch ? <p className="p-6 text-sm text-slate-500">Load a valid report to view invoice activity.</p> : invoices.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">No invoices in this date range.</p>
        ) : (
          <><div className="sm:hidden divide-y divide-slate-100">{invoices.map((row,index)=><article key={index} className="p-4 space-y-3"><div className="flex flex-wrap justify-between gap-2"><strong className="min-w-0 [overflow-wrap:anywhere]">{row.invoice_number}</strong><span className="capitalize">{row.status}</span></div><p className="text-sm text-slate-500">{reportDate(row.created_at)}</p>{[{label:"Total",value:row.total},{label:"Paid",value:row.amount_paid},{label:"Balance",value:balance(row)}].map(x=><div key={x.label} className="flex flex-wrap justify-between gap-3"><span>{x.label}</span><strong className="min-w-0 [overflow-wrap:anywhere]">{money(x.value,currency)}</strong></div>)}</article>)}</div><div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr><th className="p-3">Invoice</th><th className="p-3">Created</th><th className="p-3">Status</th><th className="p-3 text-right">Total</th><th className="p-3 text-right">Paid</th><th className="p-3 text-right">Balance</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((row, index) => (
                  <tr key={row.invoice_number + index}>
                    <td className="p-3 font-mono text-xs">{row.invoice_number}</td>
                    <td className="p-3">{reportDate(row.created_at)}</td>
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
