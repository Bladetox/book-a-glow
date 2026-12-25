import { beforeEach, describe, expect, it, vi } from "vitest";

const { maybeSingle, getUser, updateUser, resend } = vi.hoisted(() => ({
  maybeSingle: vi.fn(),
  getUser: vi.fn(),
  updateUser: vi.fn(),
  resend: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle }) }),
      delete: () => ({ eq: () => Promise.resolve({ error: null }) }),
    }),
    auth: { getUser, updateUser, resend },
  },
}));

import {
  ONBOARDING_DRAFT_KEY,
  PENDING_ONBOARDING_KEY,
  SETUP_FAILED_MESSAGE,
  clearPendingOnboarding,
  createTenantFromPayload,
  duplicateServiceIndexes,
  pendingMetadata,
  readDraft,
  readPendingOnboarding,
  resendConfirmation,
  saveDraft,
  savePendingLocally,
  withUniqueServiceNames,
  type OnboardingPayload,
} from "./onboarding";

const svc = (name: string, price = "100") => ({ name, price, duration: "30" });
const payload = (business_name = "Glow"): OnboardingPayload => ({
  business_name,
  business_type: "Beautician",
  theme_id: "beautician",
  services: [svc("Facial")],
  schedule: { mon: "09:00-17:00" },
  selected_plan: "flow",
});

const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, value),
  removeItem: (key: string) => void store.delete(key),
});

beforeEach(() => {
  store.clear();
  vi.clearAllMocks();
  maybeSingle.mockResolvedValue({ data: null });
  getUser.mockResolvedValue({ data: { user: null } });
  updateUser.mockResolvedValue({ error: null });
});

describe("service names", () => {
  it("flags repeats ignoring case and spaces, but not blanks", () => {
    expect([...duplicateServiceIndexes([svc("Facial"), svc(" facial "), svc(""), svc("")])]).toEqual([1]);
  });

  it("renames repeats without dropping a service or reusing a taken name", () => {
    const result = withUniqueServiceNames([svc("Facial"), svc("Facial", "200"), svc("Facial (2)"), svc("Facial")]);
    expect(result.map((s) => s.name)).toEqual(["Facial", "Facial (3)", "Facial (2)", "Facial (4)"]);
    expect(result[1].price).toBe("200");
  });
});

describe("readPendingOnboarding", () => {
  it("finds the details on another device through the auth user", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1", user_metadata: pendingMetadata(payload()) } } });
    expect((await readPendingOnboarding("u1"))?.business_name).toBe("Glow");
  });

  it("ignores details saved in this browser by someone else", async () => {
    savePendingLocally("someone-else", payload());
    expect(await readPendingOnboarding("u1")).toBeNull();
  });

  it("prefers this browser's details over the auth user's older copy", async () => {
    savePendingLocally("u1", payload("New"));
    getUser.mockResolvedValue({ data: { user: { id: "u1", user_metadata: pendingMetadata(payload("Old")) } } });
    expect((await readPendingOnboarding("u1"))?.business_name).toBe("New");
  });
});

it("keeps very large details out of the access token", () => {
  const big = { ...payload(), services: Array.from({ length: 200 }, (_, i) => svc(`Service number ${i}`)) };
  expect(pendingMetadata(big)).toEqual({});
});

it("clears every saved copy once the business exists", async () => {
  savePendingLocally("u1", payload());
  localStorage.setItem(ONBOARDING_DRAFT_KEY, "{}");
  await clearPendingOnboarding("u1");
  expect(localStorage.getItem(PENDING_ONBOARDING_KEY)).toBeNull();
  expect(localStorage.getItem(ONBOARDING_DRAFT_KEY)).toBeNull();
  expect(updateUser).toHaveBeenCalledWith({ data: { pending_onboarding: null } });
});

describe("createTenantFromPayload", () => {
  const respond = (status: number, body: unknown) =>
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status })));

  it("treats an existing business as success", async () => {
    respond(409, { tenant_id: "glow", error: "User already owns a tenant" });
    await expect(createTenantFromPayload("t", payload())).resolves.toBe("glow");
  });

  it("shows a plain message instead of the server's error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    respond(500, { error: "services: ON CONFLICT" });
    await expect(createTenantFromPayload("t", payload())).rejects.toThrow(SETUP_FAILED_MESSAGE);
  });
});

describe("draft", () => {
  const draft = {
    step: 3, businessType: "Barber", businessName: "Cuts", email: "a@b.co", services: [svc("Cut")],
    scheduleIndex: 1, selectedPlan: "starter" as const, awaitingConfirmation: false,
  };

  it("survives a refresh", () => {
    saveDraft(draft);
    expect(readDraft()).toMatchObject(draft);
  });

  it("expires after a week and tolerates bad data", () => {
    localStorage.setItem(ONBOARDING_DRAFT_KEY, JSON.stringify({ ...draft, savedAt: Date.now() - 8 * 864e5 }));
    expect(readDraft()).toBeNull();
    localStorage.setItem(ONBOARDING_DRAFT_KEY, "{oops");
    expect(readDraft()).toBeNull();
  });
});

it("explains the resend limit in plain words", async () => {
  resend.mockResolvedValue({ error: { status: 429, message: "email rate limit exceeded" } });
  expect(await resendConfirmation("a@b.co")).toMatch(/wait a minute/);
});
