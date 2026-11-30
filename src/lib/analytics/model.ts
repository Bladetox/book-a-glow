/**
 * Turns raw tenant data into everything the Analytics tab and Nexty show for
 * one period and the period before it. Pure: no fetching, no React.
 */
import type { AvailabilityRow } from "./availability";
import {
  bookedValue, bookingSeries, bookingsInRange, busyGrid, collectedSeries, completedCount,
  earningsPerHour, fillRate, fillSeries, leadTimeBuckets, lostSeries, lostSummary,
  multiServiceShare, newVsReturning, paymentStatus, pctChange, rebooking, returnGaps,
  revenueSplit, servicePerformance, sumCollected, topClientShare, travelSeries, travelSummary,
  weekdayHours, type AnalyticsBooking, type AnalyticsPayment, type FuelExpense,
} from "./metrics";
import { bucketLabel, type PeriodWindow } from "./period";

export interface BookingPageStats {
  daily: { day: string; visits: number }[];
  funnel: {
    visit: number;
    service_selected: number;
    time_selected: number;
    details_completed: number;
    booking_submitted: number;
  };
  sources: { source: string; visits: number; bookings: number }[];
  services: { service_id: string; picked: number; booked: number }[];
}

export interface AnalyticsInputs {
  bookings: AnalyticsBooking[];
  payments: AnalyticsPayment[];
  availability: AvailabilityRow[];
  fuel: FuelExpense[];
  serviceNames: Map<string, string>;
  visits: { current: BookingPageStats; previous: BookingPageStats } | null;
}

export interface Kpi {
  value: number | null;
  previous: number | null;
  /** Percentage change for amounts, percentage-point change for rates. */
  change: number | null;
  changeUnit: "pct" | "pts";
  spark: number[];
}

const kpi = (value: number | null, previous: number | null, spark: number[], unit: "pct" | "pts" = "pct"): Kpi => ({
  value,
  previous,
  change:
    value === null || previous === null ? null
      : unit === "pts" ? Math.round((value - previous) * 100)
        : pctChange(value, previous),
  changeUnit: unit,
  spark,
});

/** Fewest eligible first-time clients before a rebooking rate is shown. */
export const MIN_REBOOK_SAMPLE = 3;

export const FUNNEL_STEPS = [
  { key: "visit", label: "Opened link" },
  { key: "service_selected", label: "Chose service" },
  { key: "time_selected", label: "Chose time" },
  { key: "details_completed", label: "Entered details" },
  { key: "booking_submitted", label: "Booked" },
] as const;

export const SOURCE_LABELS: Record<string, string> = {
  instagram: "Instagram", whatsapp: "WhatsApp", facebook: "Facebook", google: "Google",
  tiktok: "TikTok", x: "X", email: "Email", website: "Other website", qr: "QR / flyer",
  other: "Other link", direct: "Direct / unknown",
};

const conversion = (s: BookingPageStats | undefined) =>
  s && s.funnel.visit > 0 ? s.funnel.booking_submitted / s.funnel.visit : null;

