import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

function safeNextPath(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\x00-\x1f]/.test(value)) return "/dashboard";
  return value;
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

  if (code) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return NextResponse.redirect(new URL(next, origin));
    } catch (error) {
      console.error("FieldHero auth callback failed:", error);
    }
  }

  const errorUrl = new URL("/login", origin);
  errorUrl.searchParams.set(
    "authError",
    "Your confirmation link could not be completed. It may have expired. Please request a new link or try signing in."
  );
  return NextResponse.redirect(errorUrl);
}
