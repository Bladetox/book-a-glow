export type PayfastMode = "live" | "sandbox";

/**
 * Which PayFast checkout the booking page should offer, from the tenant's
 * app_settings rows as the current viewer can read them.
 *
 * - Guests can read only `payfast_enabled`, which save-payfast-keys sets to
 *   "true" once live keys (and a passphrase) are saved: they get live PayFast.
 * - `payfast_mode` is readable only by the tenant's own admins, so a sandbox
 *   setup is offered to them for testing and to nobody else.
 */
export function resolvePayfastMode(settings: Record<string, string>): PayfastMode | null {
  if (settings.payfast_enabled === "true") return "live";
  if (settings.payfast_mode === "sandbox") return "sandbox";
  return null;
}