export function buildAnalyticsModel(inputs: AnalyticsInputs, window: PeriodWindow, today: string) {
  const { current, previous, bucket } = window;
  const all = inputs.bookings;
  const cur = bookingsInRange(all, current);
  const prev = bookingsInRange(all, previous);

  // ── series ────────────────────────────────────────────────────────────────
  const collectedCur = collectedSeries(inputs.payments, current, bucket);
  const collectedPrev = collectedSeries(inputs.payments, previous, bucket);
  const bookedCur = bookingSeries(all, current, bucket);
  const fillCur = fillSeries(all, inputs.availability, current, bucket);
  const label = (key: string) => bucketLabel(key, bucket);

  const revenueTrend = collectedCur.map((row, i) => ({
    key: row.key,
    label: label(row.key),
    current: row.value,
    previous: collectedPrev[i]?.value ?? null,
  }));

  const avgValueSeries = bookedCur.map((r) => (r.count > 0 ? r.value / r.count : 0));
  const avgValue = (list: AnalyticsBooking[]) => {
    const active = list.filter((b) => b.status !== "cancelled" && b.status !== "no_show");
    return active.length > 0 ? bookedValue(list) / active.length : null;
  };

  // ── KPIs ──────────────────────────────────────────────────────────────────
  const rebookCur = rebooking(all, current, today);
  const rebookPrev = rebooking(all, previous, today);
  const visitsCur = inputs.visits?.current;
  const visitsPrev = inputs.visits?.previous;

  const kpis = {
    collected: kpi(sumCollected(inputs.payments, current), sumCollected(inputs.payments, previous), collectedCur.map((r) => r.value)),
    completed: kpi(completedCount(cur), completedCount(prev), bookedCur.map((r) => r.count)),
    perHour: kpi(earningsPerHour(cur), earningsPerHour(prev), []),
    fill: kpi(fillRate(all, inputs.availability, current), fillRate(all, inputs.availability, previous),
      fillCur.map((r) => r.value ?? 0), "pts"),
    // Too few first-timers make the rate meaningless; the chart shows the same threshold.
    rebook: kpi(rebookCur.eligible >= MIN_REBOOK_SAMPLE ? rebookCur.rate : null,
      rebookPrev.eligible >= MIN_REBOOK_SAMPLE ? rebookPrev.rate : null, [], "pts"),
    conversion: kpi(conversion(visitsCur), conversion(visitsPrev),
      visitsCur ? visitsCur.daily.map((d) => d.visits) : [], "pts"),
  };

  // ── sections ──────────────────────────────────────────────────────────────
  const services = servicePerformance(cur);
  const travel = travelSummary(all, inputs.fuel, current);

  const pickedVsBooked = (visitsCur?.services ?? [])
    .map((s) => ({
      serviceId: s.service_id,
      name: inputs.serviceNames.get(s.service_id) ?? "Removed service",
      picked: s.picked,
      booked: s.booked,
    }))
    .filter((s) => s.picked > 0)
    .slice(0, 8);

  return {
    window,
    today,
    kpis,
    money: {
      revenueTrend,
      payment: paymentStatus(cur, today),
      split: revenueSplit(cur),
      avgValue: kpi(avgValue(cur), avgValue(prev), avgValueSeries),
    },
    time: {
      fill: fillCur.map((r) => ({ key: r.key, label: label(r.key), value: r.value })),
      busy: busyGrid(all, inputs.availability, current),
      weekdays: weekdayHours(all, inputs.availability, current),
      leadTime: leadTimeBuckets(cur),
      services: services.filter((s) => s.perHour !== null).sort((a, b) => (b.perHour ?? 0) - (a.perHour ?? 0)),
      hasAvailability: inputs.availability.length > 0,
    },
    clients: {
      newVsReturning: newVsReturning(all, current, bucket).map((r) => ({ ...r, label: label(r.key) })),
      rebooking: rebookCur,
      gaps: returnGaps(all, current),
      top: topClientShare(cur, 5),
    },
    lost: {
      summary: lostSummary(cur),
      previous: lostSummary(prev),
      series: lostSeries(all, current, bucket).map((r) => ({ ...r, label: label(r.key) })),
    },
    services: {
      performance: services,
      multi: multiServiceShare(cur),
      pickedVsBooked,
    },
    visits: visitsCur
      ? {
        daily: visitsCur.daily,
        funnel: FUNNEL_STEPS.map((s) => ({ ...s, count: visitsCur.funnel[s.key] })),
        sources: visitsCur.sources.map((s) => ({ ...s, label: SOURCE_LABELS[s.source] ?? s.source })),
        totalVisits: visitsCur.funnel.visit,
        previousVisits: visitsPrev?.funnel.visit ?? null,
      }
      : null,
    travel: travel.callouts > 0
      ? { summary: travel, series: travelSeries(all, inputs.fuel, current, bucket).map((r) => ({ ...r, label: label(r.key) })) }
      : null,
    bookingCount: cur.length,
  };
}

export type AnalyticsModel = ReturnType<typeof buildAnalyticsModel>;
