// ConsistencyAdjustModal - lets an admin add to or take away from a guest's
// consistency booking count, with a date and a reason. Automatic tracking is
// untouched: each adjustment is stored separately and folded into the streak
// calculation by the database (adjust_consistency_count RPC).

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { format, parseISO, startOfDay } from "date-fns";
import { CalendarDays, ChevronDown, Loader2, Minus, Plus, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Calendar } from "@/components/ui/calendar";
import { AdminIconButton, FieldTextarea, SectionLabel } from "./AdminSharedUI";
import {
  adjustmentsInStreak,
  formatDelta,
  previewCount,
  qualificationChange,
  stepDelta,
  validateAdjustment,
  type ConsistencyAdjustment,
} from "@/lib/consistencyAdjustments";

export interface AdjustableGuest {
  canonical_client_id: string;
  client_name: string;
  consecutive_count: number;
  is_active: boolean;
  streak_start: string | null;
}

export interface ConsistencyAdjustModalProps {
  open: boolean;
  programId: string;
  guest: AdjustableGuest | null;
  requiredBookings: number;
  /** cycle_days + grace_days: how long a visit keeps the streak alive. */
  windowDays: number;
  /** This guest's adjustments that have not been removed, newest first. */
  adjustments: ConsistencyAdjustment[];
  onClose: () => void;
  /** Refresh guest counts and adjustments after a change. */
  onChanged: () => Promise<unknown> | void;
}

const toDateKey = (date: Date) => format(date, "yyyy-MM-dd");
const formatDay = (key: string) => format(parseISO(key), "d MMM yyyy");

