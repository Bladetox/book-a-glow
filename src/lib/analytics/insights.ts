/**
 * Nexty tips built from the Analytics model, so every number in a tip is the
 * same number the matching chart shows. Each rule has a minimum sample so a
 * handful of bookings never produces advice.
 */
import type { NextyInsight } from "@/hooks/useNextyInsights";
import { WEEKDAY_LABELS } from "./metrics";
import type { AnalyticsModel } from "./model";
import type { SectionId } from "./sections";

export interface AnalyticsInsight extends NextyInsight {
  section: SectionId;
}

export interface InsightContext {
  /** e.g. "the last 90 days" */
  periodLabel: string;
  isMobile: boolean;
}

const pctText = (ratio: number) => `${Math.round(ratio * 100)}%`;

const DROP_ADVICE: Record<string, { title: string; advice: string; actionLabel: string; actionView: string }> = {
  service_selected: {
    title: "Visitors Leave Before Choosing a Service",
    advice: "Put your most-booked services at the top, keep the names short and make sure every service shows its price. A long or unclear menu is the usual reason people leave here.",
    actionLabel: "Reorder Services",
    actionView: "Services",
  },
  time_selected: {
    title: "Visitors Can't Find a Time That Suits Them",
    advice: "That usually means the times they wanted weren't open. Open more slots in the next few days, especially evenings and Saturdays, and check your minimum notice isn't too long.",
    actionLabel: "Open More Times",
    actionView: "Availability",
  },
  details_completed: {
    title: "Visitors Stop at the Details Step",
    advice: "Every required question loses some people, so keep only the questions you really need before the first visit.",
    actionLabel: "Review Questions",
    actionView: "Client Management",
  },
  booking_submitted: {
    title: "Visitors Stop at Payment",
    advice: "That's where the deposit is paid: check the deposit amount and that your payment options are switched on and working.",
    actionLabel: "Check Payments",
    actionView: "Settings",
  },
};

