import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
// Deno's built-in WebCrypto has no MD5; the std crypto module adds it.
import { crypto as stdCrypto } from "https://deno.land/std@0.177.0/crypto/mod.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// ─────────────────────────────────────────────────────────────────────────────
// PayFast valid source IP ranges (as published by PayFast)
// https://developers.payfast.co.za/docs#ports-ips
// These must be checked on every ITN to prevent spoofing. The header-based
// IP is only a first filter; the server confirmation below is authoritative.
// ─────────────────────────────────────────────────────────────────────────────
const PAYFAST_VALID_IPS = [
  "197.97.145.144/28",
  "41.74.179.192/27",
  "102.216.36.0/28",
  "102.216.36.128/28",
  "144.126.193.139/32",
];

// Expand CIDR ranges to individual IPs for comparison
function ipToInt(ip: string): number {
  return ip.split(".").reduce((acc, octet) => (acc << 8) | parseInt(octet, 10), 0) >>> 0;
}

function isIpInCidr(ip: string, cidr: string): boolean {
  try {
    const [range, bits] = cidr.split("/");
    const mask    = ~((1 << (32 - parseInt(bits, 10))) - 1) >>> 0;
    const ipInt   = ipToInt(ip);
    const rangeInt = ipToInt(range);
    return (ipInt & mask) === (rangeInt & mask);
  } catch {
    return false;
  }
}

function isValidPayfastIp(ip: string): boolean {
  // Always allow localhost / sandbox environments
  if (ip === "127.0.0.1" || ip === "::1" || ip.startsWith("192.168.") || ip.startsWith("10.")) {
    return true;
  }
  return PAYFAST_VALID_IPS.some((cidr) => isIpInCidr(ip, cidr));
}

