"use client";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import { useBusinessRole } from "@/lib/business-context";
import { LayoutDashboard, Briefcase, Users, FileText, Receipt, BarChart3, Settings, ArrowRight } from "lucide-react";
const shortcuts = [
 {href:"/dashboard",title:"Dashboard",description:"Review your work and progress.",icon:LayoutDashboard,management:false},
 {href:"/jobs",title:"Jobs",description:"View schedules and manage job progress.",icon:Briefcase,management:false},
 {href:"/customers",title:"Customers",description:"Find customer contact details.",icon:Users,management:false},
 {href:"/quotes",title:"Quotes",description:"Prepare and manage quotations.",icon:FileText,management:true},
 {href:"/invoices",title:"Invoices",description:"Review invoices and balances.",icon:Receipt,management:true},
 {href:"/finance",title:"Finance",description:"Manage expenses and financial records.",icon:BarChart3,management:true},
 {href:"/settings",title:"Settings",description:"Manage your business preferences.",icon:Settings,management:true},
];
function WorkspaceHome(){
 const role=useBusinessRole();
 const management=["owner","admin","manager"].includes(role);
 return <div className="space-y-6">
 <section className="rounded-2xl bg-blue-700 text-white p-5 sm:p-8">
 <p className="text-sm text-blue-100">Your workspace</p>
 <h1 className="text-2xl sm:text-3xl font-bold mt-2">Welcome to FieldHero</h1>
 <p className="mt-2 text-sm text-blue-100">Everything you need for your working day, in one place.</p>
 <Link href="/jobs" className="inline-flex items-center gap-2 mt-5 rounded-lg bg-white px-4 py-3 text-sm font-semibold text-blue-700">Open jobs <ArrowRight size={16}/></Link>
 </section>
 <section><h2 className="text-lg font-semibold mb-3">Quick access</h2>
 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
 {shortcuts.filter(s=>!s.management||management).map(s=><Link key={s.href} href={s.href} className="card p-4 flex items-center gap-3 hover:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-500">
 <span className="shrink-0 rounded-xl bg-blue-100 text-blue-700 p-3"><s.icon size={20}/></span>
 <div className="min-w-0 flex-1"><h3 className="font-semibold text-sm">{s.title}</h3><p className="text-sm text-slate-500 mt-1">{s.description}</p></div><ArrowRight size={16} className="shrink-0 text-slate-400"/>
 </Link>)}</div></section>
 </div>;
}
export default function HomePage(){return <AppShell><WorkspaceHome/></AppShell>;}
