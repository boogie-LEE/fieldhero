"use client";
import {useCopy,LanguagePicker} from "@/components/pilot/Language";

import { useEffect, useMemo, useState } from "react";
import {labels,presets} from "@/lib/pilot-labels";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { money } from "@/lib/utils";
import {useWorkspace} from "@/lib/use-workspace";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Briefcase, Users, Receipt, TrendingUp, ArrowRight } from "lucide-react";

type DashboardStats = {
  jobs: number;
  customers: number;
  revenue: number;
  outstanding: number;
};

export default function DashboardPage() {
 const tr=useCopy();
  const supabase = useMemo(() => createClient(), []);
  const {workspace,error:workspaceError}=useWorkspace();
  const terms=labels(workspace?.industry);
  const [saving,setSaving]=useState(false),[notice,setNotice]=useState("");
  async function choose(value:string){
    setSaving(true);setNotice("");
    try{
      const r=await supabase.rpc("set_pilot_industry",{p_type:value});
      if(r.error||r.data!==value)throw Error();
      window.dispatchEvent(new Event("fh-business-updated"));
      setNotice(tr("Saved. Existing stock units and quantities are unchanged."));
    }catch{setNotice(tr("Could not save business type. Please retry."));}
    finally{setSaving(false);}
  }
  const manager=!!workspace&&["owner","admin","manager"].includes(workspace.role);
  const identity=workspace?`${workspace.userId}:${workspace.id}:${workspace.role}`:"";
  const [loadedIdentity,setLoadedIdentity]=useState("");
  const [busy, setBusy] = useState(true);
  const loading=busy||!identity||loadedIdentity!==identity;
  const [error, setError] = useState("");
  const currency=workspace?.currency||"ZAR";
  const [stats, setStats] = useState<DashboardStats>({
    jobs: 0,
    customers: 0,
    revenue: 0,
    outstanding: 0,
  });
  const [recentJobs, setRecentJobs] = useState<{id:string;title:string;status:string;scheduled_date:string|null;estimated_hours:number|null;labor_rate:number|null}[]>([]);

  useEffect(() => {
    let mounted = true;

    async function loadDashboard() {
      if(!workspace||!identity)return;
      setBusy(true);setError("");setLoadedIdentity("");
      try{
        const result=await supabase.rpc("workspace_dashboard_summary",{p_business:workspace.id});
        if(!mounted)return;
        if(result.error||!result.data)throw Error(tr("Unable to load workspace summary."));
        const summary=result.data;
        setStats({jobs:Number(summary.jobs||0),customers:Number(summary.customers||0),revenue:Number(summary.revenue||0),outstanding:Number(summary.outstanding||0)});
        setRecentJobs(Array.isArray(summary.recentJobs)?summary.recentJobs:[]);
        setLoadedIdentity(identity);
      }catch(e){if(mounted){setError(e instanceof Error?e.message:tr("Dashboard unavailable."));setRecentJobs([]);}}
      finally{if(mounted)setBusy(false)}
    }

    loadDashboard();
    return () => {
      mounted = false;
    };
  }, [supabase,workspace,identity]);

  const cards = [
    { href:"/jobs?view=active", label: terms.jobs, value: stats.jobs, icon: Briefcase, color: "text-blue-600 bg-blue-50" },
    { href:"/customers", label: terms.customers, value: stats.customers, icon: Users, color: "text-violet-600 bg-violet-50" },
    { href:"/invoices?view=received", label: tr("Payments received"), value: money(stats.revenue, currency), icon: TrendingUp, color: "text-emerald-600 bg-emerald-50" },
    { href:"/invoices?view=outstanding", label: tr("Outstanding balance"), value: money(stats.outstanding, currency), icon: Receipt, color: "text-amber-600 bg-amber-50" },
  ];
  const visibleCards = manager ? cards : cards.slice(0, 2);

  return (
    <div className="fh-dashboard space-y-4 sm:space-y-6">
      <div>
        <LanguagePicker/><h1 className="text-2xl font-bold tracking-tight">{tr("Dashboard")}</h1>
        <p className="text-sm text-slate-500 mt-1">{tr("Here's what's happening with your business.")}</p>
      </div>

      {(error||workspaceError) && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {tr("Dashboard data could not be loaded:")} {error||workspaceError}
        </p>
      )}

      {manager&&!loading&&!error&&!workspaceError&&recentJobs.some(job=>job.status==="scheduled")&&
        !recentJobs.some(job=>job.status==="in-progress")&&(
        <section className="card p-4 text-sm" aria-labelledby="pilot-practice">
          <h2 id="pilot-practice" className="font-semibold">{tr("Try a sample job offline")}</h2>
          <p className="mt-1">{tr("Prepare your device online. Turn off Wi-Fi and mobile data, then open Jobs. Change a scheduled job to In progress and save.")}</p>
          <p className="mt-1">{tr("Reconnect and keep the workspace open until the waiting count reaches zero.")}</p>
          <a href="/offline-workspace.html" className="btn-primary mt-3 min-h-11">{tr("Open offline workspace")}</a>
        </section>
      )}

      <div className="fh-metric-grid">
        {visibleCards.map(card=><Link href={card.href} key={tr(card.label)} className="card fh-metric"><span className={`fh-metric-icon ${card.color}`}><card.icon size={19}/></span><div className="min-w-0 flex-1"><p className="text-xs text-slate-500">{tr(card.label)}</p><p className="fh-metric-value">{loading?"—":card.value}</p></div><ArrowRight size={16} className="shrink-0 text-slate-400"/></Link>)}
      </div>
      {manager&&<section className="card p-4 flex flex-wrap gap-3 items-end">
        <label className="flex-1 min-w-0 basis-52"><span className="label">{tr("Business type")}</span>
          <select className="input" disabled={saving} value={workspace?.industry||"service"} onChange={e=>void choose(e.target.value)}>
          {Object.entries(presets).map(([key,p])=><option key={key} value={key}>{tr(p.name)}</option>)}</select>
        </label>
        <Link href="/inventory" className="btn-primary">{tr(terms.stock)}</Link>
        <Link href="/inventory?view=sell" className="btn-secondary">{tr("Record sale")}</Link>
        <Link href="/inventory?view=events" className="btn-secondary">{tr("Events & hiring")}</Link>
        <Link href="/inventory?view=results" className="btn-secondary">{tr("Register profit")}</Link>
        <Link href="/inventory?view=team" className="btn-secondary">{tr("Shifts & staff access")}</Link>
        <a href="/offline-workspace.html" className="btn-secondary">{tr("Offline stock & sales")}</a>
        <Link href="/inventory?view=alerts" className="btn-secondary">{tr("Stock & payment alerts")}</Link>
        {notice&&<p className="w-full text-sm" role="status">{notice}</p>}
      </section>}
      {manager&&<section className="card p-3 sm:p-4"><h2 className="font-semibold mb-3">{tr("Quick actions")}</h2><div className="flex flex-wrap gap-2"><Link href="/customers?new=1" className="btn-secondary">{tr("Add customer")}</Link><Link href="/jobs?new=1" className="btn-primary">{tr("New")} {tr(terms.one)}</Link><Link href="/employees" className="btn-secondary">{tr("Manage employees")}</Link>
        <Link href="/schedule" className="btn-secondary">{tr("Scheduling")}</Link>
        <Link href="/search" className="btn-secondary">{tr("Search records")}</Link>
        <Link href="/finance" className="btn-secondary">{tr("Expenses & payment history")}</Link>
        <Link href="/reports" className="btn-secondary">{tr("Financial reports")}</Link>
        <Link href="/settings" className="btn-secondary">{tr("Business settings")}</Link></div></section>}
      <div className="card">
        <div className="flex items-center justify-between p-3 sm:p-5 border-b border-slate-100">
          <h2 className="font-semibold">{tr("Recent")} {tr(terms.jobs).toLowerCase()}</h2>
          <Link href="/jobs" className="text-sm text-brand-600 font-medium flex items-center gap-1">
            {tr("View all")} <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        {(error||workspaceError) ? <p className="p-5 text-sm text-slate-500">{tr("Unable to load recent jobs. Refresh after checking your connection.")}</p> : loading ? (
          <div className="p-5 space-y-3">
            {[...Array(3)].map((_, index) => (
              <div key={index} className="h-12 bg-slate-50 rounded animate-pulse" />
            ))}
          </div>
        ) : recentJobs.length === 0 ? (
          <div className="p-5 sm:p-10 text-center">
            <p className="text-sm text-slate-500">{tr("No")} {tr(terms.jobs).toLowerCase()} {tr("yet.")}</p>
            <Link href="/jobs" className="btn-primary mt-3 inline-flex">{manager?tr("Create your first ")+tr(terms.one):tr("View assigned jobs")}</Link>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {recentJobs.map((job) => (
              <li key={job.id} className="p-3 sm:p-4 hover:bg-slate-50/50">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex-1 min-w-0">
                    <Link href={"/jobs?job="+encodeURIComponent(job.id)} className="font-medium break-words hover:underline">{job.title}</Link>
                    <p className="text-xs text-slate-500 truncate">
                      {job.scheduled_date || tr("Unscheduled")}{manager ? ` · ${money(Number(job.estimated_hours) * Number(job.labor_rate), currency)}` : ""}
                    </p>
                  </div>
                  <StatusBadge status={job.status} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
