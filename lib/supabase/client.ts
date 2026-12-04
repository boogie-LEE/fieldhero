import { createBrowserClient } from "@supabase/ssr";
import { getSupabasePublicConfig } from "@/lib/supabase/config";

export const createClient = () => {
  const { url, key } = getSupabasePublicConfig();
  return createBrowserClient(url, key, { auth: { experimental: { passkey: true } } });
};
