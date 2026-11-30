/**
 * Pure analytics calculations shared by the Analytics tab and Nexty.
 *
 * Definitions match the Dashboard (see docs/ANALYTICS_TAB_BUILD_SCOPE.md §4):
 *  - "active" = not cancelled and not a no-show (booked value, client counts)
 *  - "booked time" = not cancelled (no-shows still reserved the slot)
 *  - collected money = completed/paid payments by local payment date
 */
import { format, getDay, parseISO } from "date-fns";
import { availabilityWindows, availableMinutesByDate, spanMinutes, toMinutes, type AvailabilityRow } from "./availability";
import { bucketKey, bucketKeys, bucketRange, daysBetween, inRange, shiftDays, type Bucket, type DateRange } from "./period";

export interface AnalyticsBookingItem {
  service_id: string | null;
  service_name: string | null;
  price: number | null;
  quantity: number | null;
  duration_minutes: number | null;
}

export interface AnalyticsBooking {
  id: string;
  booking_date: string;
  start_time: string | null;
  end_time: string | null;
  status: string | null;
  total_amount: number | null;
  created_at: string | null;
  cancelled_at: string | null;
  is_call_out: boolean | null;
  call_out_fee: number | null;
  call_out_distance_km: number | null;
  balance_due: number | null;
  /** full_payment_received or final_payment_paid */
  fully_paid: boolean;
  /** Resolved client identity (see buildClientIdentityKeys); null when unidentifiable. */
  clientKey: string | null;
  items: AnalyticsBookingItem[];
}

export interface AnalyticsPayment {
  amount: number | null;
  created_at: string | null;
}

export interface FuelExpense {
  amount: number | null;
  expense_date: string;
}

// ── status helpers ───────────────────────────────────────────────────────────
export const isCancelled = (b: AnalyticsBooking) => b.status === "cancelled";
export const isNoShow = (b: AnalyticsBooking) => b.status === "no_show";
export const isCompleted = (b: AnalyticsBooking) => b.status === "completed" || b.status === "complete";
export const isActive = (b: AnalyticsBooking) => !isCancelled(b) && !isNoShow(b);

const amount = (v: number | null | undefined) => Number(v ?? 0);

export function bookingsInRange(bookings: AnalyticsBooking[], range: DateRange): AnalyticsBooking[] {
  return bookings.filter((b) => inRange(b.booking_date, range));
}

/** Appointment length: start→end, falling back to the services' durations. */
export function bookingMinutes(b: AnalyticsBooking): number {
  const span = spanMinutes(b.start_time, b.end_time);
  if (span > 0) return span;
  return b.items.reduce((s, i) => s + amount(i.duration_minutes) * Math.max(1, amount(i.quantity)), 0);
}

function startDateTime(b: AnalyticsBooking): Date | null {
  if (!b.start_time) return null;
  const d = new Date(`${b.booking_date}T${b.start_time.slice(0, 5)}`);
  return Number.isNaN(d.getTime()) ? null : d;
}

const localDate = (iso: string | null) => (iso ? format(new Date(iso), "yyyy-MM-dd") : null);

export function pctChange(current: number, previous: number): number | null {
  if (!(previous > 0)) return null;
  return Math.round(((current - previous) / previous) * 100);
}

// ── money ────────────────────────────────────────────────────────────────────
export function sumCollected(payments: AnalyticsPayment[], range: DateRange): number {
  return payments.reduce((s, p) => (inRange(localDate(p.created_at), range) ? s + amount(p.amount) : s), 0);
}

export function collectedSeries(payments: AnalyticsPayment[], range: DateRange, bucket: Bucket) {
  const totals = new Map<string, number>();
  payments.forEach((p) => {
    const date = localDate(p.created_at);
    if (!date || !inRange(date, range)) return;
    const key = bucketKey(date, bucket);
    totals.set(key, (totals.get(key) ?? 0) + amount(p.amount));
  });
  return bucketKeys(range, bucket).map((key) => ({ key, value: totals.get(key) ?? 0 }));
}

export function bookedValue(bookings: AnalyticsBooking[]): number {
  return bookings.filter(isActive).reduce((s, b) => s + amount(b.total_amount), 0);
}

