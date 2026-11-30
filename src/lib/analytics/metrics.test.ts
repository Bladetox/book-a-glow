import { describe, expect, it } from "vitest";
import type { AvailabilityRow } from "./availability";
import {
  bookedValue, bookingSeries, paymentStatus, revenueSplit, busyGrid, collectedSeries, completedCount, earningsPerHour,
  fillRate, fillSeries, leadTimeBuckets, lostSeries, lostSummary, multiServiceShare,
  newVsReturning, pctChange, rebooking, returnGaps, servicePerformance, sumCollected,
  topClientShare, travelSeries, travelSummary, weekdayHours,
  type AnalyticsBooking, type AnalyticsPayment,
} from "./metrics";

let seq = 0;
const bk = (over: Partial<AnalyticsBooking> = {}): AnalyticsBooking => ({
  id: `b${++seq}`,
  booking_date: "2026-11-30",
  start_time: "09:00:00",
  end_time: "10:00:00",
  status: "completed",
  total_amount: 500,
  created_at: new Date(2026, 10, 20, 9, 0).toISOString(),
  cancelled_at: null,
  is_call_out: false,
  call_out_fee: null,
  call_out_distance_km: null,
  balance_due: 0,
  fully_paid: true,
  clientKey: "c1",
  items: [{ service_id: "s-wax", service_name: "Leg wax", price: 500, quantity: 1, duration_minutes: 60 }],
  ...over,
});

const pay = (date: Date, amount: number): AnalyticsPayment => ({ amount, created_at: date.toISOString() });

const NOV = { start: "2026-11-01", end: "2026-11-30" };

describe("money", () => {
  it("sums collected payments by local payment date", () => {
    const payments = [pay(new Date(2026, 10, 1, 8), 100), pay(new Date(2026, 10, 30, 22), 50), pay(new Date(2026, 11, 1, 1), 999)];
    expect(sumCollected(payments, NOV)).toBe(150);
  });

  it("builds a collected series with empty buckets filled", () => {
    const payments = [pay(new Date(2026, 10, 2, 8), 100), pay(new Date(2026, 10, 2, 9), 20)];
    const s = collectedSeries(payments, { start: "2026-11-01", end: "2026-11-03" }, "day");
    expect(s).toEqual([
      { key: "2026-11-01", value: 0 },
      { key: "2026-11-02", value: 120 },
      { key: "2026-11-03", value: 0 },
    ]);
  });

  it("counts booked value only for bookings that are not cancelled or no-shows", () => {
    expect(bookedValue([bk(), bk({ status: "confirmed", total_amount: 300 }), bk({ status: "cancelled" }), bk({ status: "no_show" })])).toBe(800);
  });

  it("buckets booked value and booking counts", () => {
    const s = bookingSeries([bk({ booking_date: "2026-11-02" }), bk({ booking_date: "2026-11-03", status: "cancelled" })],
      { start: "2026-11-01", end: "2026-11-03" }, "day");
    expect(s.map((r) => [r.key, r.value, r.count])).toEqual([
      ["2026-11-01", 0, 0], ["2026-11-02", 500, 1], ["2026-11-03", 0, 0],
    ]);
  });

  it("shows what is still owed on appointments up to today", () => {
    const r = paymentStatus([
      bk({ total_amount: 500, balance_due: 0, fully_paid: true }),
      bk({ total_amount: 400, balance_due: 300, fully_paid: false }),
      bk({ total_amount: 900, balance_due: 900, fully_paid: false, booking_date: "2026-12-05" }), // future
      bk({ status: "cancelled", total_amount: 700, balance_due: 700, fully_paid: false }),
    ], "2026-11-30");
    expect(r).toEqual({ booked: 900, owed: 300, paidShare: 600 / 900 });
  });

  it("splits service value from call-out fees", () => {
    expect(revenueSplit([bk({ total_amount: 650, call_out_fee: 150 }), bk({ status: "cancelled", call_out_fee: 99 })]))
      .toEqual({ services: 500, callOutFees: 150, total: 650 });
  });

  it("counts both completed spellings", () => {
    expect(completedCount([bk(), bk({ status: "complete" }), bk({ status: "confirmed" })])).toBe(2);
  });
});

