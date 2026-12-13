import type {MetadataRoute} from "next";
export default function robots(): MetadataRoute.Robots {
 if(process.env.FIELDHERO_HQ_MODE==="1")return {rules:{userAgent:"*",disallow:"/"}};
 if(process.env.NEXT_PUBLIC_FIELDHERO_PLAY_MODE==="1")return {rules:{userAgent:"*",allow:"/"}};
 return {rules:{userAgent:"*",allow:["/$","/pricing","/privacy","/terms","/demo","/industries","/install","/download"],disallow:["/api/","/dashboard","/home","/jobs","/customers","/invoices","/quotes","/finance","/reports","/settings","/security","/payments","/subscriptions","/employees","/employee-performance","/data-export","/analytics","/schedule","/notifications","/inventory","/admin","/hq","/signatures","/customer-portal","/portal-management","/timesheets","/live-gps","/whatsapp-notifications","/announcements","/messages","/checklists","/leave","/scanner","/assistant","/support","/search","/onboarding","/offline-workspace.html","/offline.html","/offline-assistant.html","/login","/signup","/auth/"]},sitemap:"https://fieldhero-drab.vercel.app/sitemap.xml"};
}
