import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { randomUUID } from "node:crypto";

export const runtime = "nodejs";
const origin = "https://fieldhero-drab.vercel.app";
function reply(message: string, status = 400) { return NextResponse.json({ error: message }, { status }); }

export async function POST(request: Request) {
  if (request.headers.get("origin") !== origin) return reply("Invalid origin", 403);
  if (process.env.FIELDHERO_LIVE_BILLING === "true") return reply("Sandbox checkout is disabled in live billing mode", 403);
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret?.startsWith("sk_test_")) return reply("Paystack test secret is not configured", 503);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) return reply("Sign in first", 401);
  const { data: member } = await supabase.from("business_members").select("role").eq("user_id", user.id).in("role", ["owner","admin"]).limit(1).maybeSingle();
  if (!member) return reply("Owner or admin access required", 403);
  try {
    const body = await request.json();
    if (body.action === "verify") {
      if (typeof body.reference !== "string" || !/^fh-test-[a-f0-9-]{36}$/.test(body.reference)) return reply("Invalid reference");
      const response = await fetch("https://api.paystack.co/transaction/verify/" + encodeURIComponent(body.reference), { headers: { Authorization: "Bearer " + secret }, cache: "no-store" });
      const result = await response.json();
      const data = result.data;
      if (!response.ok || !result.status || data?.metadata?.user_id !== user.id || data?.reference !== body.reference || data?.domain !== "test" || data?.amount !== 1000 || data?.currency !== "ZAR") return reply("Test transaction could not be verified");
      return NextResponse.json({ verified: data.status === "success", status: data.status });
    }
    if (body.action !== "initialize") return reply("Invalid action");
    const reference = "fh-test-" + randomUUID();
    const response = await fetch("https://api.paystack.co/transaction/initialize", { method: "POST", headers: { Authorization: "Bearer " + secret, "Content-Type": "application/json" }, body: JSON.stringify({ email: user.email, amount: 1000, currency: "ZAR", reference, callback_url: origin + "/payments", metadata: { user_id: user.id, purpose: "sandbox_test" } }), cache: "no-store" });
    const result = await response.json();
    if (!response.ok || !result.status || typeof result.data?.authorization_url !== "string") return reply("Paystack could not initialize checkout", 502);
    const url = new URL(result.data.authorization_url);
    if (url.protocol !== "https:" || url.hostname !== "checkout.paystack.com") return reply("Unexpected checkout URL", 502);
    return NextResponse.json({ url: url.href });
  } catch { return reply("Payment gateway request failed", 502); }
}