describe("time", () => {
  it("earns per hour from completed appointments only", () => {
    expect(earningsPerHour([
      bk({ total_amount: 600, start_time: "09:00", end_time: "09:30" }),
      bk({ total_amount: 600, start_time: "10:00", end_time: "11:30" }),
      bk({ status: "confirmed", total_amount: 10_000 }),
    ])).toBe(600);
    expect(earningsPerHour([bk({ status: "confirmed" })])).toBeNull();
  });

  // 2026-11-30 is a Monday.
  const monday: AvailabilityRow = {
    staff_id: "s1", day_of_week: 1, day_enabled: true, is_available: true,
    slot_start_time: "08:00", slot_end_time: "12:00", specific_date: null,
  };
  const day = { start: "2026-11-30", end: "2026-11-30" };

  it("fills booked minutes against open minutes; no-shows reserve time, cancellations do not", () => {
    const bookings = [
      bk({ start_time: "08:00", end_time: "09:00" }),
      bk({ start_time: "09:00", end_time: "10:00", status: "no_show" }),
      bk({ start_time: "10:00", end_time: "11:00", status: "cancelled" }),
    ];
    expect(fillRate(bookings, [monday], day)).toBeCloseTo(0.5);
    expect(fillRate(bookings, [], day)).toBeNull();
  });

  it("gives a fill rate per bucket and null where nothing was open", () => {
    const s = fillSeries([bk({ start_time: "08:00", end_time: "10:00" })], [monday],
      { start: "2026-11-29", end: "2026-11-30" }, "day");
    expect(s).toEqual([{ key: "2026-11-29", value: null }, { key: "2026-11-30", value: 0.5 }]);
  });

  it("maps busy blocks by weekday and two-hour block", () => {
    const grid = busyGrid([bk({ start_time: "08:30", end_time: "09:30" })], [monday], day);
    const cell = grid.cells.find((c) => c.weekday === 1 && c.block === "08–10");
    expect(cell).toMatchObject({ openMinutes: 120, bookedMinutes: 60, pct: 0.5 });
    expect(grid.blocks).toEqual(["08–10", "10–12"]);
    expect(grid.weekdays).toEqual([1]);
  });

  it("totals open and booked hours per weekday", () => {
    const rows = weekdayHours([bk({ start_time: "08:00", end_time: "10:00" })], [monday], day);
    expect(rows).toEqual([{ weekday: 1, label: "Mon", openHours: 4, bookedHours: 2 }]);
  });

  it("buckets how far ahead clients book", () => {
    const at = (d: number, h: number) => new Date(2026, 10, d, h).toISOString();
    const result = leadTimeBuckets([
      bk({ booking_date: "2026-11-30", start_time: "09:00", created_at: at(30, 7) }),  // 2h
      bk({ booking_date: "2026-11-30", start_time: "09:00", created_at: at(28, 9) }),  // 2 days
      bk({ booking_date: "2026-11-30", start_time: "09:00", created_at: at(25, 9) }),  // 5 days
      bk({ booking_date: "2026-11-30", start_time: "09:00", created_at: at(20, 9) }),  // 10 days
      bk({ booking_date: "2026-11-30", start_time: "09:00", created_at: at(1, 9) }),   // 29 days
      bk({ status: "cancelled", created_at: at(30, 7) }),
    ]);
    expect(result.map((r) => r.count)).toEqual([1, 1, 1, 1, 1]);
  });
});

describe("clients", () => {
  it("splits new and returning clients per bucket by their first booking", () => {
    const all = [
      bk({ clientKey: "a", booking_date: "2026-10-05" }),
      bk({ clientKey: "a", booking_date: "2026-11-02" }),
      bk({ clientKey: "b", booking_date: "2026-11-02" }),
      bk({ clientKey: "b", booking_date: "2026-11-03" }),
      bk({ clientKey: "c", booking_date: "2026-11-03", status: "cancelled" }),
    ];
    const s = newVsReturning(all, { start: "2026-11-02", end: "2026-11-03" }, "day");
    expect(s).toEqual([
      { key: "2026-11-02", newClients: 1, returning: 1 },
      { key: "2026-11-03", newClients: 0, returning: 1 },
    ]);
  });

  it("measures rebooking within the window, leaving out clients who are not yet due", () => {
    const all = [
      bk({ clientKey: "a", booking_date: "2026-09-01" }),
      bk({ clientKey: "a", booking_date: "2026-10-01", status: "confirmed" }), // back within 42 days
      bk({ clientKey: "b", booking_date: "2026-09-10" }),
      bk({ clientKey: "b", booking_date: "2026-11-25" }),                      // too late
      bk({ clientKey: "c", booking_date: "2026-09-12" }),
      bk({ clientKey: "c", booking_date: "2026-09-20", status: "cancelled" }), // cancelled doesn't count
      bk({ clientKey: "d", booking_date: "2026-11-20" }),                      // not yet due
      bk({ clientKey: "e", booking_date: "2026-08-01" }),                      // first visit before range
      bk({ clientKey: "e", booking_date: "2026-09-05" }),
    ];
    const r = rebooking(all, { start: "2026-09-01", end: "2026-11-30" }, "2026-11-30");
    expect(r).toEqual({ eligible: 3, returned: 1, rate: 1 / 3, notYetDue: 1, windowDays: 42 });
  });

  it("returns a null rate when nobody is eligible", () => {
    expect(rebooking([], NOV, "2026-11-30").rate).toBeNull();
  });

  it("buckets the gap between completed visits", () => {
    const all = [
      bk({ clientKey: "a", booking_date: "2026-10-01" }),
      bk({ clientKey: "a", booking_date: "2026-11-05" }), // 35 days → 4–6 weeks
      bk({ clientKey: "b", booking_date: "2026-11-01" }),
      bk({ clientKey: "b", booking_date: "2026-11-08" }), // 7 days → under 2 weeks
      bk({ clientKey: "b", booking_date: "2026-11-20", status: "confirmed" }), // not completed
    ];
    const g = returnGaps(all, NOV);
    expect(g.find((r) => r.label === "Under 2 wks")?.count).toBe(1);
    expect(g.find((r) => r.label === "4–6 wks")?.count).toBe(1);
    expect(g.reduce((s, r) => s + r.count, 0)).toBe(2);
  });

  it("measures how much revenue comes from the top clients", () => {
    const r = topClientShare([
      bk({ clientKey: "a", total_amount: 600 }),
      bk({ clientKey: "b", total_amount: 300 }),
      bk({ clientKey: null, total_amount: 100 }),
    ], 1);
    expect(r).toEqual({ share: 0.6, topCount: 1, total: 1000 });
  });
});

