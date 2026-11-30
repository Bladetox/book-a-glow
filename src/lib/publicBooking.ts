import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

/**
 * Guest (not signed in) access to a single booking.
 *
 * Guests book without an account, so they run as the anon role. anon has no
 * direct access to the bookings or booking_items tables; these SECURITY DEFINER
 * RPCs are keyed by the booking UUID the guest received at checkout and return
 * or change only what the public pages need.
 */

export type PublicBookingSummary =
  Database["public"]["Functions"]["get_public_booking_summary"]["Returns"][number];

export type PayshapIntent = "deposit" | "full";

/** Date, time and amounts for the payment return page. Null when not found. */
export async function fetchPublicBookingSummary(bookingId: string): Promise<PublicBookingSummary | null> {
  const { data, error } = await supabase
    .rpc("get_public_booking_summary", { p_booking_id: bookingId })
    .maybeSingle();
  if (error) throw error;
  return data ?? null;
}

/**
 * Marks a pending booking as paid by PayShap ('payment_claimed') so the tenant
 * can verify the transfer. Safe to retry with the same intent; rejects a
 * different intent once claimed.
 */
export async function claimPayshapPayment(
  bookingId: string,
  tenantId: string,
  intent: PayshapIntent,
): Promise<void> {
  const { error } = await supabase.rpc("claim_payshap_payment", {
    p_booking_id: bookingId,
    p_tenant_id: tenantId,
    p_intent: intent,
  });
  if (error) throw error;
}