// PHP urlencode(), which PayFast's signature is defined with: spaces become
// "+", and every character except A-Z a-z 0-9 _ . - is percent-encoded in
// upper-case hex (encodeURIComponent leaves ! ' ( ) * ~ alone).
function phpUrlencode(value: string): string {
  return encodeURIComponent(value)
    .replace(/[!'()*~]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase())
    .replace(/%20/g, "+");
}

// ─────────────────────────────────────────────────────────────────────────────
// Verify the ITN signature (developers.payfast.co.za, "Confirm payment"):
// the param string is every posted field IN THE ORDER RECEIVED, up to the
// signature field, empty values included, each value urlencoded; then
// &passphrase=... is appended and the string is MD5'd.
// ─────────────────────────────────────────────────────────────────────────────
async function verifyPayfastSignature(
  paramString: string,
  signature: string,
  passphrase: string | null
): Promise<boolean> {
  try {
    let signed = paramString;
    if (passphrase && passphrase !== "") {
      signed += `&passphrase=${phpUrlencode(passphrase)}`;
    }

    const msgBuffer  = new TextEncoder().encode(signed);
    const hashBuffer = await stdCrypto.subtle.digest("MD5", msgBuffer);
    const hashArray  = Array.from(new Uint8Array(hashBuffer));
    const computed   = hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");

    return signature !== "" && computed === signature;
  } catch (err) {
    console.error("[payfast-itn] verifyPayfastSignature error:", err);
    return false;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// PayFast's 4th security check: post the same param string back to PayFast,
// which answers "VALID" only for a notification it really sent.
// "error" means PayFast could not be reached: the caller answers non-200 so
// PayFast retries the notification later instead of it being lost.
// ─────────────────────────────────────────────────────────────────────────────
async function confirmWithPayfast(
  paramString: string,
  sandbox: boolean
): Promise<"valid" | "invalid" | "error"> {
  const host = sandbox ? "sandbox.payfast.co.za" : "www.payfast.co.za";
  try {
    const res = await fetch(`https://${host}/eng/query/validate`, {
      method:  "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body:    paramString,
    });
    const text = (await res.text()).trim();
    if (!res.ok) {
      console.error(`[payfast-itn] PayFast validate returned HTTP ${res.status}`);
      return "error";
    }
    return text === "VALID" ? "valid" : "invalid";
  } catch (err) {
    console.error("[payfast-itn] PayFast validate request failed:", err);
    return "error";
  }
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

  const { data: passphrase, error: secretErr } = await supabase.rpc("get_tenant_secret", {
    p_tenant_id: tenantId,
    p_key:       "payfast_passphrase",
  });
  if (secretErr) throw secretErr;

  return {
    enabled:    cfg.payfast_enabled === "true",
    mode:       cfg.payfast_mode === "live" ? "live" : cfg.payfast_mode === "sandbox" ? "sandbox" : null,
    merchantId: cfg.payfast_merchant_id?.trim() || null,
    passphrase: typeof passphrase === "string" && passphrase.trim() !== "" ? passphrase : null,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Send booking confirmation email
// ─────────────────────────────────────────────────────────────────────────────
async function sendBookingEmail(
  supabaseUrl: string,
  serviceKey: string,
  bookingId: string,
  tenantId: string,
  emailType: string
): Promise<void> {
  try {
    const emailRes = await fetch(`${supabaseUrl}/functions/v1/send-booking-email`, {
      method: "POST",
      headers: {
        "Content-Type":  "application/json",
        "Authorization": `Bearer ${serviceKey}`,
        "apikey":        serviceKey,
      },
      body: JSON.stringify({
        booking_id: bookingId,
        tenant_id:  tenantId,
        email_type: emailType,
      }),
    });
    const emailJson = await emailRes.json().catch(() => null);
    if (!emailRes.ok || emailJson?.success !== true) {
      console.error(`[payfast-itn] send-booking-email (${emailType}) was not accepted:`, emailRes.status, JSON.stringify(emailJson));
    } else {
      console.log(`[payfast-itn] send-booking-email (${emailType}) accepted:`, emailRes.status, JSON.stringify(emailJson));
    }
  } catch (emailErr) {
    console.error("[payfast-itn] Failed to call send-booking-email:", emailErr);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Main ITN handler
// PayFast POSTs application/x-www-form-urlencoded to this endpoint
// This function has verify_jwt = false (public) so PayFast can reach it
//
// NOTE: admin "deposit received" / "balance paid" alerts are no longer
// inserted here — a single DB trigger (notify_on_payment_event, fires on
// payments insert) owns all payment notifications now, so every gateway
// produces exactly one alert per event instead of each webhook stacking
// its own on top.
// ─────────────────────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey  = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase    = createClient(supabaseUrl, serviceKey);

  // ── Read raw body as text for form parsing ──────────────────────────────
  let bodyText = "";
  try {
    bodyText = await req.text();
  } catch (err) {
    console.error("[payfast-itn] Failed to read request body:", err);
    return new Response("Bad Request", { status: 400 });
  }

  // ── Parse application/x-www-form-urlencoded ─────────────────────────────
  // paramString keeps the fields in the order PayFast sent them, up to the
  // signature, re-encoded the way PayFast signs them (see verifyPayfastSignature).
  const itnData: Record<string, string> = {};
  const paramParts: string[] = [];
  let reachedSignature = false;
  try {
    for (const pair of bodyText.split("&")) {
      const idx = pair.indexOf("=");
      if (idx === -1) continue;
      const key = decodeURIComponent(pair.slice(0, idx).replace(/\+/g, " "));
      const val = decodeURIComponent(pair.slice(idx + 1).replace(/\+/g, " "));
      itnData[key] = val;
      if (key === "signature") reachedSignature = true;
      else if (!reachedSignature) paramParts.push(`${key}=${phpUrlencode(val)}`);
    }
  } catch (err) {
    console.error("[payfast-itn] Malformed ITN body:", err);
    return new Response("Bad Request", { status: 400 });
  }
  const paramString = paramParts.join("&");

  console.log("[payfast-itn] Received ITN for m_payment_id:", itnData["m_payment_id"]);
  console.log("[payfast-itn] payment_status:", itnData["payment_status"]);

  // ── Extract our custom fields echoed back by PayFast ────────────────────
  // custom_str1 = booking_id
  // custom_str2 = payment_type (deposit | balance | full)
  // custom_str3 = tenant_id
  const bookingId   = itnData["custom_str1"] || "";
  const paymentType = itnData["custom_str2"] || "deposit";
  const tenantId    = itnData["custom_str3"] || "";
  const mPaymentId  = itnData["m_payment_id"] || "";
  const paymentStatus = itnData["payment_status"] || "";
  const amountGross   = itnData["amount_gross"]   || "0";

  // ── Resolve booking if not in custom fields ──────────────────────────────
  let resolvedBookingId = bookingId;
  let resolvedTenantId  = tenantId;

  if (!resolvedBookingId && mPaymentId) {
    // Fallback: look up booking by stored m_payment_id columns
    const { data: bRow } = await supabase
      .from("bookings")
      .select("id, tenant_id")
      .or(`payfast_m_payment_id.eq.${mPaymentId},payfast_final_m_payment_id.eq.${mPaymentId}`)
      .maybeSingle();

    if (bRow) {
      resolvedBookingId = bRow.id;
      resolvedTenantId  = bRow.tenant_id;
    }
  }

  if (!resolvedBookingId || !resolvedTenantId) {
    console.error("[payfast-itn] Could not resolve booking_id or tenant_id from ITN");
    // Still return 200 so PayFast does not keep retrying an unresolvable request
    return new Response("OK", { status: 200 });
  }

  if (!["deposit", "balance", "full"].includes(paymentType)) {
    console.error("[payfast-itn] Ignoring ITN with unknown payment type:", paymentType);
    return new Response("OK", { status: 200 });
  }

  // ── Load tenant PayFast config for signature verification ────────────────
  let payfast: PayfastConfig;
  try {
    payfast = await loadPayfastConfig(supabase, resolvedTenantId);
  } catch (err) {
    console.error("[payfast-itn] Could not load PayFast config for tenant:", resolvedTenantId, err);
    return new Response("OK", { status: 200 });
  }

  // A tenant that has not set up PayFast cannot receive PayFast payments, so
  // its ITNs are ignored outright (without this, any booking could be marked
  // paid with a self-signed ITN).
  if (!payfast.mode || !payfast.merchantId) {
    console.error("[payfast-itn] Ignoring ITN: PayFast is not configured for tenant", resolvedTenantId);
    return new Response("OK", { status: 200 });
  }

  // Live payments must be signed with the tenant's passphrase; without one
  // the MD5 signature can be computed by anyone.
  if (payfast.mode === "live" && (!payfast.enabled || !payfast.passphrase)) {
    console.error("[payfast-itn] Ignoring ITN: live PayFast is not fully configured for tenant", resolvedTenantId);
    return new Response("OK", { status: 200 });
  }

  // ── SECURITY CHECK 1: Verify source IP ──────────────────────────────────
  const sourceIp =
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";

  const isSandbox = payfast.mode === "sandbox";

  if (!isSandbox && !isValidPayfastIp(sourceIp)) {
    console.error(
      `[payfast-itn] SECURITY FAIL: Invalid source IP ${sourceIp} for tenant ${resolvedTenantId}`
    );
    // Insert failed payment record (no notification — failures aren't
    // customer-facing payment events the trigger cares about)
    await supabase.from("payments").insert({
      booking_id:   resolvedBookingId,
      tenant_id:    resolvedTenantId,
      amount:       parseFloat(amountGross) || 0,
      payment_type: paymentType,
      payment_method: "card",
      gateway:      "payfast",
      status:       "failed",
      transaction_id: mPaymentId,
      completed_at: new Date().toISOString(),
    });
    return new Response("OK", { status: 200 });
  }

  // ── SECURITY CHECK 2: Verify MD5 signature ──────────────────────────────
  const signatureValid = await verifyPayfastSignature(
    paramString,
    itnData["signature"] ?? "",
    payfast.passphrase
  );

  if (!signatureValid) {
    console.error(
      `[payfast-itn] SECURITY FAIL: Invalid signature for booking ${resolvedBookingId}`
    );
    await supabase.from("payments").insert({
      booking_id:   resolvedBookingId,
      tenant_id:    resolvedTenantId,
      amount:       parseFloat(amountGross) || 0,
      payment_type: paymentType,
      payment_method: "card",
      gateway:      "payfast",
      status:       "failed",
      transaction_id: mPaymentId,
      completed_at: new Date().toISOString(),
    });
    return new Response("OK", { status: 200 });
  }

  console.log("[payfast-itn] Signature verified for booking:", resolvedBookingId);

  // ── SECURITY CHECK 2b: Tenant's own merchant + our own checkout ─────────
  // The ITN must name the tenant's merchant account and carry the
  // m_payment_id that payfast-checkout stored on this booking for this
  // payment type. This runs before any booking change, including the
  // FAILED/CANCELLED release below.
  if ((itnData["merchant_id"] ?? "").trim() !== payfast.merchantId) {
    console.error(
      `[payfast-itn] SECURITY FAIL: merchant_id does not match tenant ${resolvedTenantId}`
    );
    return new Response("OK", { status: 200 });
  }

  const { data: refRow, error: refErr } = await supabase
    .from("bookings")
    .select("tenant_id, payfast_m_payment_id, payfast_final_m_payment_id")
    .eq("id", resolvedBookingId)
    .maybeSingle();

  const expectedRef = paymentType === "deposit"
    ? refRow?.payfast_m_payment_id
    : refRow?.payfast_final_m_payment_id;

  if (refErr || !refRow || refRow.tenant_id !== resolvedTenantId || !mPaymentId || expectedRef !== mPaymentId) {
    console.error(
      `[payfast-itn] ITN does not match the checkout stored on booking ${resolvedBookingId} ` +
      `(m_payment_id=${mPaymentId}, type=${paymentType})`
    );
    // A verified live ITN for an older checkout of the same booking (e.g. the
    // client opened checkout twice) is real money: keep it for manual review
    // instead of dropping it. Sandbox ITNs are not trustworthy enough for that.
    if (!isSandbox && paymentStatus === "COMPLETE" && refRow && refRow.tenant_id === resolvedTenantId) {
      const { error: staleEventError } = await supabase.from("stale_payment_webhook_events").insert({
        tenant_id: resolvedTenantId,
        booking_id: resolvedBookingId,
        gateway: "payfast",
        payment_type: paymentType,
        checkout_reference: mPaymentId,
        transaction_reference: itnData["pf_payment_id"] || mPaymentId,
        amount: parseFloat(amountGross) || 0,
        event_payload: itnData,
        review_status: "needs_review",
      });
      if (staleEventError) console.error("[payfast-itn] Failed to record unmatched ITN for review:", staleEventError);
    }
    return new Response("OK", { status: 200 });
  }

  // ── SECURITY CHECK 2c: Confirm with PayFast's server ────────────────────
  const confirmation = await confirmWithPayfast(paramString, isSandbox);
  if (confirmation === "error") {
    // Non-200 makes PayFast resend the ITN later instead of it being lost.
    return new Response("PayFast confirmation unavailable", { status: 503 });
  }
  if (confirmation !== "valid") {
    console.error(
      `[payfast-itn] SECURITY FAIL: PayFast did not confirm ITN for booking ${resolvedBookingId}`
    );
    return new Response("OK", { status: 200 });
  }

  // ── SECURITY CHECK 3: Verify payment_status is COMPLETE ─────────────────
  if (paymentStatus !== "COMPLETE") {
    console.log(
      `[payfast-itn] Non-COMPLETE status received: ${paymentStatus} for booking ${resolvedBookingId}`
    );
    // If explicitly FAILED or CANCELLED, record it
    if (paymentStatus === "FAILED" || paymentStatus === "CANCELLED") {
      await supabase.from("payments").insert({
        booking_id:   resolvedBookingId,
        tenant_id:    resolvedTenantId,
        amount:       parseFloat(amountGross) || 0,
        payment_type: paymentType,
        payment_method: "card",
        gateway:      "payfast",
        status:       "failed",
        transaction_id: mPaymentId,
        completed_at: new Date().toISOString(),
      });
      const { error: releaseError } = await supabase.rpc("release_failed_gateway_booking", {
        p_booking_id: resolvedBookingId,
        p_tenant_id: resolvedTenantId,
        p_gateway: "payfast",
        p_checkout_reference: mPaymentId,
        p_transaction_id: mPaymentId,
        p_reason: `PayFast reported payment ${paymentStatus}`,
      });
      if (releaseError) console.error("[payfast-itn] Failed to release booking after verified failure:", releaseError);
    }
    return new Response("OK", { status: 200 });
  }

  // ── Load full booking for amount verification and post-payment updates ───
  const { data: booking, error: bookingErr } = await supabase
    .from("bookings")
    .select("id, client_id, tenant_id, status, deposit_amount, deposit_paid, total_amount, balance_due, final_payment_paid")
    .eq("id", resolvedBookingId)
    .single();

  if (bookingErr || !booking) {
    console.error("[payfast-itn] Booking not found:", resolvedBookingId);
    return new Response("OK", { status: 200 });
  }

  // ── SECURITY CHECK 4: Verify amount matches expected booking amount ───────
  const itnAmount      = parseFloat(amountGross);
  let   expectedAmount = 0;

  if (paymentType === "balance") {
    expectedAmount = Number(booking.balance_due) > 0
      ? Number(booking.balance_due)
      : Math.max(0, Number(booking.total_amount) - Number(booking.deposit_amount));
  } else if (paymentType === "full") {
    expectedAmount = Number(booking.total_amount);
  } else {
    expectedAmount = Number(booking.deposit_amount);
  }

  // Allow 1 cent tolerance for floating point differences
  const amountMismatch = Math.abs(itnAmount - expectedAmount) > 0.01;

  if (amountMismatch) {
    console.error(
      `[payfast-itn] SECURITY FAIL: Amount mismatch for booking ${resolvedBookingId}. ` +
      `ITN: R${itnAmount} Expected: R${expectedAmount}`
    );
    await supabase.from("payments").insert({
      booking_id:   resolvedBookingId,
      tenant_id:    resolvedTenantId,
      amount:       itnAmount,
      payment_type: paymentType,
      payment_method: "card",
      gateway:      "payfast",
      status:       "failed",
      transaction_id: mPaymentId,
      completed_at: new Date().toISOString(),
    });
    return new Response("OK", { status: 200 });
  }

  console.log(
    `[payfast-itn] All security checks passed. Processing ${paymentType} payment ` +
    `for booking ${resolvedBookingId} | R${itnAmount}`
  );

  // A late success after the reservation was released must not revive it.
  // Record it for manual reconciliation rather than creating an overlap.
  if (booking.status === "cancelled") {
    const { error: staleEventError } = await supabase.from("stale_payment_webhook_events").insert({
      tenant_id: resolvedTenantId,
      booking_id: booking.id,
      gateway: "payfast",
      payment_type: paymentType,
      checkout_reference: mPaymentId,
      transaction_reference: mPaymentId,
      amount: itnAmount,
      event_payload: itnData,
      review_status: "needs_review",
    });
    if (staleEventError) console.error("[payfast-itn] Failed to record late success for cancelled booking:", staleEventError);
    return new Response("OK", { status: 200 });
  }

  // ════════════════════════════════════════
  // FULL PAYMENT
  // ════════════════════════════════════════
  if (paymentType === "full") {
    if (booking.final_payment_paid === true) {
      console.log("[payfast-itn] Duplicate full-payment ITN — already processed:", booking.id);
      return new Response("OK", { status: 200 });
    }

    const { error: updateErr } = await supabase
      .from("bookings")
      .update({
        deposit_paid:          true,
        final_payment_paid:    true,
        full_payment_received: true,
        deposit_amount:        Number(booking.total_amount),
        balance_due:           0,
        status:                "completed",
        confirmed_at:          new Date().toISOString(),
        completed_at:          new Date().toISOString(),
      })
      .eq("id", booking.id);

    if (updateErr) {
      console.error("[payfast-itn] Failed to update booking for full payment:", updateErr);
      return new Response("OK", { status: 200 });
    }

    // This insert fires notify_on_payment_event, which posts the single
    // "Full Payment Received" admin alert.
    await supabase.from("payments").insert({
      booking_id:     booking.id,
      client_id:      booking.client_id,
      tenant_id:      resolvedTenantId,
      amount:         Number(booking.total_amount),
      payment_type:   "full",
      payment_method: "card",
      gateway:        "payfast",
      status:         "completed",
      transaction_id: mPaymentId,
      completed_at:   new Date().toISOString(),
    });

    await sendBookingEmail(supabaseUrl, serviceKey, booking.id, resolvedTenantId, "full_payment_confirmed");

    console.log("[payfast-itn] Full payment confirmed for booking:", booking.id);
    return new Response("OK", { status: 200 });
  }

  // ════════════════════════════════════════
  // BALANCE PAYMENT
  // ════════════════════════════════════════
  if (paymentType === "balance") {
    if (booking.final_payment_paid === true) {
      console.log("[payfast-itn] Duplicate balance ITN — already processed:", booking.id);
      return new Response("OK", { status: 200 });
    }

    const balanceAmount = Number(booking.balance_due) > 0
      ? Number(booking.balance_due)
      : Math.max(0, Number(booking.total_amount) - Number(booking.deposit_amount));

    const { error: updateErr } = await supabase
      .from("bookings")
      .update({
        final_payment_paid:    true,
        full_payment_received: true,
        balance_due:           0,
        status:                "completed",
        completed_at:          new Date().toISOString(),
      })
      .eq("id", booking.id);

    if (updateErr) {
      console.error("[payfast-itn] Failed to update booking for balance payment:", updateErr);
      return new Response("OK", { status: 200 });
    }

    // payment_type "balance" also triggers the trigger's "Full Payment
    // Received" alert (a cleared balance means the booking is now paid
    // in full) — no separate "Balance Paid" notification needed here.
    await supabase.from("payments").insert({
      booking_id:     booking.id,
      client_id:      booking.client_id,
      tenant_id:      resolvedTenantId,
      amount:         balanceAmount,
      payment_type:   "balance",
      payment_method: "card",
      gateway:        "payfast",
      status:         "completed",
      transaction_id: mPaymentId,
      completed_at:   new Date().toISOString(),
    });

    await sendBookingEmail(supabaseUrl, serviceKey, booking.id, resolvedTenantId, "balance_paid");

    console.log("[payfast-itn] Balance payment confirmed for booking:", booking.id);
    return new Response("OK", { status: 200 });
  }

  // ════════════════════════════════════════
  // DEPOSIT PAYMENT (default)
  // ════════════════════════════════════════
  const depositAmount    = Number(booking.deposit_amount ?? 0);
  const totalAmount      = Number(booking.total_amount   ?? 0);
  const remainingBalance = Math.max(0, totalAmount - depositAmount);

  const { data: updatedRows, error: updateErr } = await supabase
    .from("bookings")
    .update({
      deposit_paid: true,
      balance_due:  remainingBalance,
      status:       "confirmed",
      confirmed_at: new Date().toISOString(),
    })
    .eq("id", booking.id)
    .eq("deposit_paid", false)
    .select("id");

  if (updateErr) {
    console.error("[payfast-itn] Failed to update booking for deposit payment:", updateErr);
    return new Response("OK", { status: 200 });
  }

  if (!updatedRows || updatedRows.length === 0) {
    console.log("[payfast-itn] Duplicate deposit ITN (race condition guard) — already processed:", booking.id);
    return new Response("OK", { status: 200 });
  }

  // payment_type "deposit" does NOT trigger any admin notification — the
  // booking's existing new_booking alert now shows deposit-paid state
  // itself when the admin opens it.
  await supabase.from("payments").insert({
    booking_id:     booking.id,
    client_id:      booking.client_id,
    tenant_id:      resolvedTenantId,
    amount:         depositAmount,
    payment_type:   "deposit",
    payment_method: "card",
    gateway:        "payfast",
    status:         "completed",
    transaction_id: mPaymentId,
    completed_at:   new Date().toISOString(),
  });

  await sendBookingEmail(supabaseUrl, serviceKey, booking.id, resolvedTenantId, "booking_confirmed");

  console.log("[payfast-itn] Deposit confirmed for booking:", booking.id);
  return new Response("OK", { status: 200 });
});
