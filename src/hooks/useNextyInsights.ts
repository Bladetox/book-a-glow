import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/contexts/TenantContext";
import { buildTenantProfile, listNames, saSeasonalEvents, type ProfileBooking } from "@/lib/nextyTenantProfile";
import { format } from "date-fns";
import { fetchAnalyticsInputs } from "@/lib/analytics/fetch";
import { buildAnalyticsModel } from "@/lib/analytics/model";
import { periodWindow } from "@/lib/analytics/period";
import { buildAnalyticsInsights } from "@/lib/analytics/insights";

export type InsightPriority = "critical" | "important" | "info";

export interface NextyInsight {
  id: string;
  type: string;
  priority: InsightPriority;
  title: string;
  message: string;
  actionLabel?: string;
  actionView?: string;
  impactRand?: number;
}

export type RevenuePerMinuteRow = {
  service_name: string;
  revenue_per_minute: number;
  total_revenue: number;
  total_minutes: number;
  booking_count: number;
};

export type QuietDayRow = {
  day_of_week: number;
  day_name: string;
  booking_count: number;
  avg_daily_bookings: number;
  capacity_percentage: number;
};

export type ChannelRoiRow = {
  channel: string;
  booking_count: number;
  total_revenue: number;
  avg_basket: number;
};

export type BasketTrendRow = {
  week_start: string;
  avg_basket: number;
  booking_count: number;
};

export type AttachRateRow = {
  total_bookings: number;
  multi_service_bookings: number;
  attach_rate_pct: number | string;
  avg_services_per_booking: number | string;
};

