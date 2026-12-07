import type {MetadataRoute} from "next";
export default function robots(): MetadataRoute.Robots {
 return {rules:{userAgent:"*",allow:["/$","/pricing","/privacy","/terms","/demo"],disallow:["/api/","/dashboard","/home","/jobs","/customers","/invoices","/quotes","/finance","/reports","/settings","/security","/payments","/subscriptions","/employees","/employee-performance","/data-export","/analytics","/schedule","/notifications","/inventory","/admin","/signatures","/customer-portal","/portal-management","/timesheets","/live-gps","/announcements","/messages","/checklists","/leave","/scanner","/assistant","/support","/onboarding","/offline-workspace.html","/offline.html","/offline-assistant.html","/login","/signup","/auth/"]},sitemap:"https://fieldhero-drab.vercel.app/sitemap.xml"};
}
