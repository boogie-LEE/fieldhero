import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {playMode,playBlockedPath} from "@/lib/play-mode";

export async function updateSession(request: NextRequest) {
  const pathname=request.nextUrl.pathname;
  const hq=process.env.FIELDHERO_HQ_MODE==="1";
  const hqPath=pathname==="/hq"||pathname.startsWith("/hq/");
  if(hq&&playMode)return new NextResponse("Not found",{status:404});
  if(hq){if(pathname==="/"){const url=request.nextUrl.clone();url.pathname="/hq";url.search="";return NextResponse.redirect(url)}if(!hqPath&&pathname!=="/robots.txt")return new NextResponse("Not found",{status:404});}
  else if(hqPath||(!playMode&&(pathname==="/admin"||pathname.startsWith("/admin/"))))return new NextResponse("Not found",{status:404,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow"}});
  if(playMode && playBlockedPath(pathname)){
    if(!["GET","HEAD"].includes(request.method))return new NextResponse("Unavailable on this application", {status:403});
    const url=request.nextUrl.clone();url.pathname="/play-access";url.search="";return NextResponse.redirect(url);
  }
  // Webhook authenticates its own signed requests; public SEO files contain no private data.
  if (["/api/payments/webhook","/robots.txt","/sitemap.xml","/customer-import-template.csv","/offline.html","/offline-notebook.js","/offline-workspace.html","/offline-workspace.js","/offline-assistant.html","/offline-assistant.js","/sw.js","/manifest.webmanifest","/.well-known/assetlinks.json","/customer-portal","/api/customer-portal"].includes(request.nextUrl.pathname)) return NextResponse.next();
  if (["/","/pricing","/demo","/privacy","/terms","/paia","/account-deletion","/play-access","/.well-known/fieldhero-play.json","/install","/download","/download/android-status","/download/qr","/social-preview","/pwa-icons/180","/pwa-icons/192","/pwa-icons/512","/pwa-icons/1024","/pwa-icons/maskable"].includes(request.nextUrl.pathname)) return NextResponse.next();
  if (request.nextUrl.pathname === "/industries" || /^\/industries\/(plumbing|electrical|cleaning|maintenance)$/.test(request.nextUrl.pathname)) return NextResponse.next();
  const path = request.nextUrl.pathname;
  const isLoginOrSignup = path === "/login" || path === "/signup";
  const isPublicAuthRoute =
    isLoginOrSignup || (hq && path==="/hq/login") ||
    path === "/privacy" || path === "/terms" || path === "/pricing" || path === "/demo" ||
    path === "/forgot-password" ||
    path === "/accept-invite" ||
    path === "/auth/callback";

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    console.error(
      "FieldHero Supabase configuration is missing. Set NEXT_PUBLIC_SUPABASE_URL and a public Supabase key."
    );
    return isPublicAuthRoute ? NextResponse.next({ request }) : new NextResponse("Authentication service unavailable", {status:503});
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      get(name: string) {
        return request.cookies.get(name)?.value;
      },
      set(name: string, value: string, options: any) {
        request.cookies.set({ name, value, ...options });
        response = NextResponse.next({ request });
        response.cookies.set({ name, value, ...options });
      },
      remove(name: string, options: any) {
        request.cookies.set({ name, value: "", ...options });
        response = NextResponse.next({ request });
        response.cookies.set({ name, value: "", ...options });
      },
    },
  });

  let user = null;
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error) console.error("FieldHero session refresh failed:", error.message);
    user = data.user;
  } catch (error) {
    console.error("FieldHero could not contact Supabase during session refresh");
    if(isPublicAuthRoute) return response;
    const url=request.nextUrl.clone();url.pathname=hq?"/hq/login":"/login";url.search="";
    if(path.startsWith("/api/") || !["GET","HEAD"].includes(request.method)) return NextResponse.json({error:"Authentication unavailable"},{status:503});
    return NextResponse.redirect(url);
  }

  if (!user && !isPublicAuthRoute && path !== "/") {
    if(path.startsWith("/api/") || !["GET","HEAD"].includes(request.method)) return NextResponse.json({error:"Authentication required"},{status:401});
    const url = request.nextUrl.clone();
    url.pathname = hq?"/hq/login":"/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (user && isLoginOrSignup) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}
