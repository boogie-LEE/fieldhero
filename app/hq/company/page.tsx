import Link from "next/link";
import {requireFounder} from "@/lib/hq/authorize";
import CorporateOverview from "@/components/hq/CorporateOverview";
import HQSignOut from "@/components/hq/SignOut";
import {veylonCompany as company} from "@/lib/veylon/company";
export const dynamic="force-dynamic";
export const metadata={title:"VEYLON | Company management",robots:{index:false,follow:false}};
export default async function Page(){
 await requireFounder(true);
 return <main className="min-h-screen bg-slate-50 p-4 sm:p-8"><div className="max-w-6xl mx-auto space-y-5">
 <header className="card p-4 flex flex-wrap gap-3 items-center justify-between"><Link href="/hq" className="btn-secondary">← Founder dashboard</Link><HQSignOut/></header>
 <section className="rounded-3xl bg-slate-900 text-white p-7 sm:p-12 space-y-4"><p className="text-xs tracking-widest uppercase text-blue-200">Corporate management · Founder only</p><img src="/veylon-mark.svg" width={64} height={64} alt=""/><h1 className="text-4xl sm:text-6xl font-bold tracking-[0.18em]">{company.brand}</h1><p className="text-xl font-medium">{company.tagline}</p><p className="text-slate-300 max-w-2xl">{company.legalName} · Registration {company.registrationNumber}</p><p className="text-slate-300 max-w-2xl">{company.mission}</p></section>
 <p className="card p-4 text-sm text-slate-600">Internal planning view only. It does not change the current supplier, merchant, product name, contracts or account ownership. Statuses are a prepared snapshot, not a live statutory register.</p>
 <Link href="/hq/company/records" className="btn-primary">Open corporate register</Link><CorporateOverview/>
 <section className="grid md:grid-cols-2 gap-4"><article className="card p-5 space-y-2"><h2 className="font-semibold text-xl">Vision</h2><p>{company.vision}</p></article><article className="card p-5 space-y-2"><h2 className="font-semibold text-xl">Flagship product</h2><strong>{company.flagship.workingName}</strong><p>{company.flagship.status}</p></article></section>
 <section className="space-y-3"><h2 className="text-2xl font-bold">Business divisions</h2><div className="grid md:grid-cols-3 gap-4">{company.divisions.map(d=><article key={d.name} className="card p-5 space-y-2"><p className="text-sm font-medium text-blue-600">{d.status}</p><h3 className="text-lg font-bold">{d.name}</h3><p className="text-sm text-slate-600">{d.description}</p></article>)}</div><p className="text-xs text-slate-500">Proposed internal divisions, not separate legal entities.</p></section>
 <section className="card p-5 space-y-4"><h2 className="text-2xl font-bold">Corporate transition</h2>{company.transition.map(t=><article className="border-b last:border-b-0 pb-3 space-y-1" key={t.title}><div className="flex flex-wrap justify-between items-start gap-2"><h3 className="font-semibold">{t.title}</h3><span className="text-xs text-slate-500">{t.status}</span></div><p className="text-sm">{t.detail}</p></article>)}</section>
 </div></main>
}
