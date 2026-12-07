import type {MetadataRoute} from "next";
export default function robots(): MetadataRoute.Robots {
 return {rules:{userAgent:"*",allow:"/$",disallow:["/api/","/dashboard","/home","/jobs","/customers","/invoices","/quotes","/finance","/reports","/settings","/security","/payments","/subscriptions","/employees","/analytics","/schedule","/notifications","/inventory","/admin","/signatures","/customer-portal","/portal-management","/timesheets","/announcements","/messages","/checklists","/leave","/scanner","/assistant","/support","/onboarding","/offline-workspace.html","/offline.html","/login","/signup","/auth/"]},sitemap:"https://fieldhero-drab.vercel.app/sitemap.xml"};
}
