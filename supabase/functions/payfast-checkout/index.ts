import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
// Deno's built-in WebCrypto has no MD5; the std crypto module adds it.
import { crypto as stdCrypto } from "https://deno.land/std@0.177.0/crypto/mod.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// PHP urlencode(), which PayFast's signature is defined with: spaces become
// "+", and every character except A-Z a-z 0-9 _ . - is percent-encoded in
// upper-case hex (encodeURIComponent leaves ! ' ( ) * ~ alone).
function phpUrlencode(value: string): string {
  return encodeURIComponent(value)
    .replace(/[!'()*~]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase())
    .replace(/%20/g, "+");
}

// ─────────────────────────────────────────────────────────────────────────────
// PayFast checkout-form signature (developers.payfast.co.za, "Create security
// signature"):
//   1. Non-blank fields as key=value pairs, values trimmed and urlencoded,
//      IN THE ORDER OF PayFast's attribute list (not alphabetical: that is
//      the API signature format), joined with "&"
//   2. If a passphrase is set, append &passphrase=ENCODED_PASSPHRASE
//   3. MD5 the string
// `data` must therefore be built in PayFast's documented field order.
// ─────────────────────────────────────────────────────────────────────────────
async function generatePayfastSignature(
  data: Record<string, string>,
  passphrase: string | null
): Promise<string> {
  let paramString = Object.entries(data)
    .filter(([key, val]) => key !== "signature" && (val ?? "").trim() !== "")
    .map(([key, val]) => `${key}=${phpUrlencode(val.trim())}`)
    .join("&");

  if (passphrase && passphrase.trim() !== "") {
    paramString += `&passphrase=${phpUrlencode(passphrase.trim())}`;
  }

  // Step 3: MD5 hash
  const msgBuffer = new TextEncoder().encode(paramString);
  const hashBuffer = await stdCrypto.subtle.digest("MD5", msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");

  return hashHex;
}

// ─────────────────────────────────────────────────────────────────────────────
// Resolve tenant's booking-facing base URL
// Uses custom_domain if set, otherwise falls back to <tenant_id>.nextslot.co.za
// ─────────────────────────────────────────────────────────────────────────────
function resolveTenantBaseUrl(tenantId: string, customDomain: string | null): string {
  if (customDomain && customDomain.trim() !== "") {
    const domain = customDomain.trim();
    return domain.startsWith("http") ? domain : `https://${domain}`;
  }
  return `https://${tenantId}.nextslot.co.za`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Tenant PayFast config: plain settings in app_settings (written by
// save-payfast-keys), merchant key + passphrase encrypted and read via the
// get_tenant_secret RPC. The legacy tenants.payfast_* columns are not used.
// ─────────────────────────────────────────────────────────────────────────────
interface PayfastConfig {
  enabled:     boolean;
  mode:        "live" | "sandbox" | null;
  merchantId:  string | null;
  merchantKey: string | null;
  passphrase:  string | null;
}

async function loadPayfastConfig(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  tenantId: string
): Promise<PayfastConfig> {
  const { data: rows, error } = await supabase
    .from("app_settings")
    .select("key, value")
    .eq("tenant_id", tenantId)
    .in("key", ["payfast_enabled", "payfast_mode", "payfast_merchant_id"]);
  if (error) throw error;

  const cfg: Record<string, string> = {};
  for (const row of rows ?? []) cfg[row.key] = row.value;

  const secret = async (key: string): Promise<string | null> => {
    const { data, error: secretErr } = await supabase.rpc("get_tenant_secret", {
      p_tenant_id: tenantId,
      p_key:       key,
    });
    if (secretErr) throw secretErr;
    return typeof data === "string" && data.trim() !== "" ? data : null;
  };

  return {
    enabled:     cfg.payfast_enabled === "true",
    mode:        cfg.payfast_mode === "live" ? "live" : cfg.payfast_mode === "sandbox" ? "sandbox" : null,
    merchantId:  cfg.payfast_merchant_id?.trim() || null,
    merchantKey: await secret("payfast_merchant_key"),
    passphrase:  await secret("payfast_passphrase"),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Main handler
// ─────────────────────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey  = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase    = createClient(supabaseUrl, serviceKey);

    // ── Optional auth resolution (mirrors yoco-checkout pattern) ────────────
    const authHeader = req.headers.get("Authorization");
    let authedUserId: string | null = null;
    if (authHeader) {
      const anonClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: { user } } = await anonClient.auth.getUser();
      if (user) authedUserId = user.id;
    }

    // ── Parse request body ──────────────────────────────────────────────────
    const body = await req.json();
    // tenant_slug is still accepted from older clients but ignored: the
    // tenant always comes from the booking row.
    const {
      booking_id,
      payment_type = "deposit",
    } = body;

    if (!booking_id) {
      return new Response(
        JSON.stringify({ error: "booking_id required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!["deposit", "balance", "full"].includes(payment_type)) {
      return new Response(
        JSON.stringify({ error: "payment_type must be one of: deposit, balance, full" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ── Load booking ────────────────────────────────────────────────────────
    const { data: booking, error: bookingErr } = await supabase
      .from("bookings")
      .select("id, deposit_amount, deposit_paid, balance_due, total_amount, client_id, tenant_id, client_name, client_email, guest_name, guest_email, final_payment_paid")
      .eq("id", booking_id)
      .single();

    if (bookingErr || !booking) {
      return new Response(
        JSON.stringify({ error: "Booking not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Enforce the tenant's payment policy server-side. Full payment is
    // always permitted; deposit checkout is available only when enabled.
    const { data: depositSetting, error: depositSettingError } = await supabase
      .from("app_settings")
      .select("value")
      .eq("tenant_id", booking.tenant_id)
      .eq("key", "requires_deposit")
      .maybeSingle();

    if (depositSettingError) {
      console.error("[payfast-checkout] failed to read tenant payment policy", depositSettingError);
      return new Response(
        JSON.stringify({ error: "Could not verify tenant payment settings" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (payment_type === "deposit" && depositSetting?.value !== "true") {
      return new Response(
        JSON.stringify({ error: "This business requires full payment at booking" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (payment_type === "balance" && !booking.deposit_paid) {
      return new Response(
        JSON.stringify({ error: "A balance payment is only available after the deposit is paid" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ── Guard: ownership check (mirrors yoco-checkout) ───────────────────────
    if (
      payment_type !== "balance" &&
      authedUserId &&
      booking.client_id &&
      booking.client_id !== authedUserId
    ) {
      return new Response(
        JSON.stringify({ error: "Not your booking" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ── Guard: duplicate payment checks (mirrors yoco-checkout) ─────────────
    if (payment_type === "deposit" && booking.deposit_paid) {
      return new Response(
        JSON.stringify({ error: "Deposit already paid" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (
      (payment_type === "balance" || payment_type === "full") &&
      booking.final_payment_paid
    ) {
      return new Response(
        JSON.stringify({ error: "Final payment already made" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ── Resolve amount (mirrors yoco-checkout logic exactly) ─────────────────
    let amountRands: number;
    if (payment_type === "balance") {
      if (Number(booking.balance_due) > 0) {
        amountRands = Number(booking.balance_due);
      } else {
        amountRands = Math.max(
          0,
          Number(booking.total_amount) - Number(booking.deposit_amount)
        );
      }
    } else if (payment_type === "full") {
      amountRands = Number(booking.total_amount);
    } else {
      // deposit
      amountRands = Number(booking.deposit_amount);
    }

    if (amountRands <= 0) {
      return new Response(
        JSON.stringify({ error: "Amount must be greater than zero" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // PayFast requires amount as string with exactly 2 decimal places
    const amountStr = amountRands.toFixed(2);

    // ── Load tenant PayFast config ───────────────────────────────────────────
    const { data: tenantRow, error: tenantErr } = await supabase
      .from("tenants")
      .select("id, owner_id, custom_domain")
      .eq("id", booking.tenant_id)
      .single();

    if (tenantErr || !tenantRow) {
      return new Response(
        JSON.stringify({ error: "Tenant not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const payfast = await loadPayfastConfig(supabase, booking.tenant_id);

    if (!payfast.mode || !payfast.merchantId || !payfast.merchantKey) {
      return new Response(
        JSON.stringify({ error: "PayFast credentials not configured for this tenant" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Clients can only pay through live PayFast, which save-payfast-keys
    // enables once live keys and a passphrase are saved. Sandbox checkouts
    // are for the tenant's own testing: only its owner or admins may start one.
    let payfastAllowed = false;
    if (payfast.mode === "live") {
      payfastAllowed = payfast.enabled && !!payfast.passphrase;
    } else if (authedUserId) {
      if (tenantRow.owner_id === authedUserId) {
        payfastAllowed = true;
      } else {
        const { data: profile } = await supabase
          .from("profiles")
          .select("tenant_id, role")
          .eq("id", authedUserId)
          .maybeSingle();
        payfastAllowed =
          profile?.tenant_id === booking.tenant_id &&
          ["owner", "admin"].includes(profile?.role ?? "");
      }
    }

    if (!payfastAllowed) {
      return new Response(
        JSON.stringify({ error: "PayFast is not enabled for this tenant" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const isLive      = payfast.mode === "live";
    const payfastUrl  = isLive
      ? "https://www.payfast.co.za/eng/process"
      : "https://sandbox.payfast.co.za/eng/process";

    console.log(
      `[payfast-checkout] tenant=${booking.tenant_id} ` +
      `mode=${isLive ? "live" : "sandbox"} ` +
      `payment_type=${payment_type} ` +
      `amount=R${amountStr}`
    );

    // ── Build return / cancel / notify URLs ──────────────────────────────────
    const tenantBase   = resolveTenantBaseUrl(tenantRow.id, tenantRow.custom_domain);
    const edgeBase     = `${supabaseUrl}/functions/v1`;

    const paymentLabel =
      payment_type === "balance" ? "final" :
      payment_type === "full"    ? "full"  : "deposit";

    const returnParams = new URLSearchParams({
      payment: "success", booking_id: booking.id, tenant: booking.tenant_id, type: paymentLabel,
    });
    const cancelParams = new URLSearchParams({ payment: "cancelled", tenant: booking.tenant_id });
    const returnUrl = `${tenantBase}/payment-success?${returnParams.toString()}`;
    const cancelUrl = `${tenantBase}/payment-success?${cancelParams.toString()}`;
    // notify_url must be the public PayFast ITN edge function — no JWT
    const notifyUrl = `${edgeBase}/payfast-itn`;

    // ── Resolve client name / email ──────────────────────────────────────────
    const clientName  = (booking.client_name  || booking.guest_name  || "").trim();
    const clientEmail = (booking.client_email || booking.guest_email || "").trim();
    const nameParts   = clientName.split(/\s+/);
    const nameFirst   = nameParts[0]  || "";
    const nameLast    = nameParts.slice(1).join(" ") || "";

    // ── Generate a unique m_payment_id ───────────────────────────────────────
    // Format: <booking_id_short>-<payment_type>-<timestamp>
    // This becomes our internal reference that PayFast echoes back in the ITN
    const shortId      = booking_id.replace(/-/g, "").slice(0, 12);
    const mPaymentId   = `${shortId}-${payment_type}-${Date.now()}`;

    // ── Build PayFast field map ──────────────────────────────────────────────
    // Keys MUST stay in PayFast's documented attribute order (merchant,
    // customer, transaction, custom fields): the signature is computed over
    // them in this order.
    const fields: Record<string, string> = {
      // Merchant details
      merchant_id:   payfast.merchantId,
      merchant_key:  payfast.merchantKey,
      return_url:    returnUrl,
      cancel_url:    cancelUrl,
      notify_url:    notifyUrl,
      // Customer details
      name_first:    nameFirst,
      name_last:     nameLast,
      email_address: clientEmail,
      // Transaction details
      m_payment_id:  mPaymentId,
      amount:        amountStr,
      item_name:     `Booking ${booking_id.slice(0, 8)}`,
      item_description: `${payment_type.charAt(0).toUpperCase() + payment_type.slice(1)} payment`,
      // Custom data echoed back in ITN
      custom_str1:   booking_id,
      custom_str2:   payment_type,
      custom_str3:   booking.tenant_id,
    };

    // Post exactly what is signed: trimmed values, blank fields dropped.
    const fieldsForSig = Object.fromEntries(
      Object.entries(fields)
        .map(([k, v]) => [k, (v ?? "").trim()])
        .filter(([, v]) => v !== "")
    );

    // ── Generate signature ───────────────────────────────────────────────────
    const signature = await generatePayfastSignature(
      fieldsForSig,
      payfast.passphrase
    );

    // Add signature to the fields that will be posted
    const finalFields: Record<string, string> = {
      ...fieldsForSig,
      signature,
    };

    // ── Persist m_payment_id on booking (mirrors yoco_checkout_id pattern) ───
    if (payment_type === "balance" || payment_type === "full") {
      await supabase
        .from("bookings")
        .update({ payfast_final_m_payment_id: mPaymentId })
        .eq("id", booking.id);
    } else {
      await supabase
        .from("bookings")
        .update({ payfast_m_payment_id: mPaymentId })
        .eq("id", booking.id);
    }

    console.log(
      `[payfast-checkout] m_payment_id=${mPaymentId} signature=${signature.slice(0, 8)}...`
    );

    // ── Return payfast_url + signed fields to frontend ───────────────────────
    return new Response(
      JSON.stringify({
        payfast_url: payfastUrl,
        fields:      finalFields,
        m_payment_id: mPaymentId,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (err) {
    console.error("[payfast-checkout] unhandled error:", err);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
