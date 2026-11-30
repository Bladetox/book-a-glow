/**
 * ikhokha-checkout
 * Creates an iKhokha paylink for a booking deposit, balance, or full payment.
 *
 * Callable by guests (anon key) and signed-in users; auth is optional, as in
 * yoco-checkout. The booking UUID, scoped to the tenant, is the implicit auth.
 *
 * Request body:
 *   tenant_id      string   – tenant slug (e.g. "juststart")
 *   booking_id     string   – UUID of the booking row
 *   payment_type   string   – "deposit" | "balance" | "full"
 *   description    string   – shown on iKhokha checkout page (optional)
 *
 * The amount is read from the booking row and the redirect URLs are built
 * from the tenant record. amount_cents, return_url, failure_url and
 * cancel_url are ignored if sent.
 *
 * Returns:
 *   { success: true, paylink_url: string, paylink_id: string, transaction_id: string }
 */

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const IK_API_ENDPOINT = "https://api.ikhokha.com/public-api/v1/api/payment";
const IK_API_PATH     = "/public-api/v1/api/payment";

function jsStringEscape(str: string): string {
  return str
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/'/g, "\\'")
    .replace(/\u0000/g, "\\0");
}

// The tenant's iKhokha app key, stored encrypted by save-ikhokha-keys and
// read only through the get_tenant_secret RPC.
async function getIkhokhaAppKey(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  tenantId: string
): Promise<string | null> {
  const { data, error } = await supabase.rpc("get_tenant_secret", {
    p_tenant_id: tenantId,
    p_key:       "ikhokha_app_key",
  });
  if (error) throw error;
  return typeof data === "string" && data.trim() !== "" ? data : null;
}

