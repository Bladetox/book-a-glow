import {
  addDays, addMonths, eachDayOfInterval, eachMonthOfInterval, eachWeekOfInterval,
  format, parseISO, startOfMonth, startOfWeek, subMonths, subYears,
} from "date-fns";

/** Periods offered by the Analytics tab. */
export type AnalyticsPeriod = "7d" | "30d" | "90d" | "12m";
export type Bucket = "day" | "week" | "month";

/** Inclusive calendar-day range, `yyyy-MM-dd`, in the business's local time. */
export interface DateRange {
  start: string;
  end: string;
}

export interface PeriodWindow {
  current: DateRange;
  previous: DateRange;
  bucket: Bucket;
}

export const PERIOD_OPTIONS: { value: AnalyticsPeriod; label: string; compareLabel: string }[] = [
  { value: "7d", label: "7 days", compareLabel: "previous 7 days" },
  { value: "30d", label: "30 days", compareLabel: "previous 30 days" },
  { value: "90d", label: "90 days", compareLabel: "previous 90 days" },
  { value: "12m", label: "12 months", compareLabel: "the 12 months before" },
];

const fmt = (d: Date) => format(d, "yyyy-MM-dd");

export function shiftDays(date: string, days: number): string {
  return fmt(addDays(parseISO(date), days));
}

/** The selected period (ending today) and the equal-length period before it. */
export function periodWindow(period: AnalyticsPeriod, today: string): PeriodWindow {
  if (period === "12m") {
    const start = startOfMonth(subMonths(parseISO(today), 11));
    return {
      current: { start: fmt(start), end: today },
      previous: { start: fmt(subYears(start, 1)), end: fmt(addDays(start, -1)) },
      bucket: "month",
    };
  }
  const days = period === "7d" ? 7 : period === "30d" ? 30 : 90;
  const start = shiftDays(today, -(days - 1));
  return {
    current: { start, end: today },
    previous: { start: shiftDays(start, -days), end: shiftDays(start, -1) },
    bucket: period === "90d" ? "week" : "day",
  };
}

/** Bucket key: the day itself, the Monday of its week, or the first of its month. */
export function bucketKey(date: string, bucket: Bucket): string {
  const d = parseISO(date);
  if (bucket === "week") return fmt(startOfWeek(d, { weekStartsOn: 1 }));
  if (bucket === "month") return fmt(startOfMonth(d));
  return date;
}

export function bucketKeys(range: DateRange, bucket: Bucket): string[] {
  const interval = { start: parseISO(range.start), end: parseISO(range.end) };
  if (bucket === "week") return eachWeekOfInterval(interval, { weekStartsOn: 1 }).map(fmt);
  if (bucket === "month") return eachMonthOfInterval(interval).map(fmt);
  return eachDayOfInterval(interval).map(fmt);
}

/** The part of a bucket that falls inside the range. */
export function bucketRange(key: string, bucket: Bucket, within: DateRange): DateRange {
  const start = parseISO(key);
  const end = bucket === "week" ? addDays(start, 6) : bucket === "month" ? addDays(addMonths(start, 1), -1) : start;
  return {
    start: fmt(start) < within.start ? within.start : fmt(start),
    end: fmt(end) > within.end ? within.end : fmt(end),
  };
}

export function bucketLabel(key: string, bucket: Bucket): string {
  const d = parseISO(key);
  return bucket === "month" ? format(d, "MMM") : format(d, "d MMM");
}

export function inRange(date: string | null | undefined, range: DateRange): boolean {
  return !!date && date >= range.start && date <= range.end;
}

export function daysBetween(from: string, to: string): number {
  return Math.round((parseISO(to).getTime() - parseISO(from).getTime()) / 86_400_000);
}
