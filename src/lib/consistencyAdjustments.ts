// Pure helpers for consistency pricing count adjustments.
// The database (recalculate_consistency_status) is the source of truth for a
// guest's count; these only drive the admin modal's validation and preview.

export interface ConsistencyAdjustment {
  id: string;
  canonical_client_id: string;
  delta: number;
  /** yyyy-MM-dd */
  effective_date: string;
  reason: string;
  created_at: string;
}

/** Mirrors the check constraint on consistency_count_adjustments.delta. */
export const ADJUSTMENT_LIMIT = 50;
export const REASON_MIN_LENGTH = 3;
export const REASON_MAX_LENGTH = 500;

export function validateAdjustment({
  delta,
  date,
  reason,
  today,
}: {
  delta: number;
  /** yyyy-MM-dd */
  date: string | null;
  reason: string;
  /** yyyy-MM-dd */
  today: string;
}): string | null {
  if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > ADJUSTMENT_LIMIT) {
    return "Choose how many bookings to add or remove.";
  }
  if (!date) return "Choose the date of the visit.";
  if (date > today) return "Choose a date on or before today.";
  const trimmed = reason.trim();
  if (trimmed.length < REASON_MIN_LENGTH) return "Add a reason (at least 3 characters).";
  if (trimmed.length > REASON_MAX_LENGTH) return "Keep the reason under 500 characters.";
  return null;
}

/**
 * Move the stepper one step, skipping zero. `minDelta` is the negative of the
 * guest's current count, so a removal can never take them below zero.
 */
export function stepDelta(current: number, direction: 1 | -1, minDelta: number): number {
  let next = current + direction;
  if (next === 0) next += direction;
  if (next < minDelta || next > ADJUSTMENT_LIMIT) return current;
  return next;
}

export const previewCount = (current: number, delta: number) => Math.max(0, current + delta);

export type QualificationChange = "gains" | "loses" | null;

export function qualificationChange(
  isActive: boolean,
  nextCount: number,
  requiredBookings: number,
): QualificationChange {
  const qualifiesNext = nextCount >= requiredBookings;
  if (!isActive && qualifiesNext) return "gains";
  if (isActive && !qualifiesNext) return "loses";
  return null;
}

/**
 * Adjustments that count toward the guest's current streak. A streak starts
 * at its earliest visit, so anything dated before streakStart belongs to an
 * earlier streak that has already lapsed.
 */
export function adjustmentsInStreak(
  adjustments: ConsistencyAdjustment[],
  streakStart: string | null,
): ConsistencyAdjustment[] {
  if (!streakStart) return [];
  return adjustments.filter((adjustment) => adjustment.effective_date >= streakStart);
}

export const sumDeltas = (adjustments: ConsistencyAdjustment[]) =>
  adjustments.reduce((total, adjustment) => total + adjustment.delta, 0);

export const formatDelta = (delta: number) => (delta > 0 ? `+${delta}` : `${delta}`);
