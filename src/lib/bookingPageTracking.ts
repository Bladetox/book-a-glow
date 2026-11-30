/**
 * Anonymous booking-link visit tracking for the Analytics tab.
 *
 * Records which steps of the public booking flow a visit reached and where the
 * visit came from. Sends no personal data: the visit ID is a random UUID kept in
 * this tab's sessionStorage, and nothing about the guest is included.
 *
 * Tracking is fire-and-forget: it never throws and never delays the booking.
 * The server (`track_booking_page_event`) ignores the business's own admins,
 * duplicate visits, steps without a visit and unknown values.
 */
import { supabase } from "@/integrations/supabase/client";

export type BookingPageEvent =
  | "visit"
  | "service_selected"
  | "time_selected"
  | "details_completed"
  | "booking_submitted";

export const TRACKING_SOURCES = [
  "instagram", "whatsapp", "facebook", "google", "tiktok", "x",
  "email", "website", "qr", "other", "direct",
] as const;
export type TrackingSource = (typeof TRACKING_SOURCES)[number];

const SOURCE_ALIASES: Record<string, TrackingSource> = {
  ig: "instagram", insta: "instagram",
  wa: "whatsapp", whatsapp_status: "whatsapp",
  fb: "facebook", meta: "facebook",
  gmb: "google", google_business: "google", maps: "google",
  tt: "tiktok",
  twitter: "x",
  mail: "email", newsletter: "email",
  web: "website", site: "website",
  qrcode: "qr", qr_code: "qr", flyer: "qr",
};

const NEXTSLOT_DOMAINS = ["nextslot.co.za", "nextslot.app"];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function hostMatches(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

function sourceFromParam(value: string | null): TrackingSource | null {
  const v = (value ?? "").trim().toLowerCase();
  if (!v) return null;
  if ((TRACKING_SOURCES as readonly string[]).includes(v)) return v as TrackingSource;
  return SOURCE_ALIASES[v] ?? "other";
}

function sourceFromReferrer(referrer: string, ownHost: string): TrackingSource {
  let host: string;
  try {
    host = new URL(referrer).hostname.toLowerCase();
  } catch {
    return "direct";
  }
  if (!host || host === ownHost.toLowerCase()) return "direct";
  if (NEXTSLOT_DOMAINS.some((d) => hostMatches(host, d))) return "direct";

  if (host === "mail.google.com" || hostMatches(host, "outlook.live.com") ||
      hostMatches(host, "outlook.office.com") || hostMatches(host, "mail.yahoo.com")) return "email";
  if (hostMatches(host, "instagram.com")) return "instagram";
  if (hostMatches(host, "facebook.com") || hostMatches(host, "fb.com") || hostMatches(host, "messenger.com")) return "facebook";
  if (hostMatches(host, "whatsapp.com") || host === "wa.me") return "whatsapp";
  if (hostMatches(host, "tiktok.com")) return "tiktok";
  if (host === "t.co" || hostMatches(host, "x.com") || hostMatches(host, "twitter.com")) return "x";
  if (/(^|\.)google\.[a-z.]+$/.test(host)) return "google";
  return "website";
}

/** Where this visit came from: `?src=` → `utm_source` → referrer → direct. */
export function detectSource(search: string, referrer: string, ownHost: string): TrackingSource {
  const params = new URLSearchParams(search);
  return (
    sourceFromParam(params.get("src")) ??
    sourceFromParam(params.get("utm_source")) ??
    sourceFromReferrer(referrer, ownHost)
  );
}

type KeyValueStorage = Pick<Storage, "getItem" | "setItem">;

const memoryVisitIds = new Map<string, string>();

function randomUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // RFC 4122 v4 fallback for older browsers.
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** One visit ID per business per browser tab. Falls back to memory when storage is blocked. */
export function getVisitId(tenantId: string, storage?: KeyValueStorage): string {
  const key = `ns_visit_${tenantId}`;
  try {
    const store = storage ?? window.sessionStorage;
    const existing = store.getItem(key);
    if (existing && UUID_RE.test(existing)) return existing;
    const id = memoryVisitIds.get(key) ?? randomUuid();
    store.setItem(key, id);
    memoryVisitIds.set(key, id);
    return id;
  } catch {
    const id = memoryVisitIds.get(key) ?? randomUuid();
    memoryVisitIds.set(key, id);
    return id;
  }
}

const BOT_RE = /bot|crawler|spider|crawling|headless|lighthouse|preview|facebookexternalhit|slurp|bingpreview/i;

export function isLikelyBot(userAgent: string, webdriver: boolean): boolean {
  return webdriver || BOT_RE.test(userAgent);
}

export function uniqueServiceIds(ids: readonly string[]): string[] {
  return [...new Set(ids.filter((id) => UUID_RE.test(id)))];
}

/** Record a booking-page event. Never throws, never awaited by callers. */
export function trackBookingPageEvent(
  tenantId: string | null | undefined,
  event: BookingPageEvent,
  options: { serviceIds?: readonly string[] } = {},
): void {
  try {
    if (!tenantId || typeof window === "undefined") return;
    if (isLikelyBot(navigator.userAgent ?? "", navigator.webdriver === true)) return;

    const serviceIds = options.serviceIds ? uniqueServiceIds(options.serviceIds) : [];
    void supabase
      .rpc("track_booking_page_event", {
        p_tenant_id: tenantId,
        p_visit_id: getVisitId(tenantId),
        p_event: event,
        p_source: detectSource(window.location.search, document.referrer, window.location.hostname),
        p_service_ids: serviceIds.length > 0 ? serviceIds : undefined,
      })
      .then(
        () => undefined,
        () => undefined,
      );
  } catch {
    // Tracking must never affect booking.
  }
}
