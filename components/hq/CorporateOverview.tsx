import Link from "next/link";
import {createClient} from "@/lib/supabase/server";
import CorporateBudget from "@/components/hq/CorporateBudget";
const cash=(c:number)=>new Intl.NumberFormat("en-ZA",{style:"currency",currency:"ZAR"}).format(c/100);
type Summary={businesses:number;users:number;active_subscriptions:number};
type Revenue={gross_lifetime_cents:number;gross_30d_cents:number;mrr_estimate_cents:number};
export default async function CorporateOverview(){
 const db=await createClient();
 const [s,r]=await Promise.all([db.rpc("platform_statistics"),db.rpc("platform_revenue_summary")]);
 const stats=s.error?null:s.data as Summary|null,rev=r.error?null:r.data as Revenue|null;
 const metric=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)?String(v):"Unavailable";
 const money=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)?cash(v):"Unavailable";
 const links=[{title:"Product administration",detail:"Live business directory, adoption, subscriptions and customer support.",href:"/hq"},{title:"Security and recovery",detail:"Database checks, MFA coverage and backup/restore evidence.",href:"/hq/operations"},{title:"Corporate website preview",detail:"Review the VEYLON brand and company positioning.",href:"https://veylon-corporate-preview.vercel.app/"},{title:"Governance and legal review",detail:"Corporate draft agreements and controlled transition requirements.",href:"https://github.com/boogie-LEE/fieldhero/tree/main/docs/veylon"}];
 return <><section className="space-y-3"><h2 className="text-2xl font-bold">Flagship product metrics</h2><p className="text-sm text-slate-500">Current authorized product aggregates from the existing platform. These are not consolidated VEYLON company accounts.</p><div className="grid grid-cols-2 lg:grid-cols-3 gap-3">{[["Registered workspaces",metric(stats?.businesses)],["Registered users",metric(stats?.users)],["Active subscription records",metric(stats?.active_subscriptions)],["Recorded lifetime gross receipts",money(rev?.gross_lifetime_cents)],["Last 30 days gross receipts",money(rev?.gross_30d_cents)],["Estimated recurring monthly revenue",money(rev?.mrr_estimate_cents)]].map(([label,value])=><article key={label} className="card p-4"><p className="text-sm text-slate-500">{label}</p><strong className="text-xl break-words">{value}</strong></article>)}</div><p className="text-xs text-slate-500">Gross product receipts exclude fees, refunds, tax and bank reconciliation. Estimated MRR is not a guarantee.</p></section><section className="space-y-3"><h2 className="text-2xl font-bold">Management centre</h2><div className="grid sm:grid-cols-2 gap-3">{links.map(l=><Link className="card p-5 space-y-2 block hover:border-blue-400" href={l.href} key={l.title}><h3 className="font-bold">{l.title} ↗</h3><p className="text-sm text-slate-600">{l.detail}</p></Link>)}</div></section><CorporateBudget/></>
}
