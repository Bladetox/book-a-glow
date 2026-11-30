import { describe, expect, it } from "vitest";
import { buildAnalyticsInsights, type InsightContext } from "./insights";
import type { AnalyticsModel } from "./model";

const ctx: InsightContext = { periodLabel: "the last 90 days", isMobile: false };

/** A quiet model where no tip should fire; tests override the parts they need. */
function baseModel(): AnalyticsModel {
  const kpi = (value: number | null, previous: number | null = null) => ({ value, previous, change: null, changeUnit: "pts" as const, spark: [] });
  return {
    window: { current: { start: "2026-09-02", end: "2026-11-30" }, previous: { start: "2026-06-04", end: "2026-09-01" }, bucket: "week" },
    today: "2026-11-30",
    kpis: {
      collected: kpi(1000, 900), completed: kpi(10, 10), perHour: kpi(400, 400),
      fill: kpi(0.5, 0.52), rebook: kpi(0.7, 0.7), conversion: kpi(0.2, 0.2),
    },
    money: {
      revenueTrend: [], payment: { booked: 1000, owed: 0, paidShare: 1 },
      split: { services: 1000, callOutFees: 0, total: 1000 }, avgValue: kpi(400, 400),
    },
    time: {
      fill: [], busy: { weekdays: [], blocks: [], cells: [] }, weekdays: [],
      leadTime: [
        { label: "Within a day", count: 1 }, { label: "1–3 days", count: 5 }, { label: "3–7 days", count: 5 },
        { label: "1–2 weeks", count: 5 }, { label: "2+ weeks", count: 4 },
      ],
      services: [], hasAvailability: true,
    },
    clients: {
      newVsReturning: [], rebooking: { eligible: 10, returned: 7, rate: 0.7, notYetDue: 0, windowDays: 42 },
      gaps: [], top: { share: 0.2, topCount: 5, total: 1000 },
    },
    lost: {
      summary: { cancelled: 2, noShows: 0, cancelledValue: 0, noShowValue: 0, lostValue: 0, cancellationRate: 0.05, noShowRate: 0, lateCancellations: 0, lateShare: 0 },
      previous: { cancelled: 0, noShows: 0, cancelledValue: 0, noShowValue: 0, lostValue: 0, cancellationRate: null, noShowRate: null, lateCancellations: 0, lateShare: null },
      series: [],
    },
    services: { performance: [], multi: { share: 0.3, multi: 3, total: 10 }, pickedVsBooked: [] },
    visits: null,
    travel: null,
    bookingCount: 20,
  } as AnalyticsModel;
}

const ids = (m: AnalyticsModel) => buildAnalyticsInsights(m, ctx).map((i) => i.id);