describe("lost revenue", () => {
  it("summarises cancellations, no-shows and late cancellations", () => {
    const start = new Date(2026, 10, 30, 9, 0);
    const s = lostSummary([
      bk(),
      bk({ status: "no_show", total_amount: 400 }),
      bk({ status: "cancelled", total_amount: 300, cancelled_at: new Date(start.getTime() - 3 * 3600_000).toISOString() }),
      bk({ status: "cancelled", total_amount: 200, cancelled_at: new Date(start.getTime() - 72 * 3600_000).toISOString() }),
      bk({ status: "cancelled", total_amount: 100, cancelled_at: null }),
    ]);
    expect(s).toEqual({
      cancelled: 3, noShows: 1, cancelledValue: 600, noShowValue: 400, lostValue: 1000,
      cancellationRate: 3 / 5, noShowRate: 1 / 2, lateCancellations: 1, lateShare: 1 / 2,
    });
  });

  it("buckets cancellations and no-shows", () => {
    const s = lostSeries([bk({ booking_date: "2026-11-02", status: "cancelled" }), bk({ booking_date: "2026-11-02", status: "no_show" })],
      { start: "2026-11-02", end: "2026-11-02" }, "day");
    expect(s).toEqual([{ key: "2026-11-02", cancelled: 1, noShows: 1, value: 1000 }]);
  });
});

describe("services", () => {
  it("ranks services by bookings with revenue per hour", () => {
    const rows = servicePerformance([
      bk({ items: [
        { service_id: "s1", service_name: "Brazilian", price: 450, quantity: 1, duration_minutes: 45 },
        { service_id: "s2", service_name: "Brow", price: 100, quantity: 1, duration_minutes: 15 },
      ] }),
      bk({ items: [{ service_id: "s1", service_name: "Brazilian", price: 450, quantity: 1, duration_minutes: 45 }] }),
      bk({ status: "cancelled", items: [{ service_id: "s2", service_name: "Brow", price: 100, quantity: 1, duration_minutes: 15 }] }),
    ]);
    expect(rows).toEqual([
      { serviceId: "s1", name: "Brazilian", bookings: 2, revenue: 900, minutes: 90, perHour: 600 },
      { serviceId: "s2", name: "Brow", bookings: 1, revenue: 100, minutes: 15, perHour: 400 },
    ]);
  });

  it("measures how often a booking has more than one service", () => {
    const two = [
      { service_id: "s1", service_name: "A", price: 1, quantity: 1, duration_minutes: 10 },
      { service_id: "s2", service_name: "B", price: 1, quantity: 1, duration_minutes: 10 },
    ];
    expect(multiServiceShare([bk({ items: two }), bk(), bk({ status: "cancelled", items: two })]))
      .toEqual({ share: 0.5, multi: 1, total: 2 });
  });
});

describe("travel", () => {
  it("compares call-out fees with fuel spend", () => {
    const bookings = [
      bk({ is_call_out: true, call_out_fee: 150, call_out_distance_km: 20 }),
      bk({ is_call_out: true, call_out_fee: 50, call_out_distance_km: 5, status: "cancelled" }),
      bk({ call_out_fee: 100, call_out_distance_km: 10 }),
    ];
    const fuel = [{ amount: 120, expense_date: "2026-11-10" }, { amount: 999, expense_date: "2026-10-10" }];
    expect(travelSummary(bookings, fuel, NOV)).toEqual({ callouts: 2, fees: 250, km: 30, fuel: 120, perKm: 250 / 30 });
    expect(travelSeries(bookings, fuel, NOV, "month")).toEqual([{ key: "2026-11-01", fees: 250, fuel: 120 }]);
  });
});

describe("pctChange", () => {
  it("returns null when there is nothing to compare with", () => {
    expect(pctChange(10, 0)).toBeNull();
    expect(pctChange(15, 10)).toBe(50);
    expect(pctChange(5, 10)).toBe(-50);
  });
});
