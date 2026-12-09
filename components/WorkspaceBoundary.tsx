"use client";
import {usePathname} from "next/navigation";
import dynamic from "next/dynamic";
import {isWorkspaceRoute} from "@/lib/workspace-routes";
const Shell=dynamic(()=>import("@/components/AppShell"),{loading:()=> <div role="status" className="min-h-screen grid place-items-center text-sm text-slate-500">Opening FieldHero…</div>});
export default function WorkspaceBoundary({children}:{children:React.ReactNode}){
 const path=usePathname();
 return path&&isWorkspaceRoute(path)?<Shell>{children}</Shell>:children;
}
