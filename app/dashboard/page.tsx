"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { money } from "@/lib/utils";
import { useBusinessRole } from "@/lib/business-context";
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
  const supabase = useMemo(() => createClient(), []);
  const role = useBusinessRole();
  const {workspace,error:workspaceError}=useWorkspace();
  const manager=["owner","admin","manager"].includes(role);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [currency, setCurrency] = useState("ZAR");
  const [stats, setStats] = useState<DashboardStats>({
    jobs: 0,
    customers: 0,
    revenue: 0,
    outstanding: 0,
  });
  const [recentJobs, setRecentJobs] = useState<any[]>([]);

  useEffect(() => {
    let mounted = true;

    async function loadDashboard() {
      if(!workspace||role==="loading")return;
      setLoading(true);
      setError("");

      const [jobsResult, customersResult, invoicesResult, businessResult] =
        await Promise.all([
          supabase
            .from("jobs")
            .select("*").eq("business_id",workspace.id)
            .order("created_at", { ascending: false }),
          supabase.from("customers").select("id", { count: "exact", head: true }).eq("business_id",workspace.id),
          manager?supabase.from("invoices").select("total, amount_paid, status").eq("business_id",workspace.id):Promise.resolve({data:[],error:null}),
          supabase.from("businesses").select("currency_code").eq("id",workspace.id).maybeSingle(),
        ]);

      if (!mounted) return;

      const failure =
        jobsResult.error ||
        customersResult.error ||
        invoicesResult.error ||
        businessResult.error;

      if (failure) {
        setError(failure.message);
        setLoading(false);
        return;
      }

      const jobs = jobsResult.data || [];
      const invoices = (invoicesResult.data || []).filter(invoice=>!["draft","cancelled","void"].includes(String(invoice.status).toLowerCase()));
      const activeJobs = jobs.filter((job) =>
        ["scheduled", "in-progress"].includes(String(job.status).toLowerCase())
      );

      const revenue = invoices.reduce(
        (sum, invoice) => sum + Math.max(0, Number(invoice.amount_paid || 0)),
        0
      );
      const outstanding = invoices.reduce(
        (sum, invoice) =>
          sum + Math.max(0, Number(invoice.total || 0) - Number(invoice.amount_paid || 0)),
        0
      );

      setCurrency(businessResult.data?.currency_code || "ZAR");
      setStats({
        jobs: activeJobs.length,
        customers: customersResult.count || 0,
        revenue,
        outstanding,
      });
      setRecentJobs(jobs.slice(0, 5));
      setLoading(false);
    }

    loadDashboard();
    return () => {
      mounted = false;
    };
  }, [supabase,workspace,role,manager]);

  const cards = [
    { href:"/jobs?view=active", label: "Active jobs", value: stats.jobs, icon: Briefcase, color: "text-blue-600 bg-blue-50" },
    { href:"/customers", label: "Customers", value: stats.customers, icon: Users, color: "text-violet-600 bg-violet-50" },
    { href:"/invoices?view=received", label: "Payments received", value: money(stats.revenue, currency), icon: TrendingUp, color: "text-emerald-600 bg-emerald-50" },
    { href:"/invoices?view=outstanding", label: "Outstanding balance", value: money(stats.outstanding, currency), icon: Receipt, color: "text-amber-600 bg-amber-50" },
  ];
  const visibleCards = manager ? cards : cards.slice(0, 2);

  return (
    <div className="fh-dashboard space-y-4 sm:space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-sm text-slate-500 mt-1">Here's what's happening with your business.</p>
      </div>

      {(error||workspaceError) && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          Dashboard data could not be loaded: {error||workspaceError}
        </p>
      )}

      <div className="fh-metric-grid">
        {visibleCards.map(card=><Link href={card.href} key={card.label} className="card fh-metric"><span className={`fh-metric-icon ${card.color}`}><card.icon size={19}/></span><div className="min-w-0 flex-1"><p className="text-xs text-slate-500">{card.label}</p><p className="fh-metric-value">{loading?"—":card.value}</p></div><ArrowRight size={16} className="shrink-0 text-slate-400"/></Link>)}
      </div>
      {manager&&<section className="card p-3 sm:p-4"><h2 className="font-semibold mb-3">Quick actions</h2><div className="flex flex-wrap gap-2"><Link href="/customers?new=1" className="btn-secondary">Add customer</Link><Link href="/jobs?new=1" className="btn-primary">New job</Link><Link href="/schedule" className="btn-secondary">Schedule team</Link><Link href="/employees" className="btn-secondary">Manage employees</Link></div></section>}
      <div className="card">
        <div className="flex items-center justify-between p-3 sm:p-5 border-b border-slate-100">
          <h2 className="font-semibold">Recent jobs</h2>
          <Link href="/jobs" className="text-sm text-brand-600 font-medium flex items-center gap-1">
            View all <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        {loading ? (
          <div className="p-5 space-y-3">
            {[...Array(3)].map((_, index) => (
              <div key={index} className="h-12 bg-slate-50 rounded animate-pulse" />
            ))}
          </div>
        ) : recentJobs.length === 0 ? (
          <div className="p-5 sm:p-10 text-center">
            <p className="text-sm text-slate-500">No jobs yet.</p>
            <Link href="/jobs" className="btn-primary mt-3 inline-flex">Create your first job</Link>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {recentJobs.map((job) => (
              <li key={job.id} className="p-3 sm:p-4 hover:bg-slate-50/50">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex-1 min-w-0">
                    <Link href={"/jobs?job="+encodeURIComponent(job.id)} className="font-medium break-words hover:underline">{job.title}</Link>
                    <p className="text-xs text-slate-500 truncate">
                      {job.scheduled_date || "Unscheduled"}{manager ? ` · ${money(Number(job.estimated_hours) * Number(job.labor_rate), currency)}` : ""}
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
