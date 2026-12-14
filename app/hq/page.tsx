import {requireFounder} from "@/lib/hq/authorize";
import HQDashboard from "@/components/hq/Dashboard";
import Link from "next/link";
import HQSignOut from "@/components/hq/SignOut";
export const dynamic="force-dynamic";
export default async function Page(){await requireFounder(true);return <main className="min-h-screen bg-slate-50 p-4 sm:p-8"><div className="max-w-7xl mx-auto space-y-5"><header className="card p-4 flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><img src="/veylon-mark.svg" alt="" width={42} height={42}/><div><strong>VEYLON HQ</strong><p className="text-xs text-slate-500">FieldHero product administration · verified founder session</p></div></div><div className="flex flex-wrap gap-2"><Link className="btn-primary" href="/hq/operations">System health &amp; backups</Link><Link className="btn-secondary" href="/hq/company">Company management</Link><HQSignOut/></div></header><HQDashboard/></div></main>}
