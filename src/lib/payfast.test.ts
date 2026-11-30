import { describe, expect, it } from "vitest";
import { resolvePayfastMode } from "./payfast";

describe("resolvePayfastMode", () => {
  it("offers live PayFast when the tenant has enabled it (the only key guests can read)", () => {
    expect(resolvePayfastMode({ payfast_enabled: "true" })).toBe("live");
  });

  it("does not offer PayFast to guests when it is not enabled", () => {
    expect(resolvePayfastMode({})).toBeNull();
    expect(resolvePayfastMode({ payfast_enabled: "false" })).toBeNull();
  });

  it("offers sandbox only where payfast_mode is readable, i.e. to the tenant's own admins", () => {
    expect(resolvePayfastMode({ payfast_enabled: "false", payfast_mode: "sandbox" })).toBe("sandbox");
  });

  it("does not treat a saved live mode as enabled on its own", () => {
    expect(resolvePayfastMode({ payfast_mode: "live" })).toBeNull();
    expect(resolvePayfastMode({ payfast_enabled: "false", payfast_mode: "live" })).toBeNull();
  });

  it("prefers live once enabled, whatever mode value is visible", () => {
    expect(resolvePayfastMode({ payfast_enabled: "true", payfast_mode: "live" })).toBe("live");
  });
});