async function buildSignature(
  appKey: string,
  path: string,
  bodyStr: string
): Promise<string> {
  const payload = jsStringEscape(path + bodyStr);
  const encoder = new TextEncoder();

  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(appKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const sig = await crypto.subtle.sign(
    "HMAC",
    cryptoKey,
    encoder.encode(payload)
  );

  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl        = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabaseAnonKey    = Deno.env.get("SUPABASE_ANON_KEY")!;

    // ── 1. Optional auth (mirrors yoco-checkout / payfast-checkout) ───────
    // The public booking page calls this as a guest with the anon key as
    // bearer, so there is no user. Guests use the unguessable booking UUID
    // (scoped to the tenant below) as implicit auth; a signed-in user is
    // only used for the ownership check in step 3.
    const authHeader = req.headers.get("Authorization");
    let authedUserId: string | null = null;
    if (authHeader) {
      const userClient = createClient(supabaseUrl, supabaseAnonKey, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: { user } } = await userClient.auth.getUser();
      if (user) authedUserId = user.id;
    }

    // ── 2. Parse & validate input ──────────────────────────────────────────
    // amount_cents, return_url, failure_url and cancel_url are still accepted
    // from older clients but ignored: the amount comes from the booking row
    // and the redirect URLs from the tenant record (step 5).
    const body = await req.json();
    const {
      tenant_id,
      booking_id,
      payment_type = "deposit",
      amount_cents,
      description,
    } = body as {
      tenant_id:     string;
      booking_id:    string;
      payment_type:  "deposit" | "balance" | "full";
      amount_cents?: number;
      description?:  string;
    };

    if (!tenant_id)                    throw new Error("tenant_id is required");
    if (!booking_id)                   throw new Error("booking_id is required");
    if (!["deposit", "balance", "full"].includes(payment_type))
                                       throw new Error("payment_type must be deposit | balance | full");

    const adminClient = createClient(supabaseUrl, supabaseServiceKey);

    // Resolve the payable amount from the tenant-scoped booking row.
    // Never trust amount_cents supplied by the browser.
    const { data: booking, error: bookingError } = await adminClient
      .from("bookings")
      .select("id, tenant_id, client_id, total_amount, deposit_amount, balance_due, deposit_paid, final_payment_paid")
      .eq("id", booking_id)
      .eq("tenant_id", tenant_id)
      .maybeSingle();

    if (bookingError) throw bookingError;
    if (!booking) throw new Error("Booking not found for this tenant");

    let expectedAmount: number;
    if (payment_type === "balance") {
      if (!booking.deposit_paid) throw new Error("A balance payment is only available after the deposit is paid");
      expectedAmount = Number(booking.balance_due) > 0
        ? Number(booking.balance_due)
        : Math.max(0, Number(booking.total_amount) - Number(booking.deposit_amount));
    } else if (payment_type === "full") {
      if (booking.final_payment_paid) throw new Error("Final payment already made");
      expectedAmount = Number(booking.total_amount);
    } else {
      if (booking.deposit_paid) throw new Error("Deposit already paid");
      expectedAmount = Number(booking.deposit_amount);
    }

    const expectedAmountCents = Math.round(expectedAmount * 100);
    if (!Number.isFinite(expectedAmountCents) || expectedAmountCents <= 0) {
      throw new Error("The calculated payment amount is invalid");
    }
    if (amount_cents != null && Number(amount_cents) !== expectedAmountCents) {
      console.warn("[ikhokha-checkout] ignoring client amount that differs from booking amount", {
        booking_id,
        requested_amount_cents: amount_cents,
        expected_amount_cents: expectedAmountCents,
      });
    }
    const checkoutAmountCents = expectedAmountCents;

    const { data: tenantRow, error: tenantError } = await adminClient
      .from("tenants")
      .select("id, owner_id, custom_domain, subdomain")
      .eq("id", tenant_id)
      .maybeSingle();

    if (tenantError) throw tenantError;
    if (!tenantRow) throw new Error("Tenant not found");

    // ── 3. Ownership check, only when a user is signed in ──────────────────
    // A signed-in caller must be the booking's client or the tenant owner
    // (admin-initiated checkout; tenant_id === user id is the legacy
    // UUID-keyed tenant). Balance requests are admin-initiated and skip the
    // client check, as in yoco-checkout.
    if (
      payment_type !== "balance" &&
      authedUserId &&
      booking.client_id &&
      booking.client_id !== authedUserId &&
      tenantRow.owner_id !== authedUserId &&
      tenant_id !== authedUserId
    ) {
      throw new Error("Not your booking");
    }

    // ── 4. Fetch iKhokha credentials using tenant slug ─────────────────────
    // The app key is stored encrypted (save-ikhokha-keys); app_settings only
    // holds the vault:configured marker for it.
    const { data: settingsRows, error: settingsErr } = await adminClient
      .from("app_settings")
      .select("key, value")
      .eq("tenant_id", tenant_id)
      .in("key", ["ikhokha_app_id", "ikhokha_mode", "requires_deposit"]);

    if (settingsErr) throw settingsErr;

    const settings: Record<string, string> = {};
    for (const row of settingsRows ?? []) settings[row.key] = row.value;

    const appId  = settings.ikhokha_app_id;
    const appKey = await getIkhokhaAppKey(adminClient, tenant_id);
    const mode   = (settings.ikhokha_mode ?? "live") as "live" | "test";

    if (!appId || !appKey)
      throw new Error("iKhokha credentials not configured for this tenant");

    if (payment_type === "deposit" && settings.requires_deposit !== "true") {
      throw new Error("This business requires full payment at booking");
    }

    // ── 5. Derive webhook callback + redirect URLs ─────────────────────────
    const callbackUrl = `${supabaseUrl}/functions/v1/ikhokha-webhook`;

    // Redirects come from the tenant record, never from the request body, so
    // an anonymous caller cannot point a booking's stored paylink at another
    // site (same rule as yoco-checkout).
    const customDomain = String(tenantRow.custom_domain ?? "").trim();
    let tenantOrigin: string;
    if (customDomain) {
      const domainUrl = new URL(
        customDomain.includes("://") ? customDomain : `https://${customDomain}`,
      );
      if (domainUrl.protocol !== "https:" || !domainUrl.hostname) {
        throw new Error("Tenant custom domain must be a valid HTTPS domain");
      }
      tenantOrigin = domainUrl.origin;
    } else {
      const tenantSubdomain = String(tenantRow.subdomain ?? tenant_id).trim();
      if (!tenantSubdomain || !/^[a-z0-9-]+$/i.test(tenantSubdomain)) {
        throw new Error("Tenant subdomain is invalid");
      }
      tenantOrigin = `https://${tenantSubdomain}.nextslot.co.za`;
    }

    const resultUrl = (payment: "success" | "failed" | "cancelled") => {
      const params = new URLSearchParams({ payment, booking_id, tenant: tenant_id });
      if (payment === "success") {
        params.set("type", payment_type === "balance" ? "final" : payment_type);
      }
      return `${tenantOrigin}/payment-success?${params.toString()}`;
    };
    const successUrl = resultUrl("success");
    const failureUrl = resultUrl("failed");
    const cancelUrl  = resultUrl("cancelled");

    // ── 6. Build externalTransactionID ────────────────────────────────────
    const externalTransactionID = `${booking_id}-${payment_type}-${Date.now()}`;

    // ── 7. Build iKhokha request payload ──────────────────────────────────
    const ikPayload = {
      entityID:             appId,
      amount:               checkoutAmountCents,
      currency:             "ZAR",
      requesterUrl:         successUrl,
      mode,
      description:          description ?? "Booking payment",
      externalTransactionID,
      urls: {
        callbackUrl,
        successPageUrl: successUrl,
        failurePageUrl: failureUrl,
        cancelUrl,
      },
    };

    const bodyStr   = JSON.stringify(ikPayload);
    const signature = await buildSignature(appKey, IK_API_PATH, bodyStr);

    console.log(
      `[ikhokha-checkout] tenant=${tenant_id} booking=${booking_id} ` +
      `type=${payment_type} amount=${checkoutAmountCents} mode=${mode}`
    );

    // ── 8. Call iKhokha API ────────────────────────────────────────────────
    const ikRes = await fetch(IK_API_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "IK-APPID":     appId,
        "IK-SIGN":      signature,
      },
      body: bodyStr,
    });

    const ikBody = await ikRes.json();

    if (!ikRes.ok || ikBody.responseCode !== "00" || !ikBody.paylinkUrl) {
      console.error(
        `[ikhokha-checkout] API error status=${ikRes.status}`,
        JSON.stringify(ikBody)
      );
      throw new Error(
        ikBody.message ??
        ikBody.error ??
        `iKhokha API error ${ikRes.status} (responseCode=${ikBody.responseCode ?? "?"})`
      );
    }

    // ── 9. Persist paylinkID + externalTransactionID against the booking ───
    const updateData: Record<string, unknown> = {
      payment_provider: "ikhokha",
    };

    if (payment_type === "deposit" || payment_type === "full") {
      updateData.ikhokha_checkout_id = ikBody.paylinkID;
      updateData.ikhokha_link        = ikBody.paylinkUrl;
    }
    if (payment_type === "balance" || payment_type === "full") {
      updateData.ikhokha_final_checkout_id = ikBody.paylinkID;
      updateData.ikhokha_final_link        = ikBody.paylinkUrl;
    }

    const { error: updateErr } = await adminClient
      .from("bookings")
      .update(updateData)
      .eq("id", booking_id)
      .eq("tenant_id", tenant_id);

    if (updateErr) {
      console.warn(
        `[ikhokha-checkout] booking update error (non-fatal):`,
        updateErr
      );
    }

    console.log(
      `[ikhokha-checkout] paylink created paylinkID=${ikBody.paylinkID} ` +
      `txn=${externalTransactionID}`
    );

    // Do not send a booking confirmation when a paylink is merely created.
    // The verified success callback sends the confirmation after payment.

    return new Response(
      JSON.stringify({
        success:        true,
        paylink_url:    ikBody.paylinkUrl,
        paylink_id:     ikBody.paylinkID,
        transaction_id: externalTransactionID,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    console.error("[ikhokha-checkout] Unhandled error:", err.message ?? err);
    return new Response(
      JSON.stringify({ success: false, error: err.message ?? "Unknown error" }),
      {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
