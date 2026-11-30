import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// NextSlot's own iKhokha account (platform billing) is stored under this
// tenant id and may be saved by a SuperAdmin or the platform owner.
const PLATFORM_TENANT = "platform";

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing Authorization header");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    // Verify caller is authenticated
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) throw new Error("Unauthorized");

    const body = await req.json();
    const { app_id, app_key, mode = "test", tenant_id } = body as {
      app_id: string;
      app_key?: string;
      mode: "live" | "test";
      tenant_id: string;
    };

    const appId  = String(app_id ?? "").trim();
    const appKey = String(app_key ?? "").trim();

    if (!appId) throw new Error("app_id is required");
    if (!["live", "test"].includes(mode)) throw new Error("mode must be live or test");
    if (!tenant_id?.trim()) throw new Error("tenant_id is required");

    // Who may save: the tenant's owner (or the legacy UUID-as-tenant pattern),
    // or a SuperAdmin / platform owner for the platform's own account.
    const adminClient = createClient(supabaseUrl, supabaseServiceKey);
    let allowed = false;
    if (tenant_id === PLATFORM_TENANT) {
      const [{ data: isSuperAdmin }, { data: isPlatformOwner }] = await Promise.all([
        userClient.rpc("is_super_admin"),
        userClient.rpc("is_platform_owner"),
      ]);
      allowed = !!isSuperAdmin || !!isPlatformOwner;
    } else {
      const { data: tenant, error: tenantError } = await adminClient
        .from("tenants")
        .select("id")
        .eq("id", tenant_id)
        .eq("owner_id", user.id)
        .maybeSingle();
      allowed = (!tenantError && !!tenant) || tenant_id === user.id;
    }

    if (!allowed) {
      throw new Error("Forbidden: you do not own this tenant");
    }

    // The app key is stored encrypted and read back only by the iKhokha
    // functions via get_tenant_secret. A blank key keeps the one saved.
    if (appKey) {
      const { error: secretErr } = await adminClient.rpc("upsert_tenant_secret", {
        p_tenant_id: tenant_id,
        p_key:       "ikhokha_app_key",
        p_value:     appKey,
      });
      if (secretErr) {
        console.error("[save-ikhokha-keys] secret write failed:", secretErr);
        throw new Error("Failed to save the app key");
      }
    } else {
      const { data: hasKey, error: existsErr } = await adminClient.rpc("tenant_secret_exists", {
        p_tenant_id: tenant_id,
        p_key:       "ikhokha_app_key",
      });
      if (existsErr) throw existsErr;
      if (!hasKey) throw new Error("app_key is required");
    }

    const now = new Date().toISOString();
    const rows = [
      { tenant_id, key: "ikhokha_app_id",  value: appId,              updated_at: now },
      { tenant_id, key: "ikhokha_app_key", value: "vault:configured", updated_at: now },
      { tenant_id, key: "ikhokha_mode",    value: mode,               updated_at: now },
      { tenant_id, key: "ikhokha_enabled", value: "true",             updated_at: now },
    ];

    const { error } = await adminClient
      .from("app_settings")
      .upsert(rows, { onConflict: "tenant_id,key" });

    if (error) throw error;

    return new Response(
      JSON.stringify({ success: true }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ success: false, error: err.message ?? "Unknown error" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
