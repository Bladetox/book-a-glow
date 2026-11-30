import { describe, expect, it } from "vitest";
import { buildAnalyticsModel, type BookingPageStats } from "./model";
import type { AnalyticsBooking } from "./metrics";
import { periodWindow } from "./period";

const bk = (over: Partial<AnalyticsBooking>): AnalyticsBooking => ({
  id: Math.random().toString(36).slice(2),
  booking_date: "2026-11-30",
  start_time: "09:00",
  end_time: "10:00",
  status: "completed",
  total_amount: 500,
  created_at: null,
  cancelled_at: null,
  is_call_out: false,
  call_out_fee: null,
  call_out_distance_km: null,
  balance_due: 0,
  fully_paid: true,
  clientKey: "a",
  items: [],
  ...over,
});

const stats = (visit: number, booked: number): BookingPageStats => ({
  daily: [{ day: "2026-11-30", visits: visit }],
  funnel: { visit, service_selected: visit, time_selected: booked, details_completed: booked, booking_submitted: booked },
  sources: [{ source: "instagram", visits: visit, bookings: booked }],
  services: [{ service_id: "s1", picked: 3, booked: 1 }],
});

describe("buildAnalyticsModel", () => {
  const window = periodWindow("7d", "2026-11-30");

  it("compares the period with the one before", () => {
    const model = buildAnalyticsModel({
      bookings: [bk({}), bk({ booking_date: "2026-11-20" }), bk({ booking_date: "2026-11-21" })],
      payments: [
        { amount: 300, created_at: new Date(2026, 10, 29, 10).toISOString() },
        { amount: 200, created_at: new Date(2026, 10, 20, 10).toISOString() },
      ],
      availability: [],
      fuel: [],
      serviceNames: new Map([["s1", "Brazilian"]]),
      visits: { current: stats(20, 5), previous: stats(10, 1) },
    }, window, "2026-11-30");

    expect(model.kpis.collected).toMatchObject({ value: 300, previous: 200, change: 50 });
    expect(model.kpis.completed).toMatchObject({ value: 1, previous: 2, change: -50 });
    expect(model.kpis.conversion).toMatchObject({ value: 0.25, previous: 0.1, change: 15, changeUnit: "pts" });
    expect(model.kpis.fill.value).toBeNull();
    expect(model.money.revenueTrend).toHaveLength(7);
    expect(model.visits?.funnel.map((s) => s.count)).toEqual([20, 20, 5, 5, 5]);
    expect(model.services.pickedVsBooked).toEqual([{ serviceId: "s1", name: "Brazilian", picked: 3, booked: 1 }]);
    expect(model.travel).toBeNull();
  });

  it("has no visit section when visit stats are not available", () => {
    const model = buildAnalyticsModel({
      bookings: [], payments: [], availability: [], fuel: [], serviceNames: new Map(), visits: null,
    }, window, "2026-11-30");
    expect(model.visits).toBeNull();
    expect(model.kpis.conversion.value).toBeNull();
    expect(model.bookingCount).toBe(0);
  });

  it("shows travel only when the period has call-outs", () => {
    const model = buildAnalyticsModel({
      bookings: [bk({ is_call_out: true, call_out_fee: 150, call_out_distance_km: 12 })],
      payments: [], availability: [], fuel: [], serviceNames: new Map(), visits: null,
    }, window, "2026-11-30");
    expect(model.travel?.summary).toMatchObject({ callouts: 1, fees: 150, km: 12 });
  });
});