export function bookingSeries(bookings: AnalyticsBooking[], range: DateRange, bucket: Bucket) {
  const totals = new Map<string, { value: number; count: number }>();
  bookingsInRange(bookings, range).filter(isActive).forEach((b) => {
    const key = bucketKey(b.booking_date, bucket);
    const t = totals.get(key) ?? { value: 0, count: 0 };
    totals.set(key, { value: t.value + amount(b.total_amount), count: t.count + 1 });
  });
  return bucketKeys(range, bucket).map((key) => ({ key, ...(totals.get(key) ?? { value: 0, count: 0 }) }));
}

/** Booked value of active appointments up to today, and how much of it is still unpaid. */
export function paymentStatus(bookings: AnalyticsBooking[], today: string) {
  const due = bookings.filter((b) => isActive(b) && b.booking_date <= today);
  const booked = due.reduce((s, b) => s + amount(b.total_amount), 0);
  const owed = due
    .filter((b) => !b.fully_paid)
    .reduce((s, b) => s + Math.max(0, Math.min(amount(b.balance_due), amount(b.total_amount))), 0);
  return { booked, owed, paidShare: booked > 0 ? (booked - owed) / booked : null };
}

/** Service value vs call-out fees for active bookings. */
export function revenueSplit(bookings: AnalyticsBooking[]) {
  const active = bookings.filter(isActive);
  const callOutFees = active.reduce((s, b) => s + amount(b.call_out_fee), 0);
  const total = active.reduce((s, b) => s + amount(b.total_amount), 0);
  return { services: Math.max(0, total - callOutFees), callOutFees, total };
}

export function completedCount(bookings: AnalyticsBooking[]): number {
  return bookings.filter(isCompleted).length;
}

// ── time ─────────────────────────────────────────────────────────────────────
/** Booked value of completed appointments per hour of appointment time. */
export function earningsPerHour(bookings: AnalyticsBooking[]): number | null {
  const done = bookings.filter(isCompleted);
  const minutes = done.reduce((s, b) => s + bookingMinutes(b), 0);
  if (minutes <= 0) return null;
  return (done.reduce((s, b) => s + amount(b.total_amount), 0) / minutes) * 60;
}

function bookedMinutesIn(bookings: AnalyticsBooking[], range: DateRange): number {
  return bookingsInRange(bookings, range)
    .filter((b) => !isCancelled(b))
    .reduce((s, b) => s + bookingMinutes(b), 0);
}

function openMinutesIn(rows: AvailabilityRow[], range: DateRange): number {
  let total = 0;
  availableMinutesByDate(rows, range).forEach((m) => { total += m; });
  return total;
}

/** Booked minutes ÷ open minutes. Null when nothing was open. */
export function fillRate(bookings: AnalyticsBooking[], rows: AvailabilityRow[], range: DateRange): number | null {
  const open = openMinutesIn(rows, range);
  if (open <= 0) return null;
  return bookedMinutesIn(bookings, range) / open;
}

export function fillSeries(bookings: AnalyticsBooking[], rows: AvailabilityRow[], range: DateRange, bucket: Bucket) {
  return bucketKeys(range, bucket).map((key) => {
    const sub = bucketRange(key, bucket, range);
    return { key, value: fillRate(bookings, rows, sub) };
  });
}

export const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** Monday first. */
export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const BLOCKS = Array.from({ length: 12 }, (_, i) => i * 120);
const blockLabel = (startMin: number) =>
  `${String(startMin / 60).padStart(2, "0")}–${String(startMin / 60 + 2).padStart(2, "0")}`;

function overlap(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
  return Math.max(0, Math.min(aEnd, bEnd) - Math.max(aStart, bStart));
}

export interface BusyCell {
  weekday: number;
  block: string;
  openMinutes: number;
  bookedMinutes: number;
  pct: number | null;
}

