/**
 * Shared sign-up helpers for the Onboarding and Login pages.
 *
 * Email confirmation means the business is created after sign-up, possibly on
 * another device. The details are therefore stored with the new auth user
 * (user metadata) as well as in this browser.
 */
import { supabase } from "@/integrations/supabase/client";
import { edgeFunctionHeaders, edgeFunctionUrl } from "@/lib/tenant-resolver";

export type PlanId = "starter" | "flow" | "professional";

export interface OnboardingService {
  name: string;
  price: string;
  duration: string;
}

export interface OnboardingPayload {
  business_name: string;
  business_type: string;
  theme_id: string;
  services: OnboardingService[];
  schedule: Record<string, string>;
  selected_plan: PlanId;
}

export interface OnboardingDraft {
  step: number;
  businessType: string | null;
  businessName: string;
  email: string;
  services: OnboardingService[];
  scheduleIndex: number;
  selectedPlan: PlanId;
  awaitingConfirmation: boolean;
}

export const PENDING_ONBOARDING_KEY = "nextslot_pending_onboarding";
export const ONBOARDING_DRAFT_KEY = "nextslot_onboarding_draft";
export const PENDING_METADATA_KEY = "pending_onboarding";

const DRAFT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
// User metadata travels inside every access token, so an unusually long
// service list stays in this browser only rather than bloating the token.
const MAX_METADATA_BYTES = 6000;

const nameKey = (name: string) => name.trim().toLowerCase();

/** Indexes of services whose name repeats an earlier one. */
export function duplicateServiceIndexes(services: OnboardingService[]): Set<number> {
  const seen = new Set<string>();
  const duplicates = new Set<number>();
  services.forEach((service, i) => {
    const key = nameKey(service.name);
    if (!key) return;
    if (seen.has(key)) duplicates.add(i);
    seen.add(key);
  });
  return duplicates;
}

/**
 * Makes repeated service names unique ("Facial", "Facial (2)"). The database
 * rejects a repeated name, which would fail the whole setup. Details saved
 * before the form blocked repeats still need this; nothing is dropped, since
 * the price or duration may differ.
 */
export function withUniqueServiceNames(services: OnboardingService[]): OnboardingService[] {
  const taken = new Set(services.map((s) => nameKey(s.name)));
  const duplicates = duplicateServiceIndexes(services);
  return services.map((service, i) => {
    if (!duplicates.has(i)) return service;
    let n = 2;
    while (taken.has(nameKey(`${service.name.trim()} (${n})`))) n++;
    const name = `${service.name.trim()} (${n})`;
    taken.add(nameKey(name));
    return { ...service, name };
  });
}

function asPayload(value: unknown): OnboardingPayload | null {
  if (!value || typeof value !== "object") return null;
  const payload = value as Partial<OnboardingPayload>;
  if (typeof payload.business_name !== "string" || !payload.business_name.trim()) return null;
  const services = Array.isArray(payload.services)
    ? payload.services.filter((s) => typeof s?.name === "string")
    : [];
  return { ...(payload as OnboardingPayload), services };
}

function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be blocked or full; sign-up still works without it.
  }
}

/** Metadata to attach at sign-up, or nothing when the details are too large. */
export function pendingMetadata(payload: OnboardingPayload): Record<string, unknown> {
  const bytes = new TextEncoder().encode(JSON.stringify(payload)).length;
  return bytes <= MAX_METADATA_BYTES ? { [PENDING_METADATA_KEY]: payload } : {};
}

export function savePendingLocally(userId: string, payload: OnboardingPayload): void {
  writeJson(PENDING_ONBOARDING_KEY, { ...payload, user_id: userId });
}

function readPendingLocally(userId: string): OnboardingPayload | null {
  const stored = readJson(PENDING_ONBOARDING_KEY) as { user_id?: string } | null;
  // Never build one person's business from another person's saved details.
  if (stored?.user_id && stored.user_id !== userId) return null;
  return asPayload(stored);
}

/** Saved sign-up details, newest source first: server row, this browser, auth user. */
export async function readPendingOnboarding(userId: string): Promise<OnboardingPayload | null> {
  try {
    const { data } = await supabase
      .from("pending_onboarding")
      .select("payload")
      .eq("user_id", userId)
      .maybeSingle();
    const saved = asPayload(data?.payload);
    if (saved) return saved;
  } catch {
    // fall through to the other copies
  }

  const local = readPendingLocally(userId);
  if (local) return local;

  try {
    const { data } = await supabase.auth.getUser();
    if (data.user?.id !== userId) return null;
    return asPayload(data.user.user_metadata?.[PENDING_METADATA_KEY]);
  } catch {
    return null;
  }
}

export async function clearPendingOnboarding(userId: string): Promise<void> {
  clearDraft();
  try {
    localStorage.removeItem(PENDING_ONBOARDING_KEY);
  } catch {
    // ignore
  }
  // The business exists by now, so a slow or failed clean-up must not hold
  // the user back from their dashboard.
  await Promise.race([
    Promise.allSettled([
      supabase.from("pending_onboarding").delete().eq("user_id", userId),
      supabase.auth.updateUser({ data: { [PENDING_METADATA_KEY]: null } }),
    ]),
    new Promise((resolve) => setTimeout(resolve, 3000)),
  ]);
}

export const SETUP_FAILED_MESSAGE =
  "We couldn't finish setting up your business. Your details are safe. Please try again.";

/** Creates the business and returns its id. Throws a message fit to show. */
export async function createTenantFromPayload(
  accessToken: string,
  payload: OnboardingPayload,
): Promise<string> {
  let res: Response;
  try {
    res = await fetch(edgeFunctionUrl("create-tenant"), {
      method: "POST",
      headers: edgeFunctionHeaders(accessToken),
      body: JSON.stringify({ ...payload, services: withUniqueServiceNames(payload.services) }),
    });
  } catch {
    throw new Error("We couldn't reach NextSlot. Check your connection and try again.");
  }

  const json = (await res.json().catch(() => ({}))) as { tenant_id?: unknown; error?: unknown };
  // 409 means this person's business already exists, which is a success here.
  if ((res.ok || res.status === 409) && typeof json.tenant_id === "string" && json.tenant_id.trim()) {
    return json.tenant_id;
  }
  console.error("create-tenant failed:", res.status, json.error);
  throw new Error(SETUP_FAILED_MESSAGE);
}

export function saveDraft(draft: OnboardingDraft): void {
  writeJson(ONBOARDING_DRAFT_KEY, { ...draft, savedAt: Date.now() });
}

export function readDraft(): OnboardingDraft | null {
  const stored = readJson(ONBOARDING_DRAFT_KEY) as (OnboardingDraft & { savedAt?: number }) | null;
  if (!stored || typeof stored !== "object" || !Array.isArray(stored.services)) return null;
  if (!stored.savedAt || Date.now() - stored.savedAt > DRAFT_MAX_AGE_MS) {
    clearDraft();
    return null;
  }
  return stored;
}

export function clearDraft(): void {
  try {
    localStorage.removeItem(ONBOARDING_DRAFT_KEY);
  } catch {
    // ignore
  }
}

/** Sends the confirmation email again. Returns an error message, or null. */
export async function resendConfirmation(email: string): Promise<string | null> {
  try {
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/login` },
    });
    if (!error) return null;
    return error.status === 429 || /rate limit|security purposes/i.test(error.message)
      ? "Please wait a minute before asking for another email."
      : "We couldn't send the email. Please try again shortly.";
  } catch {
    return "We couldn't send the email. Check your connection and try again.";
  }
}
