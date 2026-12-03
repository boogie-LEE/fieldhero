"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard, Users, Calendar, FileText, Receipt, UserCog,
  LogOut, Menu, X, Sparkles, Briefcase, Settings, BarChart3,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ToastProvider } from "@/components/ui/Toast";
import { BusinessProvider } from "@/lib/business-context";

const nav = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/customers", label: "Customers", icon: Users },
  { href: "/jobs", label: "Jobs", icon: Briefcase },
  { href: "/quotes", label: "Quotes", icon: FileText },
  { href: "/invoices", label: "Invoices", icon: Receipt },
  { href: "/employees", label: "Employees", icon: UserCog },
  { href: "/payments", label: "Payments (test)", icon: Receipt },
  { href: "/reports", label: "Financial reports", icon: BarChart3 },
  { href: "/settings", label: "Business settings", icon: Settings },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const supabase = createClient();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [memberRole, setMemberRole] = useState("loading");

  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);
  useEffect(() => {
    async function loadAccount() {
      const { data } = await supabase.auth.getUser();
      setEmail(data.user?.email || "");
      if (!data.user) return;
      const { data: membership } = await supabase
        .from("business_members")
        .select("role")
        .eq("user_id", data.user.id)
        .limit(1)
        .maybeSingle();
      setMemberRole(membership?.role || "employee");
    }
    loadAccount();
  }, []);

  async function logout() {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <ToastProvider>
      <BusinessProvider>
      <div className="min-h-screen flex bg-slate-50">
        <aside
          className={`fixed z-40 inset-y-0 left-0 w-64 max-w-[85vw] bg-white border-r border-slate-200 flex flex-col transition-transform duration-300 ease-out md:translate-x-0 md:visible ${
            open ? "translate-x-0 visible" : "-translate-x-full invisible"
          }`}
        >
          <div className="h-16 flex items-center justify-between px-5 border-b border-slate-100">
            <Link href="/dashboard" className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-brand-600 flex items-center justify-center">
                <Sparkles className="h-4 w-4 text-white" />
              </div>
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
          <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
            {nav.filter((n) => n.href !== "/payments" || ["owner", "admin"].includes(memberRole)).filter((n) => ["owner", "admin", "manager"].includes(memberRole) || ["/dashboard", "/jobs", "/customers"].includes(n.href)).map((n) => {
              const active = path === n.href || path.startsWith(n.href + "/");
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  className={`fieldhero-nav flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium transition ${
                    active
                      ? "bg-brand-50 text-brand-700"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <n.icon className="h-[18px] w-[18px]" />
                  {n.label}
                </Link>
              );
            })}
          </nav>
          <div className="p-3 border-t border-slate-100">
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

        {open && (
          <div
            className="fieldhero-overlay fixed inset-0 z-30 bg-slate-900/40 md:hidden"
            onClick={() => setOpen(false)}
          />
        )}

        <div className="flex-1 md:ml-64 flex flex-col min-w-0">
          <header className="h-16 bg-white/80 backdrop-blur sticky top-0 z-20 border-b border-slate-200 flex items-center px-4 md:px-6 gap-3">
            <button
              aria-label="Open navigation"
              aria-expanded={open}
              className="md:hidden p-3 -ml-2 rounded-lg hover:bg-slate-100"
              onClick={() => setOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="md:hidden font-semibold">FieldHero</span>
            <div className="flex-1" />
            <div className="w-8 h-8 rounded-full bg-brand-100 text-brand-700 grid place-items-center text-xs font-bold">
              {email?.[0]?.toUpperCase() || "U"}
            </div>
          </header>
          <main className="flex-1 min-w-0 p-3 sm:p-4 md:p-6 max-w-[1400px] w-full mx-auto"><div key={path} className="fieldhero-page">{children}</div></main>
        </div>
      </div>
      </BusinessProvider>
    </ToastProvider>
  );
}