export default function ConsistencyAdjustModal({
  open,
  programId,
  guest,
  requiredBookings,
  windowDays,
  adjustments,
  onClose,
  onChanged,
}: ConsistencyAdjustModalProps) {
  const [delta, setDelta] = useState(1);
  const [date, setDate] = useState<Date>(() => startOfDay(new Date()));
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const guestId = guest?.canonical_client_id ?? null;

  // Fresh form for every guest the modal opens for.
  useEffect(() => {
    if (!open) return;
    setDelta(1);
    setDate(startOfDay(new Date()));
    setCalendarOpen(false);
    setReason("");
    setError(null);
    setConfirmRemoveId(null);
  }, [open, guestId]);

  const busy = saving || removingId !== null;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onClose]);

  if (typeof document === "undefined") return null;

  const current = guest?.consecutive_count ?? 0;
  const nextCount = previewCount(current, delta);
  const change = guest ? qualificationChange(guest.is_active, nextCount, requiredBookings) : null;
  const inStreakIds = new Set(adjustmentsInStreak(adjustments, guest?.streak_start ?? null).map((a) => a.id));
  const today = toDateKey(new Date());

  const handleSave = async () => {
    if (!guest || busy) return;
    const dateKey = toDateKey(date);
    const invalid = validateAdjustment({ delta, date: dateKey, reason, today });
    if (invalid) {
      setError(invalid);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const { data, error: rpcError } = await supabase.rpc("adjust_consistency_count", {
        p_program_id: programId,
        p_canonical_client_id: guest.canonical_client_id,
        p_delta: delta,
        p_effective_date: dateKey,
        p_reason: reason.trim(),
      });
      if (rpcError) throw rpcError;
      const result = data?.[0];
      await onChanged();
      toast.success(
        result
          ? `${guest.client_name} is now at ${result.consecutive_count} of ${requiredBookings}`
          : "Adjustment saved",
      );
      onClose();
    } catch (saveError) {
      console.error("Could not save consistency adjustment:", saveError);
      // PostgREST errors are plain objects with a message, not Error instances.
      setError((saveError as { message?: string })?.message ?? "We could not save this adjustment. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async (adjustmentId: string) => {
    if (busy) return;
    if (confirmRemoveId !== adjustmentId) {
      setConfirmRemoveId(adjustmentId);
      return;
    }
    setRemovingId(adjustmentId);
    setError(null);
    try {
      const { error: rpcError } = await supabase.rpc("void_consistency_count_adjustment", {
        p_adjustment_id: adjustmentId,
      });
      if (rpcError) throw rpcError;
      await onChanged();
      toast.success("Adjustment removed");
    } catch (removeError) {
      console.error("Could not remove consistency adjustment:", removeError);
      setError((removeError as { message?: string })?.message ?? "We could not remove this adjustment. Please try again.");
    } finally {
      setRemovingId(null);
      setConfirmRemoveId(null);
    }
  };

  return createPortal(
    <AnimatePresence>
      {open && guest && (
        <>
          <motion.div
            key="consistency-adjust-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm"
            onClick={() => !busy && onClose()}
            aria-hidden="true"
          />
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-6 pointer-events-none">
            <motion.div
              key="consistency-adjust-panel"
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ type: "spring", stiffness: 340, damping: 30 }}
              role="dialog"
              aria-modal="true"
              aria-label={`Adjust bookings for ${guest.client_name}`}
              className="pointer-events-auto relative w-full max-w-sm sm:max-w-md rounded-2xl border border-white/[0.12] bg-[#0f0f0f] shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
              style={{ maxHeight: "80dvh" }}
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-3 px-5 pt-5 pb-4 border-b border-white/[0.06] shrink-0">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Sparkles className="w-4 h-4 shrink-0 text-green-400" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white/85">Adjust bookings</p>
                    <p className="truncate text-xs text-white/40">{guest.client_name}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  disabled={busy}
                  className="w-7 h-7 shrink-0 rounded-full bg-white/[0.06] flex items-center justify-center text-white/40 hover:text-white/80 transition-colors disabled:opacity-40"
                  aria-label="Close"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Body */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 flex flex-col gap-4">
                <div className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.04] border border-white/[0.08] px-4 py-3">
                  <span className="text-sm text-white/70">
                    Currently <span className="font-semibold text-white/90">{current}</span> of {requiredBookings}
                  </span>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${guest.is_active ? "bg-green-500/10 text-green-400" : "bg-white/[0.04] text-white/30"}`}>
                    {guest.is_active ? "Active" : "In progress"}
                  </span>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-[10px] font-semibold tracking-[0.15em] uppercase text-white/30">
                    Bookings to {delta > 0 ? "add" : "remove"}
                  </span>
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.04] border border-white/[0.08] px-1">
                    <AdminIconButton
                      icon={<Minus className="h-4 w-4" />}
                      label="One fewer"
                      onClick={() => setDelta((value) => stepDelta(value, -1, -current))}
                      disabled={busy || stepDelta(delta, -1, -current) === delta}
                    />
                    <span aria-live="polite" className={`text-lg font-bold tabular-nums ${delta > 0 ? "text-green-400" : "text-amber-200"}`}>
                      {formatDelta(delta)}
                    </span>
                    <AdminIconButton
                      icon={<Plus className="h-4 w-4" />}
                      label="One more"
                      onClick={() => setDelta((value) => stepDelta(value, 1, -current))}
                      disabled={busy || stepDelta(delta, 1, -current) === delta}
                    />
                  </div>
                  <p className="px-1 text-xs text-white/40">
                    New total <span className="font-semibold text-white/70">{nextCount}</span> of {requiredBookings}
                  </p>
                  {change === "gains" && (
                    <p className="px-1 text-xs text-green-400">Gets the consistency rate from their next booking.</p>
                  )}
                  {change === "loses" && (
                    <p className="px-1 text-xs text-amber-200">Will no longer get the consistency rate.</p>
                  )}
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-[10px] font-semibold tracking-[0.15em] uppercase text-white/30">
                    {delta > 0 ? "Date of visit" : "Date"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCalendarOpen((value) => !value)}
                    aria-expanded={calendarOpen}
                    disabled={busy}
                    className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-left text-sm text-white/80 transition-colors hover:bg-white/[0.06] focus:outline-none focus-visible:border-green-400/50 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <span className="flex items-center gap-2">
                      <CalendarDays className="h-4 w-4 text-white/40" />
                      {format(date, "EEE, d MMM yyyy")}
                    </span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-white/30 transition-transform ${calendarOpen ? "rotate-180" : ""}`} />
                  </button>
                  {calendarOpen && (
                    <div className="rounded-2xl nexty-card p-2">
                      <Calendar
                        mode="single"
                        selected={date}
                        onSelect={(selected) => {
                          if (!selected) return;
                          setDate(startOfDay(selected));
                          setCalendarOpen(false);
                        }}
                        disabled={(day) => startOfDay(day) > startOfDay(new Date())}
                        toDate={new Date()}
                        className="p-1 pointer-events-auto text-white"
                        classNames={{
                          months: "flex flex-col sm:flex-row gap-4",
                          month: "space-y-4 w-full",
                          caption: "flex justify-center pt-1 relative items-center text-white/90",
                          caption_label: "text-sm font-medium",
                          nav: "flex items-center gap-1",
                          nav_button: "h-8 w-8 bg-white/[0.04] border border-white/[0.08] text-white/70 hover:bg-white/[0.08] hover:text-white rounded-md inline-flex items-center justify-center transition-colors disabled:opacity-30",
                          nav_button_previous: "absolute left-1",
                          nav_button_next: "absolute right-1",
                          table: "w-full border-collapse",
                          head_row: "flex",
                          head_cell: "text-white/35 rounded-md w-9 font-normal text-[0.8rem]",
                          row: "flex w-full mt-2",
                          cell: "h-9 w-9 text-center text-sm p-0 relative [&:has([aria-selected])]:bg-white/[0.06] first:[&:has([aria-selected])]:rounded-l-md last:[&:has([aria-selected])]:rounded-r-md focus-within:relative focus-within:z-20",
                          day: "h-9 w-9 p-0 font-normal text-white/80 hover:bg-white/[0.08] hover:text-white rounded-md transition-colors aria-selected:opacity-100",
                          day_selected: "bg-green-500/15 text-green-300 border border-green-400/30 hover:bg-green-500/25 hover:text-green-300 focus:bg-green-500/25 focus:text-green-300",
                          day_today: "bg-white/[0.08] text-white border border-white/[0.12]",
                          day_outside: "text-white/20 opacity-50",
                          day_disabled: "text-white/15 opacity-30 cursor-not-allowed hover:bg-transparent hover:text-white/15",
                          day_hidden: "invisible",
                        }}
                      />
                    </div>
                  )}
                  <p className="px-1 text-xs text-white/30 leading-relaxed">
                    {delta > 0
                      ? `Counts as a visit on this day, so the streak stays alive for ${windowDays} days from it.`
                      : "Comes off the streak this date falls in."}
                  </p>
                </div>

                <FieldTextarea
                  id="consistency-adjust-reason"
                  label="Reason"
                  placeholder="e.g. Attended a visit booked under another guest's account"
                  value={reason}
                  onChange={(value) => {
                    setReason(value);
                    if (error) setError(null);
                  }}
                  rows={2}
                />

                {adjustments.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <SectionLabel label="Adjustments" />
                    {adjustments.map((item) => {
                      const confirming = confirmRemoveId === item.id;
                      const removing = removingId === item.id;
                      return (
                        <div key={item.id} className="flex items-start justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2.5">
                          <div className="min-w-0">
                            <p className="text-xs text-white/70">
                              <span className={`font-semibold ${item.delta > 0 ? "text-green-400" : "text-amber-200"}`}>{formatDelta(item.delta)}</span>
                              {" · "}{formatDay(item.effective_date)}
                              {!inStreakIds.has(item.id) && <span className="text-white/30"> · earlier streak</span>}
                            </p>
                            <p className="mt-0.5 text-xs text-white/40 break-words">{item.reason}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemove(item.id)}
                            disabled={busy}
                            aria-label={confirming ? `Confirm removing ${formatDelta(item.delta)} adjustment` : `Remove ${formatDelta(item.delta)} adjustment`}
                            className="shrink-0 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-amber-400/25 px-3 py-1.5 text-xs text-amber-200 disabled:opacity-40"
                          >
                            {removing && <Loader2 className="h-3 w-3 animate-spin" />}
                            {confirming ? "Confirm" : "Remove"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {error && (
                  <p role="alert" className="rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                    {error}
                  </p>
                )}
              </div>

              {/* Footer */}
              <div className="px-5 py-3 border-t border-white/[0.06] flex items-center justify-end gap-3 shrink-0">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={busy}
                  className="min-h-[44px] px-4 rounded-xl text-xs text-white/40 hover:text-white/70 transition-colors disabled:opacity-40"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={busy || reason.trim().length < 3}
                  className="inline-flex min-h-[44px] min-w-[116px] items-center justify-center gap-2 rounded-xl border border-green-400/30 bg-green-500/15 px-4 py-2.5 text-sm font-bold text-green-300 transition-colors hover:bg-green-500/25 disabled:cursor-not-allowed disabled:border-white/[0.08] disabled:bg-white/[0.04] disabled:text-white/25"
                >
                  {saving ? <><Loader2 className="h-4 w-4 animate-spin" />Saving</> : "Save adjustment"}
                </button>
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  );
}
