import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

/**
 * iKhokha Webhook Handler
 *
 * iKhokha POSTs to this URL after each payment attempt.
 * Headers: ik-appid, ik-sign
 * Body:    { paylinkID, status, externalTransactionID, responseCode }
 *
 * externalTransactionID format (set by ikhokha-checkout):
 *   "<uuid>-<paymentType>-<timestamp>"
 *   paymentType: deposit | balance | full
 *
 * Live bookings columns updated:
 *   deposit:  ikhokha_checkout_id, ikhokha_link, deposit_paid=true
 *   balance:  ikhokha_final_checkout_id, ikhokha_final_link,
 *             final_payment_paid=true, balance_due=0
 *   full:     both sets above
 *
 * Signature: hmac_sha256( jsEscape(callbackPath + rawBody), AppKey )
 */

const CALLBACK_PATH = "/functions/v1/ikhokha-webhook";

function jsStringEscape(str: string): string {
  return str
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/'/g, "\\'")
    .replace(/\u0000/g, "\\0");
}

async function verifyIkSign(
  appKey: string,
  path: string,
  bodyStr: string,
  receivedSig: string
): Promise<boolean> {
  const payload   = jsStringEscape(path + bodyStr);
  const encoder   = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(appKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig      = await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(payload));
  const computed = Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return computed === receivedSig;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers":
          "authorization, x-client-info, apikey, content-type, ik-appid, ik-sign",
      },
    });
  }

  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey  = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase    = createClient(supabaseUrl, serviceKey);

    const rawBody = await req.text();
    const ikAppId = req.headers.get("ik-appid") ?? "";
    const ikSign  = req.headers.get("ik-sign")  ?? "";

    console.log(`[ikhokha-webhook] ik-appid=${ikAppId} body=${rawBody.slice(0, 120)}`);

    if (!ikAppId || !ikSign) {
      return new Response(JSON.stringify({ error: "Missing iKhokha headers" }), { status: 400 });
    }

    // ── 1. Resolve tenant via app_id ────────────────────────────────────────
    const { data: appIdRow } = await supabase
      .from("app_settings")
      .select("tenant_id")
      .eq("key", "ikhokha_app_id")
      .eq("value", ikAppId)
      .maybeSingle();

    if (!appIdRow) {
      console.error(`[ikhokha-webhook] Unknown app_id: ${ikAppId}`);
      return new Response(JSON.stringify({ error: "Unknown app_id" }), { status: 403 });
    }

    const tenantId = appIdRow.tenant_id;

    // ── 2. Fetch app_key for signature verification ─────────────────────────
    // Stored encrypted by save-ikhokha-keys; read only via get_tenant_secret.
    const { data: appKey, error: appKeyErr } = await supabase.rpc("get_tenant_secret", {
      p_tenant_id: tenantId,
      p_key:       "ikhokha_app_key",
    });

    if (appKeyErr || typeof appKey !== "string" || appKey.trim() === "") {
      console.error(`[ikhokha-webhook] No app_key for tenant=${tenantId}`, appKeyErr ?? "");
      return new Response(JSON.stringify({ error: "Configuration error" }), { status: 500 });
    }

    // ── 3. Verify HMAC-SHA256 signature ────────────────────────────────────
    const valid = await verifyIkSign(appKey, CALLBACK_PATH, rawBody, ikSign);
    if (!valid) {
      console.error(`[ikhokha-webhook] Signature mismatch tenant=${tenantId}`);
      return new Response(JSON.stringify({ error: "Invalid signature" }), { status: 403 });
    }

    // ── 4. Parse payload ──────────────────────────────────────────────────
    const body: {
      paylinkID:             string;
      status:                string;
      externalTransactionID: string;
      responseCode:          string;
    } = JSON.parse(rawBody);

    const { paylinkID, status, externalTransactionID, responseCode } = body;

    console.log(
      `[ikhokha-webhook] paylinkID=${paylinkID} status=${status} ` +
      `txn=${externalTransactionID} rc=${responseCode}`
    );

    // ── 5. Parse externalTransactionID → bookingId + paymentType ───────────
    // Format set by ikhokha-checkout: "<uuid>-<paymentType>-<timestamp>"
    // UUID is xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx (contains 4 dashes)
    // We anchor on the UUID pattern then capture the trailing segments.
    const uuidRegex =
      /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})-(\w+)-(\d+)$/i;
    const match = externalTransactionID.match(uuidRegex);

    const bookingId   = match ? match[1] : null;
    const paymentType = (match ? match[2] : "deposit").toLowerCase();

    // Signature is verified above. Declines and failed status callbacks release
    // only the matching, still-unpaid initial booking attempt.
    if (bookingId && (responseCode !== "00" || status !== "SUCCESS")) {
      const { error: releaseError } = await supabase.rpc("release_failed_gateway_booking", {
        p_booking_id: bookingId,
        p_tenant_id: tenantId,
        p_gateway: "ikhokha",
        p_checkout_reference: paylinkID,
        p_transaction_id: externalTransactionID,
        p_reason: `iKhokha reported failure status=${status}, responseCode=${responseCode}`,
      });
      if (releaseError) console.error("[ikhokha-webhook] Failed to release declined booking:", releaseError);
      return new Response("OK", { status: 200 });
    }
    if (responseCode !== "00") return new Response("OK", { status: 200 });

    // ── 6. Update bookings (column names match live schema) ─────────────────
    if (status === "SUCCESS") {
      let bookingFinancials: {
        total_amount: number;
        deposit_amount: number;
        balance_due: number;
        client_id: string | null;
      } | null = null;

      if (bookingId) {
        const { data: bookingState, error: bookingStateError } = await supabase
          .from("bookings")
          .select("id, status, total_amount, deposit_amount, balance_due, client_id")
          .eq("id", bookingId)
          .eq("tenant_id", tenantId)
          .maybeSingle();

        if (bookingStateError) {
          console.error("[ikhokha-webhook] failed to verify booking state:", bookingStateError);
          return new Response("Could not verify booking state", { status: 500 });
        }
        if (!bookingState) return new Response("OK", { status: 200 });
        bookingFinancials = {
          total_amount: Number(bookingState.total_amount),
          deposit_amount: Number(bookingState.deposit_amount),
          balance_due: Number(bookingState.balance_due),
          client_id: bookingState.client_id,
        };

        if (bookingState.status === "cancelled") {
          const { error: staleEventError } = await supabase.from("stale_payment_webhook_events").insert({
            tenant_id: tenantId,
            booking_id: bookingId,
            gateway: "ikhokha",
            payment_type: paymentType,
            checkout_reference: paylinkID,
            transaction_reference: externalTransactionID,
            amount: null,
            event_payload: body,
            review_status: "needs_review",
          });
          if (staleEventError) console.error("[ikhokha-webhook] Failed to record late success for cancelled booking:", staleEventError);
          return new Response("OK", { status: 200 });
        }
      }
      if (paymentType === "balance" && bookingId) {
        const { data: currentBooking, error: currentBookingError } = await supabase
          .from("bookings")
          .select("id, ikhokha_final_checkout_id")
          .eq("id", bookingId)
          .eq("tenant_id", tenantId)
          .maybeSingle();

        if (currentBookingError) {
          console.error("[ikhokha-webhook] failed to verify current balance paylink:", currentBookingError);
          return new Response("Could not verify current balance paylink", { status: 500 });
        }

        if (!currentBooking || currentBooking.ikhokha_final_checkout_id !== paylinkID) {
          const { error: staleEventError } = await supabase
            .from("stale_payment_webhook_events")
            .insert({
              tenant_id: tenantId,
              booking_id: bookingId,
              gateway: "ikhokha",
              payment_type: "balance",
              checkout_reference: paylinkID,
              transaction_reference: externalTransactionID,
              amount: null,
              event_payload: body,
              review_status: "needs_review",
            });

          if (staleEventError) {
            console.error("[ikhokha-webhook] failed to record stale balance paylink:", staleEventError);
            return new Response("Could not record stale payment event", { status: 500 });
          }

          console.warn(
            `[ikhokha-webhook] stale balance paylink recorded for manual reconciliation booking=${bookingId} paylinkID=${paylinkID}`
          );
          return new Response("OK", { status: 200 });
        }
      }

      const updateData: Record<string, unknown> = {
        payment_provider: "ikhokha",
        status: "confirmed",
      };

      if (paymentType === "deposit" || paymentType === "full") {
        updateData.deposit_paid        = true;
        updateData.ikhokha_checkout_id = paylinkID;
        updateData.ikhokha_link        = paylinkID;
      }

      if (paymentType === "balance" || paymentType === "full") {
        updateData.final_payment_paid        = true;
        updateData.full_payment_received     = true;
        updateData.balance_due               = 0;
        updateData.ikhokha_final_checkout_id = paylinkID;
        updateData.ikhokha_final_link        = paylinkID;
      }

      // Primary lookup: bookingId parsed out of externalTransactionID.
      // Fallback: match by the paylinkID we already stored on the booking
      // at checkout-creation time (ikhokha_checkout_id /
      // ikhokha_final_checkout_id) — mirrors how yoco-webhook falls back to
      // yoco_checkout_id when it can't resolve a booking id directly. This
      // is what protects us if externalTransactionID ever comes back
      // reformatted, truncated, or otherwise unparseable.
      let query = supabase.from("bookings").update(updateData).eq("tenant_id", tenantId);
      query = bookingId
        ? query.eq("id", bookingId)
        : query.or(`ikhokha_checkout_id.eq.${paylinkID},ikhokha_final_checkout_id.eq.${paylinkID}`);

      // A balance paylink is valid only while its ID is still the booking's
      // current final-payment checkout. Clearing that ID during a fee waiver
      // or service-price change makes any older external link harmless.
      if (paymentType === "balance") {
        query = query.eq("ikhokha_final_checkout_id", paylinkID);
      }

      const { data: updated, error: updateErr } = await query.select("id");

      if (updateErr) {
        console.error(`[ikhokha-webhook] booking update error:`, updateErr);
      } else if (!updated || updated.length === 0) {
        // Nothing matched either lookup — surface this loudly rather than
        // silently returning 200 with no booking ever touched.
        console.error(
          `[ikhokha-webhook] NO BOOKING MATCHED — txn=${externalTransactionID} ` +
          `parsedBookingId=${bookingId ?? "none"} paylinkID=${paylinkID} tenant=${tenantId}`
        );
      } else {
        const matchedId = updated[0].id;
        console.log(
          `[ikhokha-webhook] booking=${matchedId} updated OK type=${paymentType}`
        );

        // Record the verified gateway transaction in the shared payments
        // ledger. The iKhokha callback does not include an amount, so derive
        // it from the tenant-scoped booking that the server priced at checkout.
        const { data: paidBooking, error: paidBookingError } = await supabase
          .from("bookings")
          .select("id, client_id, tenant_id, total_amount, deposit_amount, balance_due")
          .eq("id", matchedId)
          .eq("tenant_id", tenantId)
          .single();

        if (paidBookingError || !paidBooking) {
          console.error("[ikhokha-webhook] could not load paid booking for ledger entry", paidBookingError);
          return new Response("Could not record payment", { status: 500 });
        }

        const financials = bookingFinancials ?? {
          total_amount: Number(paidBooking.total_amount),
          deposit_amount: Number(paidBooking.deposit_amount),
          balance_due: Number(paidBooking.balance_due),
          client_id: paidBooking.client_id,
        };
        const paidAmount = paymentType === "balance"
          ? (financials.balance_due > 0
              ? financials.balance_due
              : Math.max(0, financials.total_amount - financials.deposit_amount))
          : paymentType === "full"
            ? financials.total_amount
            : financials.deposit_amount;

        const { error: paymentInsertError } = await supabase
          .from("payments")
          .insert({
            booking_id: matchedId,
            client_id: financials.client_id,
            tenant_id: tenantId,
            amount: paidAmount,
            payment_type: paymentType,
            payment_method: "ikhokha",
            status: "completed",
            gateway: "ikhokha",
            transaction_id: externalTransactionID,
            completed_at: new Date().toISOString(),
          });

        if (paymentInsertError && paymentInsertError.code !== "23505") {
          console.error("[ikhokha-webhook] payment ledger insert failed", paymentInsertError);
          return new Response("Could not record payment", { status: 500 });
        }

        // ── 7. Fire confirmation email (non-fatal) ─────────────────────────
        try {
          const { data: emailResult, error: emailError } = await supabase.functions.invoke("send-booking-email", {
            body: {
              booking_id: matchedId,
              email_type:
                paymentType === "balance"
                  ? "balance_paid"
                  : paymentType === "full"
                    ? "full_payment_confirmed"
                    : "booking_confirmed",
            },
          });
          if (emailError || emailResult?.success !== true) {
            console.warn("[ikhokha-webhook] email was not accepted (non-fatal):", emailError ?? emailResult);
          } else {
            console.log("[ikhokha-webhook] email accepted:", emailResult);
          }
        } catch (emailErr) {
          console.warn("[ikhokha-webhook] email send failed (non-fatal):", emailErr);
        }
      }
    } else {
      console.log(
        `[ikhokha-webhook] FAILURE status=${status} for booking=${bookingId}`
      );
    }

    return new Response("OK", { status: 200 });
  } catch (err) {
    console.error("[ikhokha-webhook] unhandled error:", err);
    // Always return 200 so iKhokha doesn’t retry indefinitely
    return new Response("OK", { status: 200 });
  }
});
