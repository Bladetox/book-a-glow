import { describe, expect, it } from "vitest";
import { availabilityWindows, availableMinutesByDate, spanMinutes, toMinutes, type AvailabilityRow } from "./availability";

const row = (over: Partial<AvailabilityRow>): AvailabilityRow => ({
  staff_id: "s1",
  day_of_week: 1,
  day_enabled: true,
  is_available: true,
  slot_start_time: "09:00:00",
  slot_end_time: "17:00:00",
  specific_date: null,
  ...over,
});

describe("time helpers", () => {
  it("parses HH:MM[:SS]", () => {
    expect(toMinutes("09:30:00")).toBe(570);
    expect(toMinutes("bad")).toBeNull();
    expect(toMinutes(null)).toBeNull();
  });

  it("measures spans, including ones that cross midnight", () => {
    expect(spanMinutes("09:00", "10:30")).toBe(90);
    expect(spanMinutes("22:00", "01:00")).toBe(180);
    expect(spanMinutes(null, "10:00")).toBe(0);
  });
});

describe("availableMinutesByDate", () => {
  // 2026-11-30 is a Monday (day_of_week 1), 2026-12-01 a Tuesday.
  const range = { start: "2026-11-30", end: "2026-12-01" };

  it("uses recurring weekday rows", () => {
    const m = availableMinutesByDate([row({})], range);
    expect(m.get("2026-11-30")).toBe(480);
    expect(m.get("2026-12-01") ?? 0).toBe(0);
  });

  it("adds several slots and several staff", () => {
    const m = availableMinutesByDate([
      row({ slot_start_time: "08:00", slot_end_time: "12:00" }),
      row({ slot_start_time: "13:00", slot_end_time: "17:00" }),
      row({ staff_id: "s2", slot_start_time: "09:00", slot_end_time: "10:00" }),
    ], range);
    expect(m.get("2026-11-30")).toBe(540);
  });

  it("ignores disabled or unavailable recurring rows", () => {
    const m = availableMinutesByDate([
      row({ day_enabled: false }),
      row({ is_available: false, slot_start_time: "18:00", slot_end_time: "19:00" }),
    ], range);
    expect(m.get("2026-11-30") ?? 0).toBe(0);
  });

  it("lets a date override replace that day's recurring rows", () => {
    const m = availableMinutesByDate([
      row({}),
      row({ specific_date: "2026-11-30", slot_start_time: "10:00", slot_end_time: "12:00" }),
    ], range);
    expect(m.get("2026-11-30")).toBe(120);
  });

  it("treats a disabled override as a day off", () => {
    const m = availableMinutesByDate([
      row({}),
      row({ specific_date: "2026-11-30", day_enabled: false }),
    ], range);
    expect(m.get("2026-11-30") ?? 0).toBe(0);
  });

  it("only affects the staff member who has the override", () => {
    const m = availableMinutesByDate([
      row({}),
      row({ staff_id: "s2" }),
      row({ staff_id: "s2", specific_date: "2026-11-30", day_enabled: false }),
    ], range);
    expect(m.get("2026-11-30")).toBe(480);
  });
});

describe("availabilityWindows", () => {
  it("returns open windows per date in minutes from midnight", () => {
    const w = availabilityWindows([row({ slot_start_time: "22:00", slot_end_time: "01:00" })], {
      start: "2026-11-30", end: "2026-11-30",
    });
    expect(w).toEqual([{ date: "2026-11-30", startMin: 1320, endMin: 1500 }]);
  });
});
