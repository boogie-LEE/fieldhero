import {requireFounder} from "@/lib/hq/authorize";
import HQOperations from "@/components/hq/Operations";
import HQSignOut from "@/components/hq/SignOut";
import Link from "next/link";
export const dynamic="force-dynamic";
export default async function Page(){await requireFounder(true);return <main className="min-h-screen bg-slate-50 p-4 sm:p-8"><div className="max-w-7xl mx-auto space-y-5"><header className="card p-4 flex flex-wrap items-center justify-between gap-3"><Link className="btn-secondary" href="/hq">← Founder dashboard</Link><HQSignOut/></header><HQOperations/></div></main>}
