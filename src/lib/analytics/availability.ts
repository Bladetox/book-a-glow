import { eachDayOfInterval, format, getDay, parseISO } from "date-fns";
import type { DateRange } from "./period";

/**
 * Staff availability as stored in `staff_availability`. Recurring rows have
 * `specific_date = null`; a row with `specific_date` is an override for that
 * staff member and date, and replaces their recurring rows for that day
 * (a disabled override means the day is off).
 */
export interface AvailabilityRow {
  staff_id: string;
  day_of_week: number;
  day_enabled: boolean | null;
  is_available: boolean | null;
  slot_start_time: string | null;
  slot_end_time: string | null;
  specific_date: string | null;
}

/** An open window on one date, in minutes from that date's midnight (may run past 1440). */
export interface OpenWindow {
  date: string;
  startMin: number;
  endMin: number;
}

export function toMinutes(value: string | null | undefined): number | null {
  if (!value) return null;
  const [hours, mins] = value.split(":").map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(mins)) return null;
  return hours * 60 + mins;
}

/** Length of a start→end span in minutes; an end before the start crosses midnight. */
export function spanMinutes(start: string | null | undefined, end: string | null | undefined): number {
  const s = toMinutes(start);
  const e = toMinutes(end);
  if (s === null || e === null) return 0;
  return Math.max(0, e >= s ? e - s : 1440 - s + e);
}

const isOpen = (row: AvailabilityRow) => row.day_enabled === true && row.is_available === true;

/** Resolve recurring rows and date overrides into concrete open windows for every date in the range. */
export function availabilityWindows(rows: AvailabilityRow[], range: DateRange): OpenWindow[] {
  const byStaff = new Map<string, { recurring: AvailabilityRow[]; overrides: Map<string, AvailabilityRow[]> }>();
  rows.forEach((row) => {
    if (!byStaff.has(row.staff_id)) byStaff.set(row.staff_id, { recurring: [], overrides: new Map() });
    const staff = byStaff.get(row.staff_id)!;
    if (row.specific_date) {
      const list = staff.overrides.get(row.specific_date) ?? [];
      list.push(row);
      staff.overrides.set(row.specific_date, list);
    } else {
      staff.recurring.push(row);
    }
  });

  const windows: OpenWindow[] = [];
  const days = eachDayOfInterval({ start: parseISO(range.start), end: parseISO(range.end) });
  days.forEach((day) => {
    const date = format(day, "yyyy-MM-dd");
    const dow = getDay(day);
    byStaff.forEach((staff) => {
      const dayRows = staff.overrides.get(date) ?? staff.recurring.filter((r) => r.day_of_week === dow);
      dayRows.filter(isOpen).forEach((r) => {
        const startMin = toMinutes(r.slot_start_time);
        const length = spanMinutes(r.slot_start_time, r.slot_end_time);
        if (startMin === null || length <= 0) return;
        windows.push({ date, startMin, endMin: startMin + length });
      });
    });
  });
  return windows;
}

/** Total open minutes per date (all staff). Dates with nothing open are absent. */
export function availableMinutesByDate(rows: AvailabilityRow[], range: DateRange): Map<string, number> {
  const totals = new Map<string, number>();
  availabilityWindows(rows, range).forEach((w) => {
    totals.set(w.date, (totals.get(w.date) ?? 0) + (w.endMin - w.startMin));
  });
  return totals;
}
