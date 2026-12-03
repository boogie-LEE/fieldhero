export type SupabasePublicConfig = {
  url: string;
  key: string;
};

/**
 * Read the public Supabase connection settings in one place.
 * A publishable key is supported alongside the legacy anon key.
 */
export function getSupabasePublicConfig(): SupabasePublicConfig {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !key) {
    throw new Error(
      "FieldHero is not connected to Supabase. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) to your deployment environment, then redeploy."
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error(
      "The NEXT_PUBLIC_SUPABASE_URL is not a valid URL. Copy the Project URL from Supabase → Project Settings → API."
    );
  }

  if (
    parsedUrl.protocol !== "https:" ||
    !parsedUrl.hostname.endsWith(".supabase.co")
  ) {
    throw new Error(
      "The NEXT_PUBLIC_SUPABASE_URL does not look like a Supabase project URL. Use the HTTPS Project URL from Supabase → Project Settings → API."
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

/** Convert browser/network failures into instructions a user can act on. */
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