export function buildAnalyticsInsights(model: AnalyticsModel, ctx: InsightContext): AnalyticsInsight[] {
  const tips: AnalyticsInsight[] = [];
  const when = ctx.periodLabel;
  const appt = ctx.isMobile ? "appointment" : "slot";

  // ── Booking link: where people drop off ─────────────────────────────────────
  const v = model.visits;
  if (v && v.totalVisits >= 20) {
    let worst: { i: number; drop: number } | null = null;
    for (let i = 1; i < v.funnel.length; i++) {
      const prev = v.funnel[i - 1].count;
      if (prev < 10) continue;
      const drop = 1 - v.funnel[i].count / prev;
      if (!worst || drop > worst.drop) worst = { i, drop };
    }
    if (worst && worst.drop >= 0.3) {
      const from = v.funnel[worst.i - 1];
      const to = v.funnel[worst.i];
      const advice = DROP_ADVICE[to.key];
      if (advice) {
        tips.push({
          id: `analytics_dropoff_${to.key}`,
          type: "growth",
          section: "visits",
          priority: worst.drop >= 0.5 ? "important" : "info",
          title: advice.title,
          message:
            `In ${when}, ${from.count} visitors reached "${from.label.toLowerCase()}" but only ${to.count} got to "${to.label.toLowerCase()}". ` +
            `That's ${pctText(worst.drop)} leaving at this one step, the biggest drop on your booking link. ` +
            advice.advice,
          actionLabel: advice.actionLabel,
          actionView: advice.actionView,
        });
      }
    }

    // ── Booking link: sources ──────────────────────────────────────────────────
    const direct = v.sources.find((s) => s.source === "direct");
    if (direct && direct.visits / v.totalVisits >= 0.6) {
      tips.push({
        id: "analytics_untracked_sources",
        type: "growth",
        section: "visits",
        priority: "info",
        title: "Most Visits Have No Known Source",
        message:
          `${pctText(direct.visits / v.totalVisits)} of your booking-link visits in ${when} came without a known source. ` +
          `Instagram and WhatsApp usually hide where people came from. Use a different tracked link in your Instagram bio, WhatsApp status and Google profile so you can see which one brings clients.`,
        actionLabel: "Copy Tracked Links",
        actionView: "Analytics#visits",
      });
    }

    const named = v.sources.filter((s) => s.visits >= 10 && s.source !== "direct" && s.source !== "other");
    const totalBooked = v.sources.reduce((s, x) => s + x.bookings, 0);
    const overall = v.totalVisits > 0 ? totalBooked / v.totalVisits : 0;
    const best = [...named].sort((a, b) => b.bookings / b.visits - a.bookings / a.visits)[0];
    if (best && overall > 0 && best.bookings / best.visits >= overall * 1.5 && named.length >= 2) {
      tips.push({
        id: "analytics_best_source",
        type: "growth",
        section: "visits",
        priority: "info",
        title: `${best.label} Visitors Book Most Often`,
        message:
          `${pctText(best.bookings / best.visits)} of visitors from ${best.label} booked in ${when}, against ${pctText(overall)} across all visits. ` +
          `Share your link there more often, and use what works there in your other channels.`,
        actionLabel: "See Sources",
        actionView: "Analytics#visits",
      });
    }
  }

  // ── Clients: first-timers who don't come back ───────────────────────────────
  const r = model.clients.rebooking;
  if (r.eligible >= 8 && r.rate !== null && r.rate < 0.5) {
    const weeks = r.windowDays / 7;
    tips.push({
      id: "analytics_low_rebooking",
      type: "retention",
      section: "clients",
      priority: r.rate < 0.3 ? "important" : "info",
      title: "First-Time Clients Aren't Rebooking",
      message:
        `${r.eligible - r.returned} of ${r.eligible} first-time clients from ${when} didn't book again within ${weeks} weeks. ` +
        `Before they leave, book their next ${appt} with them, and send a personal WhatsApp around week ${weeks - 2} to anyone who hasn't.`,
      actionLabel: "View Clients",
      actionView: "Client Management",
    });
  }

  // ── Time: fill rate falling ─────────────────────────────────────────────────
  const fill = model.kpis.fill;
  if (fill.value !== null && fill.previous !== null) {
    const pts = Math.round((fill.value - fill.previous) * 100);
    if (pts <= -10) {
      tips.push({
        id: "analytics_fill_drop",
        type: "capacity",
        section: "time",
        priority: "important",
        title: "Your Diary Is Emptier Than Before",
        message:
          `${pctText(fill.value)} of your open time was booked in ${when}, down from ${pctText(fill.previous)} in the period before (${Math.abs(pts)} points). ` +
          `Check which days dropped on the busy-times chart, and message your regular clients with open times on those days.`,
        actionLabel: "See Busy Times",
        actionView: "Analytics#time",
      });
    }
  }

  // ── Time: open hours that rarely get booked ─────────────────────────────────
  if (fill.value !== null && fill.value >= 0.3) {
    const dead = model.time.busy.cells
      .filter((c) => c.openMinutes >= 600 && c.pct !== null && c.pct < 0.15)
      .sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0))[0];
    if (dead) {
      const name = `${WEEKDAY_LABELS[dead.weekday]} ${dead.block}`;
      tips.push({
        id: "analytics_dead_hours",
        type: "capacity",
        section: "time",
        priority: "info",
        title: `${name} Rarely Gets Booked`,
        message:
          `You were open for ${Math.round(dead.openMinutes / 60)} hours in the ${name} block in ${when}, and only ${pctText(dead.pct ?? 0)} of it was booked, against ${pctText(fill.value)} overall. ` +
          `Either close it and move those hours to a busier time, or offer a small discount for that block only.`,
        actionLabel: "Change Hours",
        actionView: "Availability",
      });
    }
  }

  // ── Time: short-notice bookings ─────────────────────────────────────────────
  const leadTotal = model.time.leadTime.reduce((s, x) => s + x.count, 0);
  const sameDay = model.time.leadTime[0]?.count ?? 0;
  if (leadTotal >= 15 && sameDay / leadTotal >= 0.4) {
    tips.push({
      id: "analytics_short_notice",
      type: "capacity",
      section: "time",
      priority: "info",
      title: "Your Clients Book at Short Notice",
      message:
        `${pctText(sameDay / leadTotal)} of bookings in ${when} were made less than a day ahead. ` +
        `Keep some ${appt}s free for tomorrow rather than filling far ahead, and post "spots open tomorrow" on your WhatsApp status each evening.`,
      actionLabel: "View Availability",
      actionView: "Availability",
    });
  }

  // ── Money lost: last-minute cancellations ───────────────────────────────────
  const lost = model.lost.summary;
  if (lost.cancelled >= 5 && lost.lateShare !== null && lost.lateShare >= 0.25) {
    tips.push({
      id: "analytics_late_cancellations",
      type: "retention",
      section: "lost",
      priority: lost.lateShare >= 0.4 ? "important" : "info",
      title: "Many Cancellations Come at the Last Minute",
      message:
        `${lost.lateCancellations} of ${lost.cancelled} cancellations in ${when} came less than 24 hours before the appointment, when the ${appt} is hard to fill again. ` +
        `Make sure your terms say a deposit is kept for late cancellations, and send a reminder the day before.`,
      actionLabel: "Review Terms",
      actionView: "Terms & Conditions",
    });
  }

  // ── Services: picked but not booked ─────────────────────────────────────────
  const picked = model.services.pickedVsBooked;
  const pickedTotal = picked.reduce((s, x) => s + x.picked, 0);
  const bookedTotal = picked.reduce((s, x) => s + x.booked, 0);
  const avgRate = pickedTotal > 0 ? bookedTotal / pickedTotal : 0;
  const leaky = picked
    .filter((x) => x.picked >= 8 && x.booked / x.picked < 0.25 && x.booked / x.picked <= avgRate / 2)
    .sort((a, b) => a.booked / a.picked - b.booked / b.picked)[0];
  if (leaky) {
    tips.push({
      id: "analytics_picked_not_booked",
      type: "growth",
      section: "services",
      priority: "info",
      title: `${leaky.name} Gets Picked but Not Booked`,
      message:
        `${leaky.picked} visitors chose ${leaky.name} in ${when}, but only ${leaky.booked} booked it (${pctText(leaky.booked / leaky.picked)}, against ${pctText(avgRate)} for your services overall). ` +
        `Check its price, length and description: something puts people off once they see the details.`,
      actionLabel: "View Services",
      actionView: "Services",
    });
  }

  return tips;
}

/** The tip to show at the top of an Analytics section, if any. */
export function insightForSection(tips: AnalyticsInsight[], section: SectionId): AnalyticsInsight | null {
  const order = { critical: 0, important: 1, info: 2 } as const;
  return [...tips].filter((t) => t.section === section).sort((a, b) => order[a.priority] - order[b.priority])[0] ?? null;
}
