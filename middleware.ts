import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  if(process.env.NEXT_PUBLIC_SUPABASE_URL!=="https://eeadtdwzcwdjpcnwasie.supabase.co")return new Response("Beta environment unavailable",{status:503});
  const path=request.nextUrl.pathname;
  if(!["/pilot-pass","/inventory","/dashboard","/login","/jobs","/customers","/quotes","/invoices","/employees","/api/offline","/offline-workspace.html","/offline-workspace.js","/offline-stock.js","/pilot-copy.json","/offline.html","/offline-notebook.js","/offline-assistant.html","/offline-assistant.js","/manifest.webmanifest","/sw.js","/reports"].includes(path)){
    if(path.startsWith("/api/")||request.method!=="GET")return new Response("Unavailable in beta",{status:403});
    return Response.redirect(new URL("/dashboard",request.url),307);
  }
  const response=await updateSession(request);
  response.headers.set("X-Robots-Tag","noindex, nofollow");
  response.headers.set("X-FieldHero-Pilot","20d");
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
