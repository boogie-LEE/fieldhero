import {notFound} from "next/navigation";import FounderLogin from "@/components/hq/Login";
export const dynamic="force-dynamic";export default function Page(){if(process.env.FIELDHERO_HQ_MODE!=="1")notFound();return <FounderLogin/>}
