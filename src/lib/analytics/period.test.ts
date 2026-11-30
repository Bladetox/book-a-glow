import { describe, expect, it } from "vitest";
import { bucketKey, bucketKeys, bucketLabel, inRange, periodWindow } from "./period";

describe("periodWindow", () => {
  it("7 days ends today and compares with the 7 days before", () => {
    const w = periodWindow("7d", "2026-11-30");
    expect(w.current).toEqual({ start: "2026-11-24", end: "2026-11-30" });
    expect(w.previous).toEqual({ start: "2026-11-17", end: "2026-11-23" });
    expect(w.bucket).toBe("day");
  });

  it("30 days uses daily buckets", () => {
    const w = periodWindow("30d", "2026-11-30");
    expect(w.current).toEqual({ start: "2026-11-01", end: "2026-11-30" });
    expect(w.previous).toEqual({ start: "2026-10-02", end: "2026-10-31" });
    expect(w.bucket).toBe("day");
  });

  it("90 days uses weekly buckets", () => {
    const w = periodWindow("90d", "2026-11-30");
    expect(w.current).toEqual({ start: "2026-09-02", end: "2026-11-30" });
    expect(w.previous).toEqual({ start: "2026-06-04", end: "2026-09-01" });
    expect(w.bucket).toBe("week");
  });

  it("12 months starts on the first of the month and compares with a year earlier", () => {
    const w = periodWindow("12m", "2026-11-30");
    expect(w.current).toEqual({ start: "2025-12-01", end: "2026-11-30" });
    expect(w.previous).toEqual({ start: "2024-12-01", end: "2025-11-30" });
    expect(w.bucket).toBe("month");
  });
});

describe("buckets", () => {
  it("keys weeks by their Monday and months by their first day", () => {
    expect(bucketKey("2026-11-30", "day")).toBe("2026-11-30");
    expect(bucketKey("2026-11-29", "week")).toBe("2026-11-23"); // Sunday → previous Monday
    expect(bucketKey("2026-11-30", "week")).toBe("2026-11-30"); // Monday
    expect(bucketKey("2026-11-17", "month")).toBe("2026-11-01");
  });

  it("lists every bucket that touches the range", () => {
    expect(bucketKeys({ start: "2026-11-28", end: "2026-12-01" }, "day")).toEqual([
      "2026-11-28", "2026-11-29", "2026-11-30", "2026-12-01",
    ]);
    expect(bucketKeys({ start: "2026-11-26", end: "2026-12-08" }, "week")).toEqual([
      "2026-11-23", "2026-11-30", "2026-12-07",
    ]);
    expect(bucketKeys({ start: "2026-10-15", end: "2026-12-01" }, "month")).toEqual([
      "2026-10-01", "2026-11-01", "2026-12-01",
    ]);
  });

  it("labels buckets for chart axes", () => {
    expect(bucketLabel("2026-11-03", "day")).toBe("3 Nov");
    expect(bucketLabel("2026-11-02", "week")).toBe("2 Nov");
    expect(bucketLabel("2026-11-01", "month")).toBe("Nov");
  });

  it("checks inclusive ranges", () => {
    const r = { start: "2026-11-01", end: "2026-11-30" };
    expect(inRange("2026-11-01", r)).toBe(true);
    expect(inRange("2026-11-30", r)).toBe(true);
    expect(inRange("2026-12-01", r)).toBe(false);
    expect(inRange(null, r)).toBe(false);
  });
});