describe("buildAnalyticsInsights", () => {
  it("stays quiet when nothing stands out", () => {
    expect(buildAnalyticsInsights(baseModel(), ctx)).toEqual([]);
  });

  it("points at the booking step where most people leave", () => {
    const m = baseModel();
    m.visits = {
      daily: [], totalVisits: 100, previousVisits: 80,
      funnel: [
        { key: "visit", label: "Opened link", count: 100 },
        { key: "service_selected", label: "Chose service", count: 80 },
        { key: "time_selected", label: "Chose time", count: 30 },
        { key: "details_completed", label: "Entered details", count: 27 },
        { key: "booking_submitted", label: "Booked", count: 25 },
      ],
      sources: [],
    };
    const tip = buildAnalyticsInsights(m, ctx).find((i) => i.id === "analytics_dropoff_time_selected");
    expect(tip).toMatchObject({ section: "visits", actionView: "Availability", priority: "important" });
    expect(tip?.message).toContain("80");
    expect(tip?.message).toContain("30");
  });

  it("needs at least 20 visits before judging drop-off", () => {
    const m = baseModel();
    m.visits = {
      daily: [], totalVisits: 10, previousVisits: null,
      funnel: [
        { key: "visit", label: "Opened link", count: 10 },
        { key: "service_selected", label: "Chose service", count: 2 },
        { key: "time_selected", label: "Chose time", count: 1 },
        { key: "details_completed", label: "Entered details", count: 1 },
        { key: "booking_submitted", label: "Booked", count: 1 },
      ],
      sources: [],
    };
    expect(ids(m)).not.toContain("analytics_dropoff_service_selected");
  });

  it("suggests tracked links when most visits have no known source", () => {
    const m = baseModel();
    m.visits = {
      daily: [], totalVisits: 40, previousVisits: null, funnel: [],
      sources: [
        { source: "direct", label: "Direct / unknown", visits: 30, bookings: 5 },
        { source: "instagram", label: "Instagram", visits: 10, bookings: 4 },
      ],
    };
    expect(ids(m)).toContain("analytics_untracked_sources");
  });

  it("names the source that converts best when it clearly beats the rest", () => {
    const m = baseModel();
    m.visits = {
      daily: [], totalVisits: 60, previousVisits: null, funnel: [],
      sources: [
        { source: "instagram", label: "Instagram", visits: 40, bookings: 4 },
        { source: "whatsapp", label: "WhatsApp", visits: 20, bookings: 8 },
      ],
    };
    const tip = buildAnalyticsInsights(m, ctx).find((i) => i.id === "analytics_best_source");
    expect(tip?.message).toContain("WhatsApp");
    expect(tip?.message).toContain("40%");
  });

  it("flags first-timers who don't come back", () => {
    const m = baseModel();
    m.clients.rebooking = { eligible: 12, returned: 4, rate: 4 / 12, notYetDue: 3, windowDays: 42 };
    const tip = buildAnalyticsInsights(m, ctx).find((i) => i.id === "analytics_low_rebooking");
    expect(tip).toMatchObject({ section: "clients", actionView: "Client Management" });
    expect(tip?.message).toContain("8 of 12");
  });

  it("flags a falling fill rate", () => {
    const m = baseModel();
    m.kpis.fill = { value: 0.4, previous: 0.55, change: -15, changeUnit: "pts", spark: [] };
    expect(ids(m)).toContain("analytics_fill_drop");
  });

  it("flags many last-minute cancellations", () => {
    const m = baseModel();
    m.lost.summary = { ...m.lost.summary, cancelled: 8, lateCancellations: 4, lateShare: 0.5 };
    const tip = buildAnalyticsInsights(m, ctx).find((i) => i.id === "analytics_late_cancellations");
    expect(tip).toMatchObject({ section: "lost", actionView: "Terms & Conditions" });
  });

  it("notices short-notice booking habits", () => {
    const m = baseModel();
    m.time.leadTime = [
      { label: "Within a day", count: 9 }, { label: "1–3 days", count: 4 }, { label: "3–7 days", count: 3 },
      { label: "1–2 weeks", count: 2 }, { label: "2+ weeks", count: 2 },
    ];
    expect(ids(m)).toContain("analytics_short_notice");
  });

  it("flags a service people pick but rarely book", () => {
    const m = baseModel();
    m.services.pickedVsBooked = [
      { serviceId: "a", name: "Brazilian", picked: 30, booked: 15 },
      { serviceId: "b", name: "Hollywood", picked: 12, booked: 1 },
    ];
    const tip = buildAnalyticsInsights(m, ctx).find((i) => i.id === "analytics_picked_not_booked");
    expect(tip?.message).toContain("Hollywood");
    expect(tip?.actionView).toBe("Services");
  });

  it("flags open hours that almost never get booked", () => {
    const m = baseModel();
    m.kpis.fill = { value: 0.5, previous: 0.5, change: 0, changeUnit: "pts", spark: [] };
    m.time.busy = {
      weekdays: [1, 2], blocks: ["16–18"],
      cells: [
        { weekday: 2, block: "16–18", openMinutes: 1440, bookedMinutes: 60, pct: 60 / 1440 },
        { weekday: 1, block: "16–18", openMinutes: 1440, bookedMinutes: 900, pct: 900 / 1440 },
      ],
    };
    const tip = buildAnalyticsInsights(m, ctx).find((i) => i.id === "analytics_dead_hours");
    expect(tip?.message).toContain("Tue 16–18");
  });
});
