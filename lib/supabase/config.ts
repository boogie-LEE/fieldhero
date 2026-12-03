export type SupabasePublicConfig = {
  url: string;
  key: string;
};

export function getSupabasePublicConfig(): SupabasePublicConfig {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !key) {
    throw new Error(
      "FieldHero is not connected to Supabase. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) to your hosting environment, then redeploy."
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL is not a valid URL. Copy the Project URL from Supabase → Project Settings → API."
    );
  }

  const isLocalDevelopment =
    parsedUrl.protocol === "http:" &&
    (parsedUrl.hostname === "localhost" || parsedUrl.hostname === "127.0.0.1");

  if (parsedUrl.protocol !== "https:" && !isLocalDevelopment) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL must use HTTPS. Copy the Project URL from Supabase → Project Settings → API."
    );
  }

  if (
    key === "your_supabase_anon_key" ||
    key === "your_supabase_publishable_key"
  ) {
    throw new Error(
      "The Supabase API key is still the example placeholder. Add the real anon or publishable key from your Supabase project."
    );
  }

  return { url: parsedUrl.origin, key };
}

export function getAuthErrorMessage(error: unknown): string {
  const message =
    error instanceof Error ? error.message : String(error ?? "Unknown error");
  const lower = message.toLowerCase();

  if (
    lower.includes("failed to fetch") ||
    lower.includes("fetch failed") ||
    lower.includes("networkerror") ||
    lower.includes("load failed") ||
    lower.includes("err_name_not_resolved")
  ) {
    return "FieldHero cannot reach Supabase. Check your internet connection and confirm that NEXT_PUBLIC_SUPABASE_URL and the public API key in your hosting environment belong to the same active Supabase project. After changing Vercel environment variables, redeploy the app.";
  }
  if (lower.includes("invalid login credentials")) {
    return "The email address or password is incorrect. Check both details or use Forgot password.";
  }
  if (lower.includes("email not confirmed")) {
    return "Your email address has not been confirmed yet. Open the confirmation email from Supabase, then try signing in again.";
  }
  if (lower.includes("user already registered")) {
    return "An account already exists with this email address. Sign in instead, or use Forgot password.";
  }

  return message || "Something went wrong. Please try again.";
}