/** How full each weekday × two-hour block was across the range. */
export function busyGrid(bookings: AnalyticsBooking[], rows: AvailabilityRow[], range: DateRange) {
  const cells = new Map<string, BusyCell>();
  const cellFor = (weekday: number, blockStart: number) => {
    const key = `${weekday}|${blockStart}`;
    if (!cells.has(key)) {
      cells.set(key, { weekday, block: blockLabel(blockStart), openMinutes: 0, bookedMinutes: 0, pct: null });
    }
    return cells.get(key)!;
  };

  availabilityWindows(rows, range).forEach((w) => {
    const weekday = getDay(parseISO(w.date));
    BLOCKS.forEach((b) => {
      const m = overlap(w.startMin, Math.min(w.endMin, 1440), b, b + 120);
      if (m > 0) cellFor(weekday, b).openMinutes += m;
    });
  });

  bookingsInRange(bookings, range).filter((b) => !isCancelled(b)).forEach((bk) => {
    const start = toMinutes(bk.start_time);
    if (start === null) return;
    const end = Math.min(start + bookingMinutes(bk), 1440);
    const weekday = getDay(parseISO(bk.booking_date));
    BLOCKS.forEach((b) => {
      const m = overlap(start, end, b, b + 120);
      if (m > 0) cellFor(weekday, b).bookedMinutes += m;
    });
  });

  const list = [...cells.values()].map((c) => ({
    ...c,
    pct: c.openMinutes > 0 ? c.bookedMinutes / c.openMinutes : null,
  }));
  const openBlocks = new Set(list.filter((c) => c.openMinutes > 0).map((c) => c.block));
  const openDays = new Set(list.filter((c) => c.openMinutes > 0).map((c) => c.weekday));
  return {
    weekdays: WEEKDAY_ORDER.filter((d) => openDays.has(d)),
    blocks: BLOCKS.map(blockLabel).filter((b) => openBlocks.has(b)),
    cells: list.filter((c) => openBlocks.has(c.block) && openDays.has(c.weekday)),
  };
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Open vs booked hours per weekday (only days that were open). */
export function weekdayHours(bookings: AnalyticsBooking[], rows: AvailabilityRow[], range: DateRange) {
  const open = new Map<number, number>();
  availableMinutesByDate(rows, range).forEach((m, date) => {
    const d = getDay(parseISO(date));
    open.set(d, (open.get(d) ?? 0) + m);
  });
  const booked = new Map<number, number>();
  bookingsInRange(bookings, range).filter((b) => !isCancelled(b)).forEach((b) => {
    const d = getDay(parseISO(b.booking_date));
    booked.set(d, (booked.get(d) ?? 0) + bookingMinutes(b));
  });
  return WEEKDAY_ORDER.filter((d) => (open.get(d) ?? 0) > 0).map((d) => ({
    weekday: d,
    label: WEEKDAY_LABELS[d],
    openHours: round1((open.get(d) ?? 0) / 60),
    bookedHours: round1((booked.get(d) ?? 0) / 60),
  }));
}

export const LEAD_TIME_LABELS = ["Within a day", "1–3 days", "3–7 days", "1–2 weeks", "2+ weeks"];

/** How far ahead active bookings were made. */
export function leadTimeBuckets(bookings: AnalyticsBooking[]) {
  const counts = [0, 0, 0, 0, 0];
  bookings.filter(isActive).forEach((b) => {
    const start = startDateTime(b);
    if (!start || !b.created_at) return;
    const hours = (start.getTime() - new Date(b.created_at).getTime()) / 3_600_000;
    if (hours < 0) return; // entered after the fact
    const idx = hours < 24 ? 0 : hours < 72 ? 1 : hours < 168 ? 2 : hours < 336 ? 3 : 4;
    counts[idx] += 1;
  });
  return LEAD_TIME_LABELS.map((label, i) => ({ label, count: counts[i] }));
}

// ── clients ──────────────────────────────────────────────────────────────────
function firstDates(bookings: AnalyticsBooking[], include: (b: AnalyticsBooking) => boolean) {
  const first = new Map<string, string>();
  bookings.forEach((b) => {
    if (!b.clientKey || !include(b)) return;
    const prev = first.get(b.clientKey);
    if (!prev || b.booking_date < prev) first.set(b.clientKey, b.booking_date);
  });
  return first;
}

/** Distinct clients per bucket: new if their first active booking falls in that bucket. */
export function newVsReturning(all: AnalyticsBooking[], range: DateRange, bucket: Bucket) {
  const first = firstDates(all, isActive);
  const seen = new Map<string, Set<string>>();
  bookingsInRange(all, range).filter(isActive).forEach((b) => {
    if (!b.clientKey) return;
    const key = bucketKey(b.booking_date, bucket);
    if (!seen.has(key)) seen.set(key, new Set());
    seen.get(key)!.add(b.clientKey);
  });
  return bucketKeys(range, bucket).map((key) => {
    let newClients = 0;
    let returning = 0;
    (seen.get(key) ?? new Set()).forEach((client) => {
      const f = first.get(client);
      if (f && bucketKey(f, bucket) === key) newClients += 1;
      else returning += 1;
    });
    return { key, newClients, returning };
  });
}

export const REBOOK_WINDOW_DAYS = 42;

/**
 * Of clients whose first completed visit is in the range and at least
 * `windowDays` ago, the share with another active booking within the window.
 */
export function rebooking(all: AnalyticsBooking[], range: DateRange, today: string, windowDays = REBOOK_WINDOW_DAYS) {
  const first = firstDates(all, isCompleted);
  const dueBy = shiftDays(today, -windowDays);
  const byClient = new Map<string, string[]>();
  all.filter(isActive).forEach((b) => {
    if (!b.clientKey) return;
    const list = byClient.get(b.clientKey) ?? [];
    list.push(b.booking_date);
    byClient.set(b.clientKey, list);
  });

  let eligible = 0;
  let returned = 0;
  let notYetDue = 0;
  first.forEach((date, client) => {
    if (!inRange(date, range)) return;
    if (date > dueBy) { notYetDue += 1; return; }
    eligible += 1;
    const limit = shiftDays(date, windowDays);
    if ((byClient.get(client) ?? []).some((d) => d > date && d <= limit)) returned += 1;
  });
  return { eligible, returned, rate: eligible > 0 ? returned / eligible : null, notYetDue, windowDays };
}

export const RETURN_GAP_LABELS = ["Under 2 wks", "2–4 wks", "4–6 wks", "6–8 wks", "8–12 wks", "12+ wks"];

/** Days between consecutive completed visits, for return visits in the range. */
export function returnGaps(all: AnalyticsBooking[], range: DateRange) {
  const counts = RETURN_GAP_LABELS.map(() => 0);
  const visits = new Map<string, string[]>();
  all.filter(isCompleted).forEach((b) => {
    if (!b.clientKey) return;
    const list = visits.get(b.clientKey) ?? [];
    list.push(b.booking_date);
    visits.set(b.clientKey, list);
  });
  visits.forEach((dates) => {
    const sorted = [...new Set(dates)].sort();
    for (let i = 1; i < sorted.length; i++) {
      if (!inRange(sorted[i], range)) continue;
      const gap = daysBetween(sorted[i - 1], sorted[i]);
      const idx = gap < 14 ? 0 : gap < 28 ? 1 : gap < 42 ? 2 : gap < 56 ? 3 : gap < 84 ? 4 : 5;
      counts[idx] += 1;
    }
  });
  return RETURN_GAP_LABELS.map((label, i) => ({ label, count: counts[i] }));
}

/** Share of booked value that comes from the top `n` clients. */
export function topClientShare(bookings: AnalyticsBooking[], n = 5) {
  const active = bookings.filter(isActive);
  const total = active.reduce((s, b) => s + amount(b.total_amount), 0);
  const perClient = new Map<string, number>();
  active.forEach((b) => {
    if (!b.clientKey) return;
    perClient.set(b.clientKey, (perClient.get(b.clientKey) ?? 0) + amount(b.total_amount));
  });
  const top = [...perClient.values()].sort((a, b) => b - a).slice(0, n);
  return {
    share: total > 0 ? top.reduce((s, v) => s + v, 0) / total : null,
    topCount: top.length,
    total,
  };
}

// ── lost revenue ─────────────────────────────────────────────────────────────
export function lostSummary(bookings: AnalyticsBooking[]) {
  const cancelled = bookings.filter(isCancelled);
  const noShows = bookings.filter(isNoShow);
  const completed = bookings.filter(isCompleted).length;
  const withTime = cancelled.filter((b) => b.cancelled_at && startDateTime(b));
  const late = withTime.filter((b) => {
    const hoursBefore = (startDateTime(b)!.getTime() - new Date(b.cancelled_at!).getTime()) / 3_600_000;
    return hoursBefore < 24;
  }).length;
  const cancelledValue = cancelled.reduce((s, b) => s + amount(b.total_amount), 0);
  const noShowValue = noShows.reduce((s, b) => s + amount(b.total_amount), 0);
  return {
    cancelled: cancelled.length,
    noShows: noShows.length,
    cancelledValue,
    noShowValue,
    lostValue: cancelledValue + noShowValue,
    cancellationRate: bookings.length > 0 ? cancelled.length / bookings.length : null,
    noShowRate: completed + noShows.length > 0 ? noShows.length / (completed + noShows.length) : null,
    lateCancellations: late,
    lateShare: withTime.length > 0 ? late / withTime.length : null,
  };
}

export function lostSeries(bookings: AnalyticsBooking[], range: DateRange, bucket: Bucket) {
  const totals = new Map<string, { cancelled: number; noShows: number; value: number }>();
  bookingsInRange(bookings, range).forEach((b) => {
    if (!isCancelled(b) && !isNoShow(b)) return;
    const key = bucketKey(b.booking_date, bucket);
    const t = totals.get(key) ?? { cancelled: 0, noShows: 0, value: 0 };
    totals.set(key, {
      cancelled: t.cancelled + (isCancelled(b) ? 1 : 0),
      noShows: t.noShows + (isNoShow(b) ? 1 : 0),
      value: t.value + amount(b.total_amount),
    });
  });
  return bucketKeys(range, bucket).map((key) => ({ key, ...(totals.get(key) ?? { cancelled: 0, noShows: 0, value: 0 }) }));
}

// ── services ─────────────────────────────────────────────────────────────────
export function servicePerformance(bookings: AnalyticsBooking[]) {
  const rows = new Map<string, { serviceId: string | null; name: string; bookings: number; revenue: number; minutes: number }>();
  bookings.filter(isActive).forEach((b) => {
    const seen = new Set<string>();
    b.items.forEach((i) => {
      const name = String(i.service_name ?? "").trim();
      const key = i.service_id ?? name;
      if (!key) return;
      const qty = Math.max(1, amount(i.quantity));
      const row = rows.get(key) ?? { serviceId: i.service_id, name: name || "Service", bookings: 0, revenue: 0, minutes: 0 };
      if (!seen.has(key)) { row.bookings += 1; seen.add(key); }
      row.revenue += amount(i.price) * qty;
      row.minutes += amount(i.duration_minutes) * qty;
      rows.set(key, row);
    });
  });
  return [...rows.values()]
    .map((r) => ({ ...r, perHour: r.minutes > 0 ? (r.revenue / r.minutes) * 60 : null }))
    .sort((a, b) => b.bookings - a.bookings || b.revenue - a.revenue);
}

/** Share of active bookings with two or more different services. */
export function multiServiceShare(bookings: AnalyticsBooking[]) {
  const active = bookings.filter(isActive);
  const multi = active.filter((b) => new Set(b.items.map((i) => i.service_id ?? i.service_name)).size >= 2).length;
  return { share: active.length > 0 ? multi / active.length : null, multi, total: active.length };
}

// ── travel ───────────────────────────────────────────────────────────────────
const isCallOut = (b: AnalyticsBooking) => isActive(b) && (b.is_call_out === true || amount(b.call_out_fee) > 0);

export function travelSummary(bookings: AnalyticsBooking[], fuel: FuelExpense[], range: DateRange) {
  const callouts = bookingsInRange(bookings, range).filter(isCallOut);
  const fees = callouts.reduce((s, b) => s + amount(b.call_out_fee), 0);
  const km = callouts.reduce((s, b) => s + amount(b.call_out_distance_km), 0);
  return {
    callouts: callouts.length,
    fees,
    km,
    fuel: fuel.filter((f) => inRange(f.expense_date, range)).reduce((s, f) => s + amount(f.amount), 0),
    perKm: km > 0 ? fees / km : null,
  };
}

export function travelSeries(bookings: AnalyticsBooking[], fuel: FuelExpense[], range: DateRange, bucket: Bucket) {
  const fees = new Map<string, number>();
  const spend = new Map<string, number>();
  bookingsInRange(bookings, range).filter(isCallOut).forEach((b) => {
    const key = bucketKey(b.booking_date, bucket);
    fees.set(key, (fees.get(key) ?? 0) + amount(b.call_out_fee));
  });
  fuel.filter((f) => inRange(f.expense_date, range)).forEach((f) => {
    const key = bucketKey(f.expense_date, bucket);
    spend.set(key, (spend.get(key) ?? 0) + amount(f.amount));
  });
  return bucketKeys(range, bucket).map((key) => ({ key, fees: fees.get(key) ?? 0, fuel: spend.get(key) ?? 0 }));
}
