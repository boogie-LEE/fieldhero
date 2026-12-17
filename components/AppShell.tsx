"use client";
import { createContext,useContext,useState, useEffect, useRef, useMemo } from "react";
import Link,{useLinkStatus} from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home, LayoutDashboard, Users, Calendar, FileText, Receipt, UserCog,
  LogOut, Menu, X, Sparkles, Briefcase, Settings, BarChart3, Bell, Package, ShieldCheck, UserRound, ChevronDown, Megaphone, MessageSquare, ClipboardCheck, QrCode, Headphones, Bot,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ToastProvider } from "@/components/ui/Toast";
import {RecordDraftProvider} from "@/components/RecordDrafts";
import {labels,presets} from "@/lib/pilot-labels";
import ConnectionStatus from "@/components/ConnectionStatus";
import {Search} from "lucide-react";
import { disableAnnouncementPush } from "@/lib/announcement-push";
import {playMode} from "@/lib/play-mode";
import BillingNotices from "@/components/BillingNotices";
import { useBilling,BillingProvider } from "@/lib/use-billing";
import {WorkspaceProvider} from "@/lib/use-workspace";
import { featureForPage } from "@/lib/billing-plans";
import { useAnnouncements } from "@/lib/use-announcements";
import { BusinessProvider } from "@/lib/business-context";

const nav = [
  {href:"/messages",label:"Company messaging",icon:MessageSquare},
  {href:"/checklists",label:"Job checklists",icon:ClipboardCheck},
  {href:"/leave",label:"Leave & availability",icon:Calendar},
  {href:"/scanner",label:"QR & barcode lookup",icon:QrCode},
  {href:"/assistant",label:"AI assistant",icon:Bot},
  {href:"/support",label:"Support centre",icon:Headphones},
  {href:"/search",label:"Search records",icon:Search},
  {href:"/onboarding",label:"Getting started",icon:Sparkles},
  { href: "/security", label: "Security centre", icon: Settings },
  { href: "/announcements", label: "Company announcements", icon: Megaphone },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/schedule", label: "Scheduling", icon: Calendar },
  { href: "/analytics", label: "Business analytics", icon: BarChart3 },
  { href: "/portal-management", label: "Customer portal", icon: Users },
  {href:"/whatsapp-notifications",label:"WhatsApp automation",icon:MessageSquare},
  {href:"/live-gps",label:"Live shift GPS",icon:Calendar},
  { href: "/timesheets", label: "Employee timesheets", icon: Calendar },
  { href: "/inventory", label: "Inventory", icon: Package },
  { href: "/home", label: "Home", icon: Home },
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/customers", label: "Customers", icon: Users },
  { href: "/jobs", label: "Jobs", icon: Briefcase },
  { href: "/signatures", label: "Customer signatures", icon: FileText },
  { href: "/quotes", label: "Quotes", icon: FileText },
  { href: "/invoices", label: "Invoices", icon: Receipt },
  { href: "/employees", label: "Employees", icon: UserCog },
  { href: "/employee-performance", label: "Employee performance", icon: BarChart3 },
  { href: "/payments", label: "Payments", icon: Receipt },
  { href: "/subscriptions", label: "Subscriptions", icon: Receipt },
  { href: "/finance", label: "Expenses & payment history", icon: Receipt },
  { href: "/reports", label: "Finance & reports", icon: BarChart3 },
  { href: "/data-export", label: "Data export", icon: FileText },
  { href: "/settings", label: "Business settings", icon: Settings },
];

const primaryPages=["/dashboard","/jobs","/schedule","/customers","/quotes","/invoices","/search"];
const navGroups=[
 {label:"Work tools",pages:["/inventory","/portal-management"]},
 {label:"Team & communication",pages:["/employees","/timesheets","/leave","/notifications","/announcements"]},
 {label:"Finance & insights",pages:["/reports","/subscriptions"]},
 {label:"Optional tools",pages:["/scanner","/live-gps","/messages","/whatsapp-notifications"]},
 {label:"Tools & settings",pages:["/assistant","/settings","/security","/data-export"]},
 {label:"Help & setup",pages:["/onboarding","/support"]},
];

