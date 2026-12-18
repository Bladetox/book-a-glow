import { describe, it, expect, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/contexts/PublicTenantContext", () => ({ usePublicTenant: () => ({}) }));

import { defaultReferralOptions, resolveReferralOptions } from "./usePublicBusinessConfig";

describe("resolveReferralOptions", () => {
  it("offers Returning Client first by default", () => {
    expect(defaultReferralOptions[0]).toBe("Returning Client");
    expect(resolveReferralOptions(undefined)).toEqual(defaultReferralOptions);
  });

  it("keeps Returning Client when a tenant saved it", () => {
    const saved = JSON.stringify(["Returning Client", "TikTok", "Other"]);
    expect(resolveReferralOptions(saved)).toEqual(["Returning Client", "TikTok", "Other"]);
  });

  it("keeps a tenant's list without Returning Client as saved", () => {
    expect(resolveReferralOptions(JSON.stringify(["TikTok", "Other"]))).toEqual(["TikTok", "Other"]);
  });

  it("drops blank entries and falls back to the defaults when nothing usable is saved", () => {
    expect(resolveReferralOptions(JSON.stringify(["  TikTok ", ""]))).toEqual(["TikTok"]);
    expect(resolveReferralOptions(JSON.stringify(["", " "]))).toEqual(defaultReferralOptions);
    expect(resolveReferralOptions("not json")).toEqual(defaultReferralOptions);
  });
});
