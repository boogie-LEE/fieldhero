import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {playMode,playBlockedPath} from "@/lib/play-mode";
import {classifySessionError} from "@/lib/supabase/session-errors";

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
  if (["/pilot-pass","/api/payments/webhook","/robots.txt","/sitemap.xml","/customer-import-template.csv","/offline.html","/offline-notebook.js","/offline-workspace.html","/offline-workspace.js","/offline-stock.js","/pilot-copy.json","/offline-assistant.html","/offline-assistant.js","/sw.js","/manifest.webmanifest","/.well-known/assetlinks.json","/customer-portal","/api/customer-portal"].includes(request.nextUrl.pathname)) return NextResponse.next();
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
  // Keep every cookie mutation, including chunked refresh tokens and expirations,
  // when the middleware must create a redirect or JSON response.
  function withSessionCookies(next:NextResponse) {
    for(const cookie of response.cookies.getAll())next.cookies.set(cookie);
    return next;
  }
  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() { return request.cookies.getAll(); },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        cookiesToSet.forEach(({name,value})=>request.cookies.set(name,value));
        const next=withSessionCookies(NextResponse.next({request}));
        cookiesToSet.forEach(({name,value,options})=>next.cookies.set(name,value,options));
        response=next;
      },
    },
  });
  const apiOrWrite=path.startsWith("/api/")||!["GET","HEAD"].includes(request.method);
  function unavailable(){
    if(isPublicAuthRoute)return response;
    return withSessionCookies(apiOrWrite
      ?NextResponse.json({error:"Authentication unavailable. Please retry."},{status:503,headers:{"Cache-Control":"no-store"}})
      :new NextResponse("Authentication temporarily unavailable. Refresh to try again.",{status:503,headers:{"Cache-Control":"no-store","Retry-After":"10"}}));
  }

  let user = null;
  try {
    const { data, error } = await supabase.auth.getUser();
    const state=classifySessionError(error);
    if(state==="unavailable"){
      // Avoid logging provider error text that may contain sensitive request details.
      console.error("FieldHero authentication temporarily unavailable");
      return unavailable();
    }
    user = state==="ok"?data.user:null;
  } catch {
    console.error("FieldHero could not contact Supabase during session refresh");
    return unavailable();
  }

  if (!user && !isPublicAuthRoute && path !== "/") {
    if(apiOrWrite)return withSessionCookies(NextResponse.json({error:"Authentication required"},{status:401,headers:{"Cache-Control":"no-store"}}));
    const url = request.nextUrl.clone();
    url.pathname = hq?"/hq/login":"/login";
    url.search = "";
    return withSessionCookies(NextResponse.redirect(url));
  }

  if (user && isLoginOrSignup) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return withSessionCookies(NextResponse.redirect(url));
  }

  return response;
}
