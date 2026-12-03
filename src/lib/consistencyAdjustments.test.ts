import { describe, it, expect } from "vitest";
import {
  adjustmentsInStreak,
  formatDelta,
  previewCount,
  qualificationChange,
  stepDelta,
  sumDeltas,
  validateAdjustment,
  type ConsistencyAdjustment,
} from "./consistencyAdjustments";

const adj = (delta: number, effective_date: string, id = effective_date): ConsistencyAdjustment => ({
  id,
  canonical_client_id: "c1",
  delta,
  effective_date,
  reason: "Visit booked under a companion's account",
  created_at: `${effective_date}T10:00:00Z`,
});

describe("validateAdjustment", () => {
  const ok = { delta: 1, date: "2026-12-03", reason: "Companion booking", today: "2026-12-03" };

  it("accepts a dated, reasoned adjustment up to today", () => {
    expect(validateAdjustment(ok)).toBeNull();
    expect(validateAdjustment({ ...ok, delta: -2, date: "2026-11-19" })).toBeNull();
  });

  it("rejects zero, fractional and out-of-range amounts", () => {
    expect(validateAdjustment({ ...ok, delta: 0 })).toMatch(/how many/);
    expect(validateAdjustment({ ...ok, delta: 1.5 })).toMatch(/how many/);
    expect(validateAdjustment({ ...ok, delta: 51 })).toMatch(/how many/);
    expect(validateAdjustment({ ...ok, delta: -51 })).toMatch(/how many/);
  });

  it("requires a date that is not in the future", () => {
    expect(validateAdjustment({ ...ok, date: null })).toMatch(/date/);
    expect(validateAdjustment({ ...ok, date: "2026-12-04" })).toMatch(/on or before today/);
  });

  it("requires a trimmed reason of 3 to 500 characters", () => {
    expect(validateAdjustment({ ...ok, reason: "  ab " })).toMatch(/reason/);
    expect(validateAdjustment({ ...ok, reason: "x".repeat(501) })).toMatch(/500/);
  });
});

describe("stepDelta", () => {
  it("skips zero in both directions", () => {
    expect(stepDelta(1, -1, -5)).toBe(-1);
    expect(stepDelta(-1, 1, -5)).toBe(1);
  });

  it("never goes below the guest's current count or above the limit", () => {
    expect(stepDelta(-3, -1, -3)).toBe(-3);
    expect(stepDelta(1, -1, 0)).toBe(1);
    expect(stepDelta(50, 1, -3)).toBe(50);
  });
});

describe("previewCount and qualificationChange", () => {
  it("floors the preview at zero", () => {
    expect(previewCount(2, -5)).toBe(0);
    expect(previewCount(5, 1)).toBe(6);
  });

  it("reports when the consistency rate is gained or lost", () => {
    expect(qualificationChange(false, 6, 6)).toBe("gains");
    expect(qualificationChange(true, 5, 6)).toBe("loses");
    expect(qualificationChange(true, 13, 6)).toBeNull();
    expect(qualificationChange(false, 4, 6)).toBeNull();
  });
});

describe("adjustmentsInStreak", () => {
  const list = [adj(1, "2026-12-18"), adj(-1, "2026-11-20"), adj(1, "2026-08-01")];

  it("keeps only adjustments dated within the current streak", () => {
    expect(adjustmentsInStreak(list, "2026-11-19").map((a) => a.effective_date)).toEqual([
      "2026-12-18",
      "2026-11-20",
    ]);
    expect(sumDeltas(adjustmentsInStreak(list, "2026-11-19"))).toBe(0);
  });

  it("returns nothing when the guest has no live streak", () => {
    expect(adjustmentsInStreak(list, null)).toEqual([]);
  });
});

describe("formatDelta", () => {
  it("signs the amount", () => {
    expect(formatDelta(2)).toBe("+2");
    expect(formatDelta(-1)).toBe("-1");
  });
});
