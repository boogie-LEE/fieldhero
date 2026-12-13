import {requireFounder} from "@/lib/hq/authorize";import {redirect} from "next/navigation";import FounderMfa from "@/components/hq/Mfa";
export const dynamic="force-dynamic";export default async function Page(){const r=await requireFounder(false);if(r.aal==="aal2")redirect("/hq");return <FounderMfa/>}
