import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json({ error: "Authentication required" }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceRoleKey) {
    return json({ error: "The invitation service is not configured." }, 500);
  }

  const token = authorization.slice("Bearer ".length);
  const callerClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await callerClient.auth.getUser(token);
  if (authError || !authData.user) return json({ error: "Your session is invalid. Sign in again." }, 401);

  let payload: { email?: string; role?: string };
  try {
    payload = await request.json();
  } catch {
    return json({ error: "A valid JSON request is required." }, 400);
  }

  const email = String(payload.email ?? "").trim().toLowerCase();
  const role = String(payload.role ?? "employee").toLowerCase();
  if (email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Enter a valid email address." }, 400);
  if (!["employee", "manager"].includes(role)) return json({ error: "Choose a valid employee role." }, 400);

  const admin = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: memberships, error: membershipError } = await admin
    .from("business_members")
    .select("business_id, role")
    .eq("user_id", authData.user.id);

  if (membershipError) return json({ error: membershipError.message }, 500);
  const allowed = (memberships ?? []).filter((membership) =>
    ["owner", "admin", "manager"].includes(membership.role)
  );
  if (allowed.length === 0) return json({ error: "You do not have permission to invite employees." }, 403);
  if (allowed.length > 1) return json({ error: "Your account belongs to more than one business. Select a workspace before inviting." }, 409);

  if(role==="manager"&&!["owner","admin"].includes(allowed[0].role)) return json({error:"Only an owner or administrator can invite managers."},403);
  const businessId = allowed[0].business_id;
  const entitlement=await callerClient.rpc("billing_feature_allowed",{p_business:businessId,p_feature:"core"});
  if(entitlement.error||entitlement.data!==true)return json({error:"Your business needs an active trial or subscription before inviting staff."},403);
  const { data: employee, error: employeeError } = await admin
    .from("employees")
    .select("id, active,email")
    .eq("business_id", businessId)
    .ilike("email", email)
    .maybeSingle();

  if (employeeError) return json({ error: employeeError.message }, 500);
  if (!employee || employee.active !== true || String(employee.email||"").toLowerCase()!==email) {
    return json({ error: "Add an active employee profile with this email address before sending an invitation." }, 400);
  }

  if (email === (authData.user.email ?? "").toLowerCase()) {
    return json({ error: "You cannot invite your own account." }, 400);
  }

  const { data: existingInvite, error: inviteLookupError } = await admin
    .from("business_invites")
    .upsert({
      business_id: businessId,
      email,
      role,
      invited_by: authData.user.id,
      expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      accepted_at: null,
    }, { onConflict: "business_id,email" })
    .select("id")
    .single();

  if (inviteLookupError || !existingInvite) {
    return json({ error: inviteLookupError?.message ?? "Could not create the invitation." }, 500);
  }

  const { error: sendError } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { fieldhero_invite_id: existingInvite.id },
    redirectTo: "https://fieldhero-drab.vercel.app/accept-invite",
  });

  if (sendError) {
    await admin.from("business_invites").delete().eq("id", existingInvite.id);
    return json({ error: sendError.message }, 400);
  }

  return json({ success: true, message: "Invitation sent. The employee must accept the email invitation to access this workspace." });
});