function formatRand(value: number): string {
  return `R${value % 1 === 0
    ? value.toLocaleString("en-ZA")
    : value.toLocaleString("en-ZA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatRpm(value: number): string {
  return `R${Number(value).toFixed(2)}`;
}

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Returns the name of the day before the given day name */
function dayBefore(dayName: string): string {
  const idx = DAY_NAMES.findIndex(d => d.toLowerCase() === dayName.trim().toLowerCase());
  if (idx === -1) return dayName.trim();
  return DAY_NAMES[(idx + 6) % 7];
}

function hourLabel(hour: number): string {
  if (hour === 0) return "12am";
  if (hour < 12) return `${hour}am`;
  return hour === 12 ? "12pm" : `${hour - 12}pm`;
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

export function useNextyInsights() {
  const { tenantId } = useTenant();

  return useQuery({
    queryKey: ["nexty-insights", tenantId],
    queryFn: async () => {
      const insights: NextyInsight[] = [];

      // -- Persistence: load dismissed/actioned insight IDs from DB --------
      // dismissed = skip for 7 days; actioned = skip for 30 days
      const { data: actionRows } = await supabase
        .from("nexty_insight_actions")
        .select("insight_id, action_type, expires_at")
        .eq("tenant_id", tenantId);

      const suppressedIds = new Set<string>(
        (actionRows ?? [])
          .filter(r => {
            if (!r.expires_at) return true; // permanent
            return new Date(r.expires_at) > new Date(); // not expired
          })
          .map(r => r.insight_id)
      );

      // Helper: push insight only if not suppressed
      const push = (insight: NextyInsight) => {
        if (!suppressedIds.has(insight.id)) insights.push(insight);
      };

      const computeOverallAvgBasket = (rows: ChannelRoiRow[]): number | null => {
        if (!rows.length) return null;
        const totalBookings = rows.reduce(
          (s, r) => s + Number(r.booking_count ?? 0),
          0
        );
        if (totalBookings === 0) return null;
        const totalRevenue = rows.reduce(
          (s, r) => s + Number(r.total_revenue ?? 0),
          0
        );
        return totalRevenue / totalBookings;
      };

      // -- 0. Business Context -----------------------------------------------
      // All advice branches on this: mobile vs fixed, deposits on/off.
      const { data: ctx } = await supabase.rpc("get_nexty_business_context", {
        p_tenant_id: tenantId,
      });
      const isMobile      = ctx?.[0]?.is_mobile_business ?? false;
      const depositPct    = Number(ctx?.[0]?.deposit_percent ?? 0);
      const apptWord      = isMobile ? "appointment" : "slot";
      const scheduleNoun  = isMobile ? "your schedule" : "the chair";


      // -- Solo operator check ----------------------------------------------
      // If only one active staff profile exists, suppress "staff" framing.
      const { data: staffRows } = await supabase
        .from("profiles")
        .select("id")
        .eq("tenant_id", tenantId)
        .in("role", ["owner", "admin", "staff"]);
      const isSolo = !staffRows || staffRows.length <= 1;

      // -- Tenant profile ------------------------------------------------------
      // The rules decide *whether* a card fires; the profile makes the card speak
      // about this business: its open days, its own services and pairings, and
      // the actual clients to contact.
      const today = new Date();
      const yearAgo = new Date(today.getTime() - 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const [profileBookingsRes, availabilityRes, servicesRes, overdueLoyaltyRes, channelRes] = await Promise.all([
        supabase
          .from("bookings")
          .select("id, booking_date, status, total_amount, canonical_client_id, client_id, client_name, guest_name, client_email, guest_email, client_phone, guest_phone, booking_items(service_name, price)")
          .eq("tenant_id", tenantId)
          .gte("booking_date", yearAgo)
          .limit(5000),
        supabase
          .from("staff_availability")
          .select("day_of_week, day_enabled, is_available")
          .eq("tenant_id", tenantId)
          .is("specific_date", null),
        supabase
          .from("services")
          .select("name, is_addon, category")
          .eq("tenant_id", tenantId),
        supabase
          .from("loyalty_tracker")
          .select("client_name")
          .eq("tenant_id", tenantId)
          .is("merged_into_id", null)
          .in("status", ["OVERDUE", "TIME TO BOOK"])
          .order("next_due_date", { ascending: true })
          .limit(10),
        supabase.rpc("get_channel_roi", { p_tenant_id: tenantId }),
      ]);
      const profileBookings = (profileBookingsRes.data ?? []) as unknown as ProfileBooking[];
      const profile = buildTenantProfile({
        bookings: profileBookings,
        availability: availabilityRes.data ?? [],
        services: servicesRes.data ?? [],
        overdueLoyaltyNames: (overdueLoyaltyRes.data ?? []).map((r) => r.client_name ?? ""),
        today,
      });
      const channelData = channelRes.data as unknown as ChannelRoiRow[] | null;

      const NON_ACQUISITION_CHANNELS = new Set(["Returning Client", "Unknown"]);
      const topChannel = (channelData ?? [])
        .filter((r) => !NON_ACQUISITION_CHANNELS.has(r.channel) && Number(r.booking_count) > 0)
        .sort((a, b) => Number(b.booking_count) - Number(a.booking_count))[0]?.channel ?? null;

      const pairText = profile.topPair ? `${profile.topPair.a} + ${profile.topPair.b}` : null;
      const featureText = pairText
        ? `${pairText}, the pairing your clients already book together most (${plural(profile.topPair!.count, "booking")})`
        : profile.premiumService
          ? `${profile.premiumService.name}, your highest-value standalone service (about ${formatRand(Math.round(profile.premiumService.avgPrice))} a booking)`
          : null;

      // Who to message: clients the loyalty tracker says are due, otherwise
      // clients who booked once and have not been back.
      const contactTarget = profile.overdueLoyaltyNames.length > 0
        ? {
            text: `${listNames(profile.overdueLoyaltyNames)} ${profile.overdueLoyaltyNames.length === 1 ? "is" : "are"} due or overdue on your Loyalty Tracker`,
            names: listNames(profile.overdueLoyaltyNames),
            view: "Loyalty",
            label: "View Loyalty Tracker",
          }
        : profile.lapsedFirstTimers.length > 0
          ? {
              text: `${listNames(profile.lapsedFirstTimers.map((c) => c.name))} booked once and ${profile.lapsedFirstTimers.length === 1 ? "has" : "have"} not been back`,
              names: listNames(profile.lapsedFirstTimers.map((c) => c.name)),
              view: "Client Management",
              label: "View Clients",
            }
          : null;

      // -- 1. Revenue Per Minute Audit ----------------------------------------
      // Fires when top service earns more than 2x per minute vs bottom service.
      // Only services this tenant's clients book on their own (with 3+ bookings)
      // are compared, so per-nail art, finishes and other add-ons never become
      // the "slowest earner".
      const { data: rpmRaw } = await supabase.rpc("get_revenue_per_minute", {
        p_tenant_id: tenantId,
      });
      const rpm = ((rpmRaw ?? []) as unknown as RevenuePerMinuteRow[]).filter((r) =>
        profile.standaloneServices.has(r.service_name.trim()) && Number(r.booking_count) >= 3,
      );
      if (rpm.length > 1) {
        const top       = rpm[0];
        const bottom    = rpm[rpm.length - 1];
        const topRpm    = Number(top.revenue_per_minute);
        const bottomRpm = Number(bottom.revenue_per_minute);

        if (topRpm > bottomRpm * 2) {
          const multiplier  = (topRpm / bottomRpm).toFixed(1);
          const topCount    = Number(top.booking_count);
          const bottomCount = Number(bottom.booking_count);
          const anchor = profile.topService
            ? rpm.find((r) => r.service_name.trim() === profile.topService!.name)
            : undefined;
          const anchorLine = anchor && anchor !== top && anchor !== bottom
            ? `For context, ${anchor.service_name}, your most-booked service (${plural(profile.topService!.count, "booking")}), earns ${formatRpm(Number(anchor.revenue_per_minute))} per minute. `
            : "";
          const partner = profile.bestPartner.get(top.service_name.trim());
          const partnerLine = partner && partner.count >= 2
            ? `Clients who book "${top.service_name}" most often add "${partner.name}", so feature them together. `
            : "";
          push({
            id: "rpm_gap",
            type: "margin",
            priority: "important",
            title: "Revenue Per Minute Gap",
            message:
              `"${top.service_name}" earns ${formatRpm(topRpm)} per minute. ` +
              `"${bottom.service_name}" earns ${formatRpm(bottomRpm)} per minute. ` +
              `That is a ${multiplier}x gap for the same amount of ${isMobile ? "travel and appointment" : "chair"} time. ` +
              `"${top.service_name}" has ${plural(topCount, "booking")} vs ${bottomCount} for "${bottom.service_name}". ` +
              anchorLine +
              `To recover this: go to Services and move "${top.service_name}" near the top of your booking page. ` +
              `Clients book what they see first. This takes under 30 seconds and requires no price changes. ` +
              partnerLine,
            actionLabel: "Reorder Services",
            actionView: "Services",
          });
        }
      }

      // -- 2. Quiet Day Audit ------------------------------------------------
      // Fires when the quietest day is below 75% of the busiest day.
      // RPC returns rows ordered quietest first.
      // Days the business is closed are excluded: a closed day is not a demand gap.
      const { data: quietDaysRaw } = await supabase.rpc("get_quiet_day_analysis", {
        p_tenant_id: tenantId,
      });
      const quietDays = ((quietDaysRaw ?? []) as unknown as QuietDayRow[]).filter((d) =>
        !profile.openDays || profile.openDays.has(Number(d.day_of_week)),
      );
      const { data: peakData } = await supabase.rpc("get_peak_time_analysis", {
        p_tenant_id: tenantId,
      });
      const peakHour = peakData?.[0] && Number(peakData[0].total_analysed) >= 10
        ? Number(peakData[0].peak_hour)
        : null;
      if (quietDays.length > 1) {
        const slowest = quietDays[0];
        const busiest = quietDays[quietDays.length - 1];
        // Relative to the busiest *open* day, not the RPC's all-days maximum.
        const pct     = Math.round((Number(slowest.booking_count) / Math.max(Number(busiest.booking_count), 1)) * 100);

        if (pct < 75) {
          const slowAvg   = Number(slowest.avg_daily_bookings);
          const fastAvg   = Number(busiest.avg_daily_bookings);
          const weeklyGap = (fastAvg - slowAvg).toFixed(1);
          const slowName  = slowest.day_name.trim();
          const fastName  = busiest.day_name.trim();
          const prevDay   = dayBefore(slowName);

          const whoStep = contactTarget
            ? `Start with the people most likely to say yes: ${contactTarget.text}. `
            : "";
          const recoveryStep = isMobile
            ? `The evening before a ${slowName}, send a personal WhatsApp offering ${slowName} ${apptWord}s in the area you will be travelling to. ` +
              whoStep +
              `A direct message from a known contact converts far better than any broadcast. `
            : `The evening of ${prevDay}, send a personal WhatsApp offering ${slowName} ${apptWord}s. ` +
              whoStep +
              `A personal message from you converts at a much higher rate than a broadcast. `;
          const contentStep = topChannel && featureText
            ? `If you post on ${topChannel}, your biggest source of new clients, post a ${slowName} offer featuring ${featureText}` +
              `${peakHour !== null ? `, and lead with ${slowName} slots around ${hourLabel(peakHour)}, when your clients most like to book` : ""}.`
            : "";
          void isSolo; // isSolo available for future staff-specific branching

          push({
            id: "quiet_day",
            type: "capacity",
            priority: pct < 50 ? "important" : "info",
            title: `${slowName} Is Your Quietest Open Day`,
            message:
              `${slowName} averages ${slowAvg.toFixed(1)} booking${slowAvg === 1 ? "" : "s"} per week ` +
              `vs ${fastAvg.toFixed(1)} on ${fastName}. ` +
              `That is ${weeklyGap} fewer paid ${apptWord}s every ${slowName}. ` +
              recoveryStep +
              contentStep,
            actionLabel: contactTarget?.label ?? "View Schedule",
            actionView: contactTarget?.view ?? "Availability",
          });
        }
      }

      // -- 3. No-Show Audit --------------------------------------------------
      // Deposit-aware: advice differs based on whether deposits are configured.
      // total_lost_revenue is already net of collected deposits.
      const { data: noShowData } = await supabase.rpc("get_no_show_leakage", {
        p_tenant_id: tenantId,
      });
      if (noShowData && noShowData[0]) {
        const d            = noShowData[0];
        const rate         = Number(d.no_show_rate);
        const lost         = Number(d.total_lost_revenue);
        const count        = Number(d.no_show_count);
        const noShowDpct   = Number(d.deposit_percent ?? depositPct);

        if (rate > 5) {
          let recoveryStep: string;

          if (noShowDpct > 0) {
            // Deposits are active. Lost figure is only the uncollected balance.
            // Do NOT tell them to enable deposits, they already have them.
            recoveryStep =
              `Your ${noShowDpct}% deposit is protecting part of each ${apptWord}. ` +
              `The ${formatRand(Math.round(lost))} lost is the unpaid balance on those ${count} ${apptWord}${count === 1 ? "" : "s"} after deposits were applied. ` +
              (profile.upcomingNext7Days > 0
                ? `To reduce this further: you have ${plural(profile.upcomingNext7Days, `confirmed ${apptWord}`)} in the next 7 days. ` +
                  `Send each client a personal reminder WhatsApp the day before. `
                : `To reduce this further: send every client a personal reminder WhatsApp the day before their ${apptWord}. `) +
              `${isMobile ? "For a mobile service, a reminder also confirms the address and saves wasted travel." : "A personal reminder from a known number reduces no-shows by 40 to 60%."}`;
          } else {
            // No deposit configured. Full amount is at risk.
            recoveryStep =
              `No deposit was collected on any of these ${apptWord}s, so the full ${formatRand(Math.round(lost))} was lost. ` +
              `To recover: go to Settings and activate the deposit requirement. ` +
              `Set it to at least 30%${isMobile ? " to cover your travel costs in addition to your time" : ""}. ` +
              `This single change eliminates most no-shows because clients with a financial commitment show up.`;
          }

          push({
            id: "no_show_leak",
            type: "leakage",
            priority: "critical",
            title: "Revenue Leakage",
            message:
              `${count} no-show${count === 1 ? "" : "s"} in the last 90 days. ` +
              `No-show rate: ${rate.toFixed(1)}% (1 in every ${Math.round(100 / rate)} ${apptWord}s). ` +
              recoveryStep,
            actionLabel: noShowDpct > 0 ? "View Bookings" : "Open Settings",
            actionView:  noShowDpct > 0 ? "Bookings" : "Settings",
            impactRand: Math.round(lost),
          });
        }
        // Rate <= 5%: healthy record. No card rendered.
      }

      // -- 4. Loyalty Gap Audit ----------------------------------------------
      // Returns actual client names from the DB. Never fabricated.
      const { data: loyaltyGap } = await supabase.rpc("get_loyalty_gap_analysis", {
        p_tenant_id: tenantId,
      });
      if (loyaltyGap && loyaltyGap[0] && loyaltyGap[0].ghost_regular_count > 0) {
        const g            = loyaltyGap[0];
        const count        = Number(g.ghost_regular_count);
        const annualRev    = Number(g.potential_annual_revenue);
        const avgSpend     = Number(g.avg_spend_per_visit);
        const names        = g.sample_client_names ?? "";

        const recoveryStep = count === 1
          ? `Open the Loyalty Tracker and tap "Enroll" next to ${names}. ` +
            `This starts the retention cycle that brings them back on a predictable schedule.`
          : `Open the Loyalty Tracker and tap "Enroll" next to each of the following: ${names}. ` +
            `Enrolling all ${count} takes under 5 minutes and puts ` +
            `${formatRand(Math.round(annualRev))} in predictable annual revenue onto the tracker.`;

        push({
          id: "loyalty_gap",
          type: "retention",
          priority: annualRev > 0 ? "important" : "info",
          title: "Retention Opportunity",
          message:
            `${count} repeat client${count === 1 ? "" : "s"} who already book${count === 1 ? "s" : ""} regularly ` +
            `${count === 1 ? "is" : "are"} not tracked in your loyalty programme. ` +
            `At ${formatRand(Math.round(avgSpend))} per visit, this is ${formatRand(Math.round(annualRev))} in identifiable annual retention revenue sitting outside the system. ` +
            recoveryStep,
          actionLabel: count === 1 ? "Enroll Client" : "Enroll Clients",
          actionView: "Loyalty",
          impactRand: annualRev > 0 ? Math.round(annualRev) : undefined,
        });
      }

      // -- 5. Rebooking Rate Audit -------------------------------------------
      // Fires when first-time rebooking rate < 55% with at least 3 qualifying clients.
      // When this fires, Rule 9 (new client conversion) is skipped: both measure
      // whether first-time clients come back, over different windows, and showing
      // both produced two cards with conflicting percentages.
      let firstVisitRetentionCovered = false;
      const { data: rebookData } = await supabase.rpc("get_rebooking_rate_analysis", {
        p_tenant_id: tenantId,
      });
      const lapsedNames = profile.lapsedFirstTimers.map((c) => c.name);
      const lapsedLine = lapsedNames.length > 0
        ? `Start with ${listNames(lapsedNames)}: ${lapsedNames.length === 1 ? "they booked once and have" : "each booked once and has"} not been back. `
        : "";
      if (rebookData && rebookData[0] && Number(rebookData[0].total_first_time_clients) >= 3) {
        const r           = rebookData[0];
        const rate        = Number(r.rebooking_rate_pct);
        const total       = Number(r.total_first_time_clients);
        const rebooked    = Number(r.rebooked_within_window);
        const windowWeeks = Math.round(Number(r.window_days) / 7);
        const notReturned = total - rebooked;
        const avgDays     = Number(r.avg_days_to_rebook);
        const timingLine  = rebooked > 0 && avgDays > 0
          ? `The clients who do come back return after about ${avgDays} days, so ask before they leave or within 48 hours, well before that gap opens. `
          : "";

        if (rate < 55) {
          firstVisitRetentionCovered = true;
          const recoveryStep = isMobile
            ? `Within 48 hours of completing a first ${apptWord}, send a personal WhatsApp from your own number. ` +
              `A message like "Hi [name], great to meet you today. Would you like to lock in your next session?" recovers approximately 1 in 3 first-time clients. ` +
              timingLine +
              lapsedLine
            : `Within 48 hours of a first visit, send a personal WhatsApp. ` +
              `A direct message from you converts approximately 1 in 3 first-time clients back into repeat bookings. ` +
              timingLine +
              lapsedLine;

          push({
            id: "rebooking_rate",
            type: "retention",
            priority: rate < 35 ? "important" : "info",
            title: "First-Visit Rebooking Gap",
            message:
              `${rebooked} of ${total} first-time clients rebooked within ${windowWeeks} weeks. ` +
              `Rebooking rate: ${rate.toFixed(1)}%. ` +
              `${notReturned} client${notReturned === 1 ? "" : "s"} did not return after their first ${apptWord}. ` +
              recoveryStep,
            actionLabel: "Review Clients",
            actionView: "Client Management",
          });
        }
      }


      // -- 6. Cancellation Leakage -------------------------------------------
      // Only fires when there are real cancelled bookings with lost revenue.
      // Data source: bookings table, last 90 days, status = cancelled.
      const { data: cancelData } = await supabase
        .from("bookings")
        .select("total_amount, status, booking_date, deposit_paid, deposit_amount")
        .eq("tenant_id", tenantId)
        .eq("status", "cancelled")
        .gte("booking_date", new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10));

      if (cancelData && cancelData.length > 0) {
        const cancelCount = cancelData.length;
        const cancelLost = cancelData.reduce((sum, b) => {
          const net = Number(b.total_amount ?? 0) - (b.deposit_paid ? Number(b.deposit_amount ?? 0) : 0);
          return sum + Math.max(net, 0);
        }, 0);

        if (cancelLost > 0) {
          const avgLoss = Math.round(cancelLost / cancelCount);
          const offerTo = contactTarget
            ? `Right now, ${contactTarget.text}: they are your first call when a gap opens. `
            : "";
          const recoveryStep = isMobile
            ? `When a client cancels, send a personal WhatsApp within the hour offering the freed slot to a warm contact. ` +
              offerTo +
              `A same-day offer to someone who already knows you fills travel windows that would otherwise be lost.`
            : `When a slot opens from a cancellation, offer it directly to a client who is due for a visit. ` +
              offerTo +
              `A personal message fills cancelled slots at a far higher rate than any automated broadcast.`;

          push({
            id: "cancellation_leakage",
            type: "leakage",
            priority: cancelLost > 1000 ? "important" : "info",
            title: "Cancellation Revenue Gap",
            message:
              `${cancelCount} cancellation${cancelCount === 1 ? "" : "s"} in the last 90 days. ` +
              `${depositPct > 0
                ? `Your ${depositPct}% deposit covered part of each cancellation. `
                : `No deposit was collected on these ${apptWord}s. `}` +
              `Net revenue not recovered: ${formatRand(Math.round(cancelLost))} across ${cancelCount} ${apptWord}${cancelCount === 1 ? "" : "s"} (${formatRand(avgLoss)} average per cancellation). ` +
              recoveryStep,
            actionLabel: "View Bookings",
            actionView: "Bookings",
            impactRand: Math.round(cancelLost),
          });
        }
      }

      // -- 7. [retired — absorbed into Rule 2: Quiet Day Audit] ---------------
      // It used all-time data with no open-day check, so it could name a day the
      // business is closed and disagree with Rule 2 about which day is quietest.
      // Its peak-hour and channel-post advice now appears on the Rule 2 card.

      // -- 8. Channel Basket Audit --------------------------------------------
      // Generalized: evaluates EVERY acquisition channel returned by get_channel_roi,
      // not just TikTok. Excludes "Returning Client" and "Unknown" since these are not
      // marketable acquisition channels. Falls back to generic wording for any channel
      // that isn't TikTok or Referral, so new/unseen channel values are never invisible.
      const CHANNEL_MIN_BOOKINGS = 5;

      if (channelData && channelData.length > 0) {
        const overallAvg = computeOverallAvgBasket(channelData);

        if (overallAvg !== null) {
          const acquisitionChannels = channelData.filter(
            (r) => !NON_ACQUISITION_CHANNELS.has(r.channel) && Number(r.booking_count) >= CHANNEL_MIN_BOOKINGS
          );

          for (const row of acquisitionChannels) {
            const channel = row.channel;
            const avg = Number(row.avg_basket ?? 0);
            const count = Number(row.booking_count);
            const rev = Number(row.total_revenue ?? 0);
            const slug = channel.toLowerCase().replace(/[^a-z0-9]+/g, "_");

            if (avg < overallAvg * 0.85) {
              const comboName = pairText ?? profile.premiumService?.name ?? null;
              const specificAdvice =
                channel === "TikTok"
                  ? `This is common when social content focuses only on entry-level services. ` +
                    (featureText
                      ? `Adding one short-form video showing ${featureText} could lift the basket size from that channel within 30 days.`
                      : `Adding one short-form video showing a premium or combo service could lift the basket size from that channel within 30 days.`)
                  : channel === "Referral"
                  ? `This usually means the referring client is recommending a specific entry-level service. ` +
                    (comboName
                      ? `Tie your referral reward to ${featureText}. ` +
                        `A message like "refer a friend for a ${comboName} and you both get 10% off" ` +
                        `lifts the referred basket while still rewarding the existing client.`
                      : `Create a referral incentive that is tied to a combo or premium service specifically, ` +
                        `which lifts the referred basket while still rewarding the existing client.`)
                  : featureText
                  ? `Lead with ${featureText} when you promote through ${channel}, rather than your entry-level services.`
                  : `Review what you're actually promoting through this channel — if it consistently highlights your cheapest service, that's likely why the basket size is lower here than elsewhere.`;

              push({
                id: `channel_low_basket_${slug}`,
                type: "growth",
                priority: "info",
                title: `${channel} Clients: Lower Basket Size`,
                message:
                  `${channel} brought in ${count} booking${count === 1 ? "" : "s"} (${formatRand(Math.round(rev))}) in the last 90 days. ` +
                  `However, ${channel} clients average ${formatRand(Math.round(avg))} per booking versus ${formatRand(Math.round(overallAvg))} overall. ` +
                  specificAdvice,
                actionLabel: "View Services",
                actionView: "Services",
              });
            } else if (avg > overallAvg * 1.15) {
              const specificAdvice =
                channel === "TikTok"
                  ? `Posting consistently (3 to 4 times per week) is the single most effective way to scale it further without any additional cost.`
                  : `Since this channel already converts well, putting a little more consistent effort behind it is likely to pay off faster than starting a new one.`;

              push({
                id: `channel_top_${slug}`,
                type: "growth",
                priority: "info",
                title: `${channel} Is a Strong Acquisition Channel`,
                message:
                  `${channel} generated ${count} booking${count === 1 ? "" : "s"} and ${formatRand(Math.round(rev))} in the last 90 days. ` +
                  `Average basket from ${channel} clients is ${formatRand(Math.round(avg))}, above your overall average of ${formatRand(Math.round(overallAvg))}. ` +
                  specificAdvice,
                actionLabel: "View Clients",
                actionView: "Client Management",
              });
            }
          }
        }
      }

      // -- 9. New Client Conversion Rate ------------------------------------
      // Fires when new client conversion < 50% over the last 90 days.
      const { data: convData } = await supabase.rpc("get_new_client_conversion", {
        p_tenant_id: tenantId,
      });
      if (convData && convData[0]) {
        const c = convData[0];
        const newCount  = Number(c.new_clients_90d ?? 0);
        const converted = Number(c.converted_to_repeat ?? 0);
        const rate      = Number(c.conversion_rate_pct ?? 0);
        const missed    = newCount - converted;

        if (!firstVisitRetentionCovered && newCount >= 5 && rate < 50) {
          push({
            id: "new_client_conversion",
            type: "retention",
            priority: rate < 30 ? "important" : "info",
            title: "New Clients Are Not Coming Back",
            message:
              `${converted} of ${newCount} new clients from the last 90 days booked a second ${apptWord}. ` +
              `That is a ${rate.toFixed(0)}% conversion rate. ` +
              `The ${missed} who did not return likely had a great first experience but had no prompt to rebook. ` +
              `A personal WhatsApp within 48 hours of a first visit, asking if they would like to lock in the next session, recovers roughly 1 in 3 of those clients. ` +
              (lapsedLine || `Go to Clients, sort by newest first-time visitors, and send a personal message to each one.`),
            actionLabel: "View Clients",
            actionView: "Client Management",
          });
        }
      }

      // -- 10. Outside-Settings Regulars ------------------------------------
      // Clients with 2+ bookings who never book the qualifying service.
      // Named individually so the tenant can act immediately in Loyalty Tracker.
      const { data: outsideData } = await supabase.rpc("get_nexty_outside_candidates", {
        p_tenant_id: tenantId,
      });
      if (outsideData && outsideData.length > 0) {
        const count     = outsideData.length;
        const names     = outsideData
          .slice(0, 4)
          .map((c) => c.client_name.trim())
          .join(", ");
        const totalSpend = outsideData.reduce((s: number, c) => s + Number(c.total_spend ?? 0), 0);
        const extraLabel = count > 4 ? ` and ${count - 4} more` : "";

        push({
          id: "outside_settings_regulars",
          type: "retention",
          priority: "important",
          title: "Loyal Clients Outside Your Programme",
          message:
            `${count} client${count === 1 ? "" : "s"} book regularly but fall outside your current loyalty programme settings because they do not book your qualifying service. ` +
            `They have spent a combined ${formatRand(Math.round(totalSpend))} with no retention structure around them. ` +
            `${names}${extraLabel} ${count === 1 ? "is" : "are"} in your Loyalty Tracker under "Nexty Recommends Enrolling" and can be enrolled with one tap.`,
          actionLabel: "Enroll Now",
          actionView: "Loyalty",
          impactRand: Math.round(totalSpend),
        });
      }

      // -- 11. Unattributed Revenue ------------------------------------------
      const { data: unattr } = await supabase.rpc("get_unattributed_revenue", { p_tenant_id: tenantId });
      if (unattr?.[0] && Number(unattr[0].booking_count) >= 5) {
        const uCount = Number(unattr[0].booking_count);
        const uRev   = Number(unattr[0].total_revenue);
        push({
          id: "unattributed_revenue",
          type: "ops",
          priority: uRev > 5000 ? "important" : "info",
          title: "Revenue With No Source Recorded",
          message:
            `${uCount} completed booking${uCount === 1 ? "" : "s"} have no acquisition channel recorded, ` +
            `representing ${formatRand(Math.round(uRev))} in revenue outside your channel data. ` +
            `These are typically bookings created directly from the admin panel, which does not yet include a channel field. ` +
            `This does not affect bookings made through your booking page, those are attributed automatically.`,
          actionLabel: "View Bookings",
          actionView: "Bookings",
          impactRand: Math.round(uRev),
        });
      }

      // -- 12. SA Salary Cycle Dead Zones ------------------------------------
      const { data: salaryData } = await supabase.rpc("get_salary_cycle_analysis", { p_tenant_id: tenantId });
      if (salaryData && salaryData.length >= 2) {
        const sorted = [...salaryData].sort((a, b) => Number(b.window_revenue) - Number(a.window_revenue));
        const peak   = sorted[0];
        const quiet  = sorted[sorted.length - 1];
        const peakPct   = Number(peak.pct_of_total);
        const quietPct  = Number(quiet.pct_of_total);
        if (peakPct > 50 && quietPct < 20) {
          push({
            id: "salary_cycle_dead_zones",
            type: "growth",
            priority: "info",
            title: "Salary Cycle Revenue Concentration",
            message:
              `${peakPct.toFixed(0)}% of your revenue in the last 90 days landed in the ${peak.window_name} window, ` +
              `while ${quiet.window_name} generated only ${quietPct.toFixed(0)}%. ` +
              `In South Africa, private sector pays around the 25th and government between the 15th and 20th. ` +
              `${quiet.window_name} is your dead zone. A WhatsApp story or targeted offer to your loyalty clients ` +
              `specifically during the ${quiet.window_name.split(" ")[0].toLowerCase()} window can convert quiet days ` +
              `into a second income peak without acquiring a single new client.`,
            actionLabel: "View Schedule",
            actionView: "Availability",
          });
        }
      }

      // -- 13. Top Client Concentration Risk ---------------------------------
      const { data: topClients } = await supabase.rpc("get_top_client_concentration", { p_tenant_id: tenantId });
      if (topClients && topClients.length >= 3) {
        const top5Rev   = topClients.reduce((s: number, c) => s + Number(c.total_spend), 0);
        const top5Pct   = topClients.reduce((s: number, c) => s + Number(c.pct_of_revenue), 0);
        const atRisk    = topClients.filter((c) => Number(c.days_since) > 42);
        const atRiskNames = atRisk.map((c) => c.client_name.trim()).join(", ");
        if (top5Pct > 35) {
          push({
            id: "top_client_concentration",
            type: "retention",
            priority: atRisk.length > 0 ? "important" : "info",
            title: "Revenue Concentration Risk",
            message:
              `Your top 5 clients account for ${top5Pct.toFixed(0)}% of total revenue (${formatRand(Math.round(top5Rev))}). ` +
              (atRisk.length > 0
                ? `${atRiskNames} ${atRisk.length === 1 ? "has" : "have"} not booked in over 6 weeks. ` +
                  `Losing even one of these clients creates a meaningful revenue gap. Send a personal message this week.`
                : `This level of concentration is a structural risk. If 2 of these clients stop booking, ` +
                  `the revenue impact is immediate. Focus on converting mid-tier clients into regulars to distribute the base.`),
            actionLabel: "View Clients",
            actionView: "Client Management",
            impactRand: atRisk.length > 0 ? Math.round(atRisk.reduce((s: number, c) => s + Number(c.total_spend), 0)) : undefined,
          });
        }
      }

      // -- 14. Repeat Cancellers ---------------------------------------------
      const { data: cancellers } = await supabase.rpc("get_repeat_cancellers", { p_tenant_id: tenantId });
      if (cancellers && cancellers.length > 0) {
        const names = cancellers.slice(0, 3).map((c) => c.client_name.trim()).join(", ");
        const count = cancellers.length;
        push({
          id: "repeat_cancellers",
          type: "retention",
          priority: count >= 3 ? "important" : "info",
          title: "Repeat Cancellation Pattern",
          message:
            `${count} client${count === 1 ? "" : "s"} have cancelled 2 or more times: ${names}${count > 3 ? ` and ${count - 3} more` : ""}. ` +
            `Repeat cancellations are rarely about logistics. They typically signal price friction, a scheduling conflict, ` +
            `or a relationship that needs attention before the client leaves quietly. ` +
            `A personal WhatsApp asking if everything is okay and offering flexibility costs nothing ` +
            `and recovers a meaningful percentage of these clients before they are lost.`,
          actionLabel: "View Clients",
          actionView: "Client Management",
        });
      }

      // -- 15. Basket Trend --------------------------------------------------
      const { data: basketRaw } = await supabase.rpc("get_basket_trend", { p_tenant_id: tenantId });
      const basketData = basketRaw as unknown as BasketTrendRow[] | null;
      if (basketData && basketData.length >= 4) {
        const weeks = basketData;
        const recent = weeks.slice(-4).map((w) => Number(w.avg_basket));
        const prior  = weeks.slice(0, weeks.length - 4).map((w) => Number(w.avg_basket));

        if (recent.length > 0 && prior.length > 0) {
          const recentAvg = recent.reduce((s, v) => s + v, 0) / recent.length;
          const priorAvg  = prior.reduce((s, v) => s + v, 0) / prior.length;

          if (priorAvg > 0) {
            const change    = ((recentAvg - priorAvg) / priorAvg) * 100;

            if (change < -10) {
              push({
                id: "basket_trend_declining",
                type: "growth",
                priority: change < -20 ? "important" : "info",
                title: "Average Basket Is Declining",
                message:
                  `Your average booking value has dropped ${Math.abs(Math.round(change))}% over the most recent 4 weeks ` +
                  `(from ${formatRand(Math.round(priorAvg))} to ${formatRand(Math.round(recentAvg))}). ` +
                  `This typically happens when new clients book entry-level services or add-ons are not being offered. ` +
                  (profile.topPair
                    ? `Your clients' most common pairing is ${profile.topPair.a} with ${profile.topPair.b} (${plural(profile.topPair.count, "booking")}). ` +
                      `When someone books one of them on its own, suggest the other when you confirm their ${apptWord}, and mention the pairing in both service descriptions.`
                    : `For every booking that includes a combo service, the average ticket is materially higher. ` +
                      `Suggest a relevant second service when you confirm each ${apptWord}.`),
                actionLabel: "View Services",
                actionView: "Services",
              });
            } else if (change > 15) {
              push({
                id: "basket_trend_growing",
                type: "growth",
                priority: "info",
                title: "Basket Size Is Growing",
                message:
                  `Your average booking value has increased ${Math.round(change)}% over the most recent 4 weeks ` +
                  `(from ${formatRand(Math.round(priorAvg))} to ${formatRand(Math.round(recentAvg))}). ` +
                  `This is a strong signal that upsell or combo bookings are working. ` +
                  (featureText
                    ? `Keep the momentum: feature ${featureText} in your next content post.`
                    : `Keep the momentum: promote your highest-value service combinations in your next content post.`),
                actionLabel: "View Services",
                actionView: "Services",
              });
            }
          }
        }
      }

      // -- 16. Travel Efficiency (Mobile operators only) --------------------
      if (isMobile) {
        const { data: travelData } = await supabase.rpc("get_travel_efficiency", { p_tenant_id: tenantId });
        if (travelData?.[0] && Number(travelData[0].total_callout_bookings) >= 5) {
          const t = travelData[0];
          const lowCount = Number(t.low_margin_count);
          const totalCO  = Number(t.total_callout_bookings);
          const rateKm   = Number(t.rate_per_km);
          if (lowCount > 0) {
            push({
              id: "travel_efficiency",
              type: "ops",
              priority: lowCount / totalCO > 0.25 ? "important" : "info",
              title: "Low-Margin Travel Identified",
              message:
                `${lowCount} of your last ${totalCO} callout booking${totalCO === 1 ? "" : "s"} had a service revenue ` +
                `below twice the estimated petrol cost for that trip. ` +
                `At current SA fuel prices and your ${formatRand(rateKm)}/km callout rate, ` +
                `long-distance appointments for low-value services may be costing you more than they earn once travel time is factored in. ` +
                `Consider setting a minimum booking value for callouts beyond a defined radius, ` +
                `or grouping bookings in the same area on the same day to maximise revenue per kilometre driven.`,
              actionLabel: "View Bookings",
              actionView: "Bookings",
            });
          }
        }
      }

      // -- 17. [retired — absorbed into Rule 8: Channel Basket Audit] --------
      // Referral-specific low-basket logic now runs generically inside Rule 8
      // for every acquisition channel, including Referral.

      // -- 18. SA Seasonal Countdown -----------------------------------------
      // SA dates computed for the current year. Fires 21 days before key events.
      const todayKey = today.toISOString().slice(0, 10);
      const daysUntil = (dateKey: string) => Math.round((Date.parse(dateKey) - Date.parse(todayKey)) / (1000 * 60 * 60 * 24));
      const upcomingEvent = saSeasonalEvents(today.getFullYear()).find(e => {
        const diff = daysUntil(e.date);
        return diff >= 0 && diff <= 21;
      });
      if (upcomingEvent) {
        const eventDate = new Date(`${upcomingEvent.date}T12:00:00`);
        const daysLeft  = daysUntil(upcomingEvent.date);
        const isHoliday = upcomingEvent.type === "holiday";
        const weekday   = DAY_NAMES[eventDate.getDay()];
        const weekBeforeKey = new Date(eventDate.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        const alreadyBooked = profileBookings.filter((b) =>
          b.booking_date !== null
          && b.booking_date >= weekBeforeKey
          && b.booking_date <= upcomingEvent.date
          && !["cancelled", "no_show"].includes(String(b.status ?? "").toLowerCase()),
        ).length;
        const bookedLine = alreadyBooked === 0
          ? `You have no ${apptWord}s booked in the week leading up to it yet. `
          : `You have ${plural(alreadyBooked, apptWord)} booked in the week leading up to it so far. `;
        const openLine = !profile.openDays
          ? `Decide now whether to block the day or promote availability. `
          : profile.openDays.has(eventDate.getDay())
            ? `You are normally open on ${weekday}s, so decide now whether to work the holiday or block it. `
            : `You are normally closed on ${weekday}s, so promote the days either side of it instead. `;
        const featureLine = featureText
          ? `Feature ${featureText} so the message points to something specific. `
          : "";
        push({
          id: `seasonal_${upcomingEvent.date}`,
          type: "growth",
          priority: daysLeft <= 7 ? "important" : "info",
          title: `${upcomingEvent.name} Is ${plural(daysLeft, "Day")} Away`,
          message: isHoliday
            ? `${upcomingEvent.name} falls on ${eventDate.toLocaleDateString("en-ZA", { weekday: "long", day: "numeric", month: "long" })}. ` +
              `This is a South African public holiday. ` +
              openLine +
              bookedLine +
              `Clients who see your content in the days leading up to a public holiday often book the slot before it or after it, not on the day itself. ` +
              `Post your availability decision on your story today to capture that window.`
            : `${upcomingEvent.name} is ${daysLeft} days away and is one of the highest-demand periods in the SA beauty calendar. ` +
              bookedLine +
              `If your slots are not already filling, a single story or WhatsApp broadcast to your client list today ` +
              `referencing ${upcomingEvent.name} by name will convert faster than any other content you post this week. ` +
              featureLine,
          actionLabel: "View Schedule",
          actionView: "Availability",
        });
      }

      // -- 19. Google Review Velocity ----------------------------------------
      const { data: ctxFull } = await supabase
        .from("app_settings").select("key, value")
        .eq("tenant_id", tenantId)
        .in("key", ["google_review_url", "gmb_connected"]);
      const ctxMap = Object.fromEntries((ctxFull ?? []).map((r) => [r.key, r.value]));
      const hasGmb = ctxMap.gmb_connected === "true" && ctxMap.google_review_url;
      if (hasGmb) {
        // Past visits only: future confirmed bookings have nothing to review yet.
        const recentCount = profile.visitsLast30Days;
        if (recentCount >= 8) {
          push({
            id: "google_review_velocity",
            type: "growth",
            priority: "info",
            title: "Prompt Clients for Google Reviews",
            message:
              `You have seen ${plural(recentCount, "client visit")} in the last 30 days. ` +
              `In the South African market, Google reviews are the primary trust signal for a service that new clients cannot preview before paying a deposit. ` +
              `After every completed session, send a personal WhatsApp with your Google review link. ` +
              `A message from you directly converts at a significantly higher rate than an automated link in a confirmation email. ` +
              `One review per week compounds into a competitive advantage that is very difficult for other operators to close.`,
            actionLabel: "View Clients",
            actionView: "Client Management",
          });
        }
      }

      // -- 20. Single-Service Attach Rate --------------------------------------
      // Fires when a low share of bookings include a second service. This is a
      // margin lever, not an acquisition lever: it doesn't require a new client
      // or extra calendar time, only better upsell/combo positioning at checkout.
      const ATTACH_MIN_BOOKINGS = 10;
      const ATTACH_RATE_THRESHOLD = 40; // percent

      const { data: attachRaw } = await supabase.rpc("get_attach_rate", {
        p_tenant_id: tenantId,
      });
      const attachRows = attachRaw as unknown as AttachRateRow[] | null;

      if (attachRows && attachRows.length > 0) {
        const a = attachRows[0];
        const totalBookings = Number(a.total_bookings ?? 0);
        const multiServiceBookings = Number(a.multi_service_bookings ?? 0);
        const attachRatePct = Number(a.attach_rate_pct ?? 0);
        const avgServicesPerBooking = Number(a.avg_services_per_booking ?? 0);

        if (totalBookings >= ATTACH_MIN_BOOKINGS) {
          if (attachRatePct < ATTACH_RATE_THRESHOLD) {
            const singleServiceCount = totalBookings - multiServiceBookings;
            const mostSolo = [...profile.soloCounts.entries()].sort((a, b) => b[1] - a[1])[0];
            const soloPartner = mostSolo ? profile.bestPartner.get(mostSolo[0]) : undefined;
            const specificStep = mostSolo && soloPartner
              ? `${mostSolo[0]} is the service most often booked on its own (${plural(mostSolo[1], "time")}). ` +
                `When clients do add to it, they most often choose ${soloPartner.name}, so offer that when you confirm each ${mostSolo[0]} ${apptWord}.`
              : mostSolo
                ? `${mostSolo[0]} is the service most often booked on its own (${plural(mostSolo[1], "time")}), so it is the best place to start offering a second service.`
                : `Offer a relevant second service when you confirm each ${apptWord}.`;
            push({
              id: "single_service_attach_rate",
              type: "growth",
              priority: "info",
              title: "Most Clients Leave With Just One Service",
              message:
                `Only ${attachRatePct}% of your bookings include a second service, averaging ${avgServicesPerBooking} services per visit. ` +
                `${singleServiceCount} of your last ${totalBookings} bookings were single-service. ` +
                `These clients have already booked ${isMobile ? "and you are already travelling to them" : "and are already in the chair"}, so adding a relevant service earns extra revenue without finding a new client. ` +
                specificStep,
              actionLabel: "View Services",
              actionView: "Services",
            });
          } else if (attachRatePct >= 65) {
            push({
              id: "strong_attach_rate",
              type: "growth",
              priority: "info",
              title: "Strong Multi-Service Attach Rate",
              message:
                `${attachRatePct}% of your bookings include more than one service, averaging ${avgServicesPerBooking} services per visit. ` +
                (profile.topPair
                  ? `${profile.topPair.a} with ${profile.topPair.b} is your most common pairing (${plural(profile.topPair.count, "booking")}). Keep featuring it to maintain this as you grow.`
                  : `Your combo/add-on positioning is working well. Keep featuring these pairings to maintain it as you grow.`),
              actionLabel: "View Services",
              actionView: "Services",
            });
          }
        }
      }

      // -- 21. Analytics tips (Analytics tab, Professional) ----------------------
      // Built from the same model as the Analytics charts over the last 90 days,
      // so the numbers match the tab when "90 days" is selected. Only when the
      // business has Analytics: the booking-link stats call is refused otherwise.
      try {
        const todayKey = format(today, "yyyy-MM-dd");
        const window90 = periodWindow("90d", todayKey);
        const inputs = await fetchAnalyticsInputs(tenantId, window90, { includeVisits: true });
        if (inputs.visits) {
          const model = buildAnalyticsModel(inputs, window90, todayKey);
          buildAnalyticsInsights(model, { periodLabel: "the last 90 days", isMobile })
            .forEach(({ section: _section, ...insight }) => push(insight));
        }
      } catch {
        // Analytics tips are optional; the rest of Nexty still shows.
      }

      // Sort: critical -> important -> info
      const priorityMap: Record<InsightPriority, number> = {
        critical: 0,
        important: 1,
        info: 2,
      };
      return insights.sort((a, b) => priorityMap[a.priority] - priorityMap[b.priority]);
    },
    staleTime: 5 * 60 * 1000,
  });
}
