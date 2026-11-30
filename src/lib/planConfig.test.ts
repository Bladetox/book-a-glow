import { describe, expect, it } from "vitest";
import { hasCompletedPaymentSetup } from "./planConfig";

const none = { hasPayShap: false, hasYoco: false, hasIkhokha: false, hasPayfast: false };

describe("hasCompletedPaymentSetup", () => {
  it("starter needs PayShap", () => {
    expect(hasCompletedPaymentSetup({ plan: "starter", ...none, hasPayShap: true })).toBe(true);
    expect(hasCompletedPaymentSetup({ plan: "starter", ...none })).toBe(false);
  });

  it("starter does not count card gateways, which the plan does not include", () => {
    expect(hasCompletedPaymentSetup({ plan: "starter", ...none, hasYoco: true })).toBe(false);
  });

  it("card plans need at least one card gateway", () => {
    for (const plan of ["flow", "professional", "studio"]) {
      expect(hasCompletedPaymentSetup({ plan, ...none, hasYoco: true })).toBe(true);
      expect(hasCompletedPaymentSetup({ plan, ...none, hasIkhokha: true })).toBe(true);
      expect(hasCompletedPaymentSetup({ plan, ...none, hasPayfast: true })).toBe(true);
      expect(hasCompletedPaymentSetup({ plan, ...none, hasPayShap: true })).toBe(false);
      expect(hasCompletedPaymentSetup({ plan, ...none })).toBe(false);
    }
  });

  it("lifetime-free tenants are set up with PayShap or any card gateway", () => {
    expect(hasCompletedPaymentSetup({ plan: "starter", is_lifetime_free: true, ...none, hasPayShap: true })).toBe(true);
    // A lifetime-free tenant on a card plan that takes Yoco payments is set up.
    expect(hasCompletedPaymentSetup({ plan: "professional", is_lifetime_free: true, ...none, hasYoco: true })).toBe(true);
    expect(hasCompletedPaymentSetup({ plan: "lifetime_free", is_lifetime_free: true, ...none })).toBe(false);
  });

  it("treats a missing plan as starter", () => {
    expect(hasCompletedPaymentSetup({ plan: null, ...none, hasPayShap: true })).toBe(true);
    expect(hasCompletedPaymentSetup({ plan: undefined, ...none, hasYoco: true })).toBe(false);
  });
});
