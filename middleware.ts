import {pilotPath} from "@/lib/pilot-routes";
import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  if(process.env.NEXT_PUBLIC_SUPABASE_URL!=="https://eeadtdwzcwdjpcnwasie.supabase.co")return new Response("Beta environment unavailable",{status:503});
  const path=request.nextUrl.pathname;
  if(!pilotPath(path)){
    if(path.startsWith("/api/")||request.method!=="GET")return new Response("Unavailable in beta",{status:403});
    return Response.redirect(new URL("/dashboard",request.url),307);
  }
  const response=await updateSession(request);
  response.headers.set("X-Robots-Tag","noindex, nofollow");
  response.headers.set("X-FieldHero-Pilot","20d");
  if (path==="/sw.js" || path==="/manifest.webmanifest" || path.startsWith("/offline-") || path==="/pilot-copy.json")
    response.headers.set("Cache-Control","no-cache, must-revalidate");
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