const relatedGroups=[
 ["/jobs","/schedule","/checklists"],["/quotes","/signatures"],["/customers","/portal-management"],
 ["/reports","/finance","/analytics","/payments"],["/employees","/timesheets","/leave","/employee-performance","/live-gps"],
 ["/notifications","/announcements","/messages","/whatsapp-notifications"],["/inventory","/scanner"],
];
const ShellContext=createContext(false);
function PendingLink(){const {pending}=useLinkStatus();return pending?<span role="status" aria-label="Loading page" className="fh-link-pending"/>:null;}
export default function AppShell({children}:{children:React.ReactNode}){
 const nested=useContext(ShellContext);
 if(nested)return <>{children}</>;
 return <WorkspaceProvider><BillingProvider><ShellContext.Provider value={true}><AppShellInner>{children}</AppShellInner></ShellContext.Provider></BillingProvider></WorkspaceProvider>;
}
function AppShellInner({ children }: { children: React.ReactNode }) {
  const {unread:announcementUnread}=useAnnouncements();
  const {billing,workspace,error:billingError}=useBilling();
  const path = usePathname();
  const router = useRouter();
  const feature=featureForPage(path);
  const billingExempt=["/subscriptions","/security","/payments","/data-export","/support"].includes(path);
  const allowed=!!billing?.active&&(feature==="core"||(feature==="pro"&&billing.pro)||(feature==="enterprise"&&billing.enterprise));
  const supabase = useMemo(()=>createClient(),[]);
  const [open, setOpen] = useState(false);
  const [search,setSearch]=useState("");
  const [createOpen,setCreateOpen]=useState(false);
  const [expanded,setExpanded]=useState<Record<string,boolean>>({});
  const [desktop,setDesktop]=useState(false);
  const sidebarRef=useRef<HTMLElement>(null);
  const opener=useRef<HTMLElement|null>(null);
  useEffect(()=>{const media=window.matchMedia("(min-width: 768px)");const update=()=>{setDesktop(media.matches);if(media.matches)setOpen(false)};update();media.addEventListener("change",update);return()=>media.removeEventListener("change",update)},[]);
  const [theme,setTheme]=useState<"system"|"light"|"dark">("system");
  useEffect(()=>{
    try { const saved=localStorage.getItem("fh-theme"); if(saved==="light"||saved==="dark") setTheme(saved); } catch {}
  },[]);
  useEffect(()=>{
    const media=window.matchMedia("(prefers-color-scheme: dark)");
    const apply=()=>document.documentElement.classList.toggle("fh-dark",theme==="dark"||(theme==="system"&&media.matches));
    apply(); media.addEventListener("change",apply);
    return ()=>media.removeEventListener("change",apply);
  },[theme]);
  const email=workspace?.email||"";
  const [profileOpen,setProfileOpen]=useState(false);
  const profileRef=useRef<HTMLDivElement>(null);
  useEffect(()=>{setProfileOpen(false)},[path]);
  useEffect(()=>{if(!profileOpen)return;const click=(e:PointerEvent)=>{if(e.target instanceof Node&&!profileRef.current?.contains(e.target))setProfileOpen(false)};const key=(e:KeyboardEvent)=>{if(e.key==="Escape")setProfileOpen(false)};document.addEventListener("pointerdown",click);document.addEventListener("keydown",key);return()=>{document.removeEventListener("pointerdown",click);document.removeEventListener("keydown",key)}},[profileOpen]);
  const memberRole=workspace?.role||"loading";
  const identity=workspace?workspace.userId+":"+workspace.id+":"+workspace.role:"";

  useEffect(() => { setOpen(false);setSearch("");setCreateOpen(false); }, [path]);
  const mobileOpen=open&&!desktop;
  const terminology=labels(workspace?.industry);
  const visibleNav=nav.map(n=>({...n,label:n.href==="/jobs"?terminology.jobs:n.href==="/customers"?terminology.customers:n.href==="/inventory"?terminology.stock:n.label})).filter(n=>["/inventory","/dashboard","/login","/jobs","/customers","/quotes","/invoices","/employees","/api/offline","/offline-workspace.html","/offline-workspace.js","/offline.html","/offline-notebook.js","/offline-assistant.html","/offline-assistant.js","/manifest.webmanifest","/sw.js","/reports"].includes(n.href)).filter(n=>!playMode||!["/payments","/subscriptions"].includes(n.href)).filter(n=>n.label.toLowerCase().includes(search.trim().toLowerCase())).filter(n=>!["/payments","/subscriptions","/data-export"].includes(n.href)||["owner","admin"].includes(memberRole)).filter(n=>["owner","admin","manager"].includes(memberRole)||["/messages","/checklists","/leave","/scanner","/support","/onboarding","/security","/announcements","/notifications","/schedule","/timesheets","/live-gps","/home","/dashboard","/jobs","/customers","/search"].includes(n.href));
  const isActive=(href:string)=>path===href||path.startsWith(href+"/");
  function navLinks(pages:string[]){return pages.map(href=>visibleNav.find(n=>n.href===href)).filter((n):n is (typeof nav)[number]=>!!n).map(n=><Link key={n.href} href={n.href} prefetch={primaryPages.includes(n.href)?undefined:false} onMouseEnter={()=>{if(!primaryPages.includes(n.href))router.prefetch(n.href)}} onFocus={()=>{if(!primaryPages.includes(n.href))router.prefetch(n.href)}} onClick={()=>setOpen(false)} aria-current={isActive(n.href)?"page":undefined} className={"fieldhero-nav flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium "+(isActive(n.href)?"bg-brand-50 text-brand-700":"text-slate-600 hover:bg-slate-100")}><n.icon className="h-[18px] w-[18px]"/><span className="min-w-0 flex-1">{n.label}</span><PendingLink/>{billing&&!["/subscriptions","/security","/payments","/data-export","/support"].includes(n.href)&&(!billing.active||(featureForPage(n.href)==="pro"&&!billing.pro)||(featureForPage(n.href)==="enterprise"&&!billing.enterprise))&&<span className="text-[10px] text-slate-500">Locked</span>}</Link>)}

  function openNavigation(){opener.current=document.activeElement instanceof HTMLElement?document.activeElement:null;setProfileOpen(false);setOpen(true)}
  useEffect(() => {
    if (!mobileOpen) return;
    const before=document.body.style.overflow;
    document.body.style.overflow="hidden";
    const panel=sidebarRef.current;
    const frame=requestAnimationFrame(()=>panel?.querySelector<HTMLElement>("button")?.focus());
    const close=(event:KeyboardEvent)=>{
      if(event.key==="Escape"){event.preventDefault();setOpen(false);return;}
      if(event.key!=="Tab"||!panel)return;
      const nodes=Array.from(panel.querySelectorAll<HTMLElement>("a[href],button:not([disabled]),input:not([disabled]),select:not([disabled])")).filter(x=>x.getClientRects().length>0);
      const first=nodes[0],last=nodes[nodes.length-1];if(!first)return;
      if(event.shiftKey&&(document.activeElement===first||!panel.contains(document.activeElement))){event.preventDefault();last.focus()}
      else if(!event.shiftKey&&(document.activeElement===last||!panel.contains(document.activeElement))){event.preventDefault();first.focus()}
    };
    window.addEventListener("keydown",close);
    return ()=>{cancelAnimationFrame(frame);document.body.style.overflow=before;window.removeEventListener("keydown",close);if(opener.current?.isConnected)opener.current.focus();opener.current=null};
  }, [mobileOpen]);
  useEffect(() => {
    if(!identity)return;void supabase.rpc("record_workspace_activity").then(()=>{});
  }, [supabase,identity]);

  async function logout() {
    try{localStorage.setItem("fh-offline-lock",String(Date.now()));}catch{}
    await disableAnnouncementPush().catch(()=>{});
    const result=await supabase.auth.signOut();
    if(result.error){window.alert("Unable to sign out. Check your connection and try again.");return;}
    window.location.replace("/login");
  }

  return (
    <ToastProvider>
      <BusinessProvider>
      <div className="min-h-screen flex bg-slate-50">
        <aside
          id="fh-sidebar" ref={sidebarRef} aria-label="Main navigation" role={mobileOpen?"dialog":undefined} aria-modal={mobileOpen?true:undefined}
          className={`fh-sidebar fixed z-50 left-0 w-64 max-w-[85vw] bg-white border-r border-slate-200 flex flex-col transition-transform duration-300 ease-out md:translate-x-0 md:visible ${
            open ? "translate-x-0 visible" : "-translate-x-full invisible"
          }`}
        >
          <div className="fh-sidebar-heading h-16 shrink-0 flex items-center justify-between px-5 border-b border-slate-100">
            <Link href="/dashboard" className="flex items-center gap-2">
              <img src="/fieldhero-icon.svg" alt="" width={36} height={36} />
              <span className="font-bold">FieldHero</span>
            </Link>
            <button
              aria-label="Close navigation"
              className="md:hidden p-3 rounded hover:bg-slate-100"
              onClick={() => setOpen(false)}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <nav aria-label="Workspace pages" className="fh-sidebar-scroll flex-1 min-h-0 p-3 overflow-y-auto"><input className="input mb-3" aria-label="Filter navigation" placeholder="Find a page..." value={search} onChange={e=>setSearch(e.target.value)}/>
            <p className="px-3 py-2 text-xs font-semibold text-slate-500">Daily work</p>
            {search.trim()?navLinks(visibleNav.map(n=>n.href)):navLinks(primaryPages)}
            {!search.trim()&&navGroups.map(group=>{const links=navLinks(group.pages);if(!links.length)return null;const show=!!search.trim()||(expanded[group.label]??group.pages.some(href=>isActive(href)||relatedGroups.some(g=>g.includes(href)&&g.some(isActive))));return <section key={group.label} className="fh-nav-group"><button type="button" className="fh-nav-group-trigger" aria-expanded={show} onClick={()=>{if(search.trim())setSearch("");setExpanded(old=>({...old,[group.label]:!show}))}}>{group.label}<ChevronDown size={16} className={show?"rotate-180":""}/></button>{show&&<div className="space-y-0.5">{links}</div>}</section>})}
            {!visibleNav.length&&<p className="p-3 text-sm text-slate-500">No matching pages.</p>}
          </nav>
          <div className="fh-sidebar-footer shrink-0 p-3 border-t border-slate-100">{!playMode&&(billing?.enterprise?<a href="/offline-workspace.html" className="btn-secondary w-full mb-2">Offline workspace</a>:<span className="block text-xs text-slate-500 px-3 py-2">Offline workspace · Enterprise</span>)}
            <div className="px-3 py-2 mb-1">
              <p className="text-xs text-slate-500">Signed in</p>
              <p className="text-sm font-medium truncate">{email}</p>
            </div>
            <button
              onClick={logout}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-slate-600 hover:bg-slate-100"
            >
              <LogOut className="h-[18px] w-[18px]" /> Sign out
            </button>
          </div>
        </aside>

        {mobileOpen && (
          <div
            className="fieldhero-overlay fixed inset-0 z-40 bg-slate-900/50 md:hidden" aria-hidden="true"
            onClick={() => setOpen(false)}
          />
        )}

        <div className="flex-1 md:ml-64 flex flex-col min-w-0" inert={mobileOpen?true:undefined}>
          <header className="fh-app-header bg-white/95 backdrop-blur sticky top-0 z-30 border-b border-slate-200 flex items-center px-3 sm:px-5 md:px-6 gap-3 sm:gap-5">
            <button
              aria-label="Open navigation"
              aria-expanded={mobileOpen} aria-controls="fh-sidebar"
              className="md:hidden p-3 -ml-2 rounded-lg hover:bg-slate-100"
              onClick={openNavigation}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex-1 min-w-0"><p className="hidden sm:block text-[11px] text-slate-500 leading-tight">Workspace</p><p className="font-semibold truncate leading-tight" title={workspace?.name||"FieldHero"}>{workspace?.name||"FieldHero"}</p></div><Link href="/notifications" className="fh-header-action relative" aria-label={announcementUnread?`Notification centre, ${announcementUnread} unread announcements`:"Notification centre"}><Bell size={20}/>{announcementUnread>0&&<span className="absolute -top-1 -right-1 rounded-full bg-red-600 text-white text-[10px] min-w-5 h-5 px-1 grid place-items-center">{announcementUnread>99?"99+":announcementUnread}</span>}</Link>
            {allowed&&["owner","admin","manager"].includes(memberRole)&&<details className="relative shrink-0" open={createOpen} onToggle={e=>setCreateOpen(e.currentTarget.open)}><summary className="btn-primary cursor-pointer list-none" aria-label="Create record">+ <span className="hidden sm:inline">Create</span></summary><div className="absolute right-0 top-full mt-2 w-48 rounded-xl border bg-white shadow-xl p-2 space-y-1">{[["/customers?new=1","Customer"],["/jobs?new=1","Job"],["/quotes?new=1","Quote"],["/invoices?new=1","Invoice"]].map(([href,label])=><Link key={href} href={href} onClick={e=>{setCreateOpen(false);if(path===href.split("?")[0]){e.preventDefault();window.dispatchEvent(new Event("fh-create-record"));}}} className="block p-3 rounded-lg hover:bg-slate-100">{label}</Link>)}</div></details>}<div className="relative shrink-0" ref={profileRef}>
              <button type="button" className="fh-profile-trigger" aria-label="Account menu" aria-expanded={profileOpen} aria-controls="fh-profile-menu" onClick={()=>setProfileOpen(v=>!v)}><span className="fh-profile-avatar">{email?email[0].toUpperCase():<UserRound size={23}/>}</span><ChevronDown size={15} className="hidden sm:block"/></button>
              {profileOpen&&<div id="fh-profile-menu" className="absolute right-0 top-full mt-3 w-64 max-w-[calc(100vw-24px)] rounded-2xl bg-white border border-slate-200 shadow-xl p-3 space-y-2">
                <div className="px-3 py-2 border-b border-slate-200"><p className="text-xs text-slate-500">Signed in</p><p className="text-sm font-semibold break-all">{email||"Account"}</p><p className="text-xs capitalize text-slate-500 mt-1">{memberRole==="loading"?"":memberRole}</p></div>
                <label className="block px-3 py-2 text-xs text-slate-500">Appearance<select className="input w-full" aria-label="Appearance" value={theme} onChange={e=>{const value=e.target.value;if(value==="system"||value==="light"||value==="dark"){setTheme(value);try{localStorage.setItem("fh-theme",value);}catch{}}}}><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label>{!playMode&&<details className="px-3 py-2 text-sm"><summary className="cursor-pointer font-medium">Install FieldHero</summary><p className="mt-2 text-xs text-slate-500">Use your browser menu to install the app or add it to your home screen. Open the installed app to use more screen space.</p></details>}<Link href="/security" className="flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-slate-50"><ShieldCheck size={18}/> Security centre</Link>
                {["owner","admin","manager"].includes(memberRole)&&<Link href="/settings" className="flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-slate-50"><Settings size={18}/> Business settings</Link>}
                <button type="button" className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-red-600" onClick={logout}><LogOut size={18}/> Sign out</button>
              </div>}
            </div>
          </header>
          <main className="flex-1 min-w-0 p-4 sm:p-6 md:p-8 max-w-[1400px] w-full mx-auto pb-24 md:pb-6"><div className="fieldhero-page space-y-4 sm:space-y-6"><ConnectionStatus/><div className="card p-3 text-sm">14-day beta · Sample data only · No payments. <a className="underline" href="/offline-workspace.html">Offline workspace</a></div>{!playMode&&billing?.plan==="trial"&&billing.trial_ends_at&&<div className="card fh-trial-notice p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2"><div><p className="font-semibold text-blue-600">7-day free trial · {Math.max(0,Math.ceil((Date.parse(billing.trial_ends_at)-Date.now())/86400000))} days remaining</p><p className="text-xs text-slate-500">Ends {new Date(billing.trial_ends_at).toLocaleString()}. No automatic charge.</p></div>{!playMode&&["owner","admin"].includes(memberRole)&&<Link href="/subscriptions" className="btn-secondary">View plans</Link>}</div>}{(billingExempt||allowed)?<div key={identity||"no-workspace"} data-fh-page-content className="space-y-4 sm:space-y-6"><RecordDraftProvider>{relatedGroups.filter(g=>g.some(isActive)).map((g,i)=><nav key={i} aria-label="Related workspace tools" className="flex flex-wrap gap-2">{g.filter(href=>!isActive(href)).map(href=>visibleNav.find(n=>n.href===href)).filter((n):n is (typeof nav)[number]=>!!n).map(n=><Link key={n.href} href={n.href} prefetch={false} className="btn-secondary text-xs">{n.label}{billing&&((featureForPage(n.href)==="pro"&&!billing.pro)||(featureForPage(n.href)==="enterprise"&&!billing.enterprise))?" · Locked":""}</Link>)}</nav>)}{children}</RecordDraftProvider></div>:!billing&&!billingError?<div role="status" className="space-y-3"><p className="text-sm text-slate-500">Checking your workspace access…</p><div className="card h-20 animate-pulse"/><div className="card h-32 animate-pulse"/></div>:<section className="card p-6 space-y-4"><h1 className="text-xl font-bold">{billingError?"Unable to verify access":playMode?"Workspace access unavailable":!billing?.active?"Subscription required":"Upgrade required"}</h1><p className="text-sm text-slate-500">{billingError?(playMode?"Refresh to check your workspace access.":"Refresh to check your subscription."):!billing?.active?playMode?"Your workspace records are preserved. Your current account does not have access to this feature.":"Your workspace records are preserved. Renew your business subscription to resume work.":playMode?"Your workspace does not currently have access to this feature.":feature==="enterprise"?"This feature is available on Enterprise.":"This feature is available on Pro and Enterprise."}</p>{playMode?<Link href="/support" className="btn-secondary">Contact account support</Link>:["owner","admin"].includes(memberRole)?<Link href="/subscriptions" className="btn-primary">View subscription plans</Link>:<p>Contact your employer to manage the business subscription.</p>}</section>}</div></main>
          <nav aria-label="Mobile navigation" className="fh-bottom md:hidden">{nav.filter(n=>["/dashboard","/jobs","/customers"].includes(n.href)).sort((a,b)=>["/dashboard","/jobs","/customers"].indexOf(a.href)-["/dashboard","/jobs","/customers"].indexOf(b.href)).map(n=><Link key={n.href} href={n.href} aria-current={path===n.href?"page":undefined}><n.icon size={20}/><span>{n.href==="/jobs"?terminology.jobs.split(" ")[0]:n.href==="/customers"?terminology.customers:n.label}</span><PendingLink/></Link>)}<button aria-expanded={mobileOpen} aria-controls="fh-sidebar" onClick={openNavigation}><Menu size={20}/><span>More</span></button></nav>
        </div>
      </div>
      </BusinessProvider>
    </ToastProvider>
  );
}
