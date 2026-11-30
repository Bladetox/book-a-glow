/**
 * The Analytics tab's sections. Each chart is a question with a one-line
 * answer computed from the same model Nexty uses.
 */
import { useState, type ReactNode } from "react";
import { Check, Copy, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { MIN_REBOOK_SAMPLE, type AnalyticsModel } from "@/lib/analytics/model";
import { REBOOK_WINDOW_DAYS, WEEKDAY_LABELS } from "@/lib/analytics/metrics";
import { bucketKey, bucketKeys, bucketLabel } from "@/lib/analytics/period";
import { ChartCard, Legend, Meter, MeterList, SplitBar, StatTile, type Definition } from "./ChartKit";
import { VIZ } from "./viz";
import { SECTION_TITLES, type SectionId } from "./sectionIds";
import { AreaTrend, Columns, Dumbbell, Funnel, Heatmap, RankedBars, TrendLine } from "./Charts";
import { changeLabel, hours, pct, plural, rand, randShort } from "./format";



export const SectionShell = ({
  id,
  subtitle,
  nexty,
  children,
}: {
  id: SectionId;
  subtitle: string;
  nexty?: ReactNode;
  children: ReactNode;
}) => (
  <section id={`analytics-${id}`} className="scroll-mt-4 flex flex-col gap-3" aria-labelledby={`analytics-${id}-title`}>
    <div>
      <h3 id={`analytics-${id}-title`} className="text-base font-bold text-white/90">{SECTION_TITLES[id]}</h3>
      <p className="text-xs text-white/40 mt-0.5">{subtitle}</p>
    </div>
    {nexty}
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">{children}</div>
  </section>
);

const D = {
  collected: {
    title: "Money collected",
    explain: "Payments received in the period, compared with the period before it.",
    calculationNote: "Completed payment receipts by the date they were received. Same figure as the Dashboard's collections.",
  },
  paid: {
    title: "Paid vs still owed",
    explain: "For appointments up to today, how much of the booked value has been paid.",
    calculationNote: "Booked value of appointments that are not cancelled or no-shows, dated up to today. 'Owed' is the outstanding balance on those that are not marked fully paid.",
  },
  split: {
    title: "Services vs call-out fees",
    explain: "How much of your booked value is for the services themselves and how much is travel fees.",
  },
  fill: {
    title: "Fill rate",
    explain: "How much of the time you opened for bookings was actually booked.",
    calculationNote: "Booked appointment minutes divided by the open minutes in Availability. No-shows count because they reserved the time; cancellations do not.",
    benchmark: "Above 70% means you could open more hours or raise prices at busy times.",
  },
  busy: {
    title: "Busy times",
    explain: "How full each two-hour block was, by weekday, across the period. Empty grey cells were closed.",
  },
  weekdays: {
    title: "Open vs booked hours",
    explain: "For each day you were open, how many hours were booked out of the hours you made available.",
  },
  leadTime: {
    title: "Booking lead time",
    explain: "How long before the appointment clients made the booking.",
    calculationNote: "Time between the booking being created and the appointment start. Cancelled and no-show bookings are left out.",
  },
  perHour: {
    title: "Earnings per hour by service",
    explain: "The booked price of each service divided by its appointment time.",
    calculationNote: "Price × quantity ÷ duration × 60, for bookings that are not cancelled or no-shows.",
  },
  newReturning: {
    title: "New vs returning clients",
    explain: "Each client counted once per bar: new if their first booking ever falls in that bar, otherwise returning.",
  },
  rebook: {
    title: "Rebooking rate",
    explain: `Of clients whose first visit was in this period, the share who booked again within ${REBOOK_WINDOW_DAYS / 7} weeks.`,
    calculationNote: `Only clients whose first completed visit was at least ${REBOOK_WINDOW_DAYS / 7} weeks ago are counted, so newer clients don't pull the rate down unfairly.`,
  },
  gaps: {
    title: "Time between visits",
    explain: "For return visits in this period, how long it had been since that client's previous visit.",
  },
  top: {
    title: "Top-client share",
    explain: "How much of your booked value came from your five biggest clients in this period.",
    benchmark: "Above 40% means a few clients carry the business; losing one would hurt.",
  },
  lost: {
    title: "Cancellations and no-shows",
    explain: "Bookings that were cancelled or where the client didn't arrive, and the value of those bookings.",
  },
  late: {
    title: "Last-minute cancellations",
    explain: "Cancellations made less than 24 hours before the appointment.",
    calculationNote: "Only cancellations with a recorded cancellation time are counted.",
  },
  sells: {
    title: "What sells",
    explain: "Bookings and booked value per service. A booking with several services counts for each.",
  },
  picked: {
    title: "Picked vs booked",
    explain: "How many visits to your booking link chose each service, and how many of those went on to book it.",
  },
  multi: {
    title: "More than one service",
    explain: "The share of bookings with two or more different services.",
  },
  visits: {
    title: "Booking-link visits",
    explain: "How many people opened your booking link. Each browser tab counts once; your own visits while signed in are not counted.",
    calculationNote: "Anonymous: no names, contact details or IP addresses are recorded.",
  },
  funnel: {
    title: "Booking steps",
    explain: "Of the people who opened your link, how many reached each step of booking.",
  },
  sources: {
    title: "Where visitors come from",
    explain: "Taken from your tracked links (?src=…) first, then from the website that sent the visitor. Instagram and WhatsApp often hide this, so use tracked links.",
  },
  travel: {
    title: "Call-out fees vs fuel",
    explain: "Travel fees charged on call-out bookings compared with fuel you logged.",
  },
} satisfies Record<string, Definition>;

// ── KPI row ──────────────────────────────────────────────────────────────────
export const KpiRow = ({ model }: { model: AnalyticsModel }) => {
  const k = model.kpis;
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
      <StatTile label="Collected" value={rand(k.collected.value)} change={k.collected.change} spark={k.collected.spark} />
      <StatTile label="Completed" value={String(k.completed.value ?? 0)} change={k.completed.change} spark={k.completed.spark} sub="appointments" />
      <StatTile label="Per hour" value={k.perHour.value === null ? "–" : `${rand(k.perHour.value)}/h`} change={k.perHour.change} />
      <StatTile label="Fill rate" value={pct(k.fill.value)} change={k.fill.change} changeUnit="pts" spark={k.fill.spark} sub="No open hours set" />
      <StatTile label="Rebooked" value={pct(k.rebook.value)} change={k.rebook.change} changeUnit="pts" sub={`Within ${REBOOK_WINDOW_DAYS / 7} weeks`} />
      <StatTile label="Visits → booked" value={pct(k.conversion.value)} change={k.conversion.change} changeUnit="pts" spark={k.conversion.spark} sub="Booking-link tracking" />
    </div>
  );
};

// ── Money ────────────────────────────────────────────────────────────────────
export const MoneySection = ({ model, nexty }: { model: AnalyticsModel; nexty?: ReactNode }) => {
  const { revenueTrend, payment, split, avgValue } = model.money;
  const total = model.kpis.collected;
  const hasMoney = revenueTrend.some((r) => r.current > 0 || (r.previous ?? 0) > 0);
  const change = changeLabel(total.change, "pct");
  return (
    <SectionShell id="money" subtitle="Money in, money owed and where it comes from." nexty={nexty}>
      <ChartCard
        question="Is money coming in faster?"
        answer={<>{rand(total.value)} collected{change ? <>, <strong className="text-white/80">{change}</strong> on the previous period</> : ""}.</>}
        definition={D.collected}
        empty={!hasMoney}
        emptyText="No payments recorded in this period yet."
        legend={<Legend items={[{ label: "This period", color: VIZ.series1 }, { label: "Previous period", color: VIZ.previous, dashed: true }]} />}
        className="lg:col-span-2"
      >
        <TrendLine data={revenueTrend} format={rand} axisFormat={randShort} />
      </ChartCard>

      <ChartCard
        question="How much of what you booked has been paid?"
        answer={payment.owed > 0 ? <>{rand(payment.owed)} is still owed on appointments up to today.</> : "Everything booked up to today is paid."}
        definition={D.paid}
        empty={payment.booked <= 0}
      >
        <Meter ratio={payment.paidShare} label="Share of booked value paid" detail={`${rand(payment.booked - payment.owed)} of ${rand(payment.booked)} paid`} />
      </ChartCard>

      <StatTile
        label="Average booking value"
        value={rand(avgValue.value)}
        change={avgValue.change}
        spark={avgValue.spark}
        sub="Bookings not cancelled"
      />

      {split.callOutFees > 0 && (
        <ChartCard
          question="Where does the money come from?"
          answer={<>{pct(split.callOutFees / Math.max(1, split.total))} of booked value is call-out fees.</>}
          definition={D.split}
        >
          <SplitBar parts={[
            { label: "Services", value: split.services, color: VIZ.series1, figure: rand(split.services) },
            { label: "Call-out fees", value: split.callOutFees, color: VIZ.series2, figure: rand(split.callOutFees) },
          ]} />
        </ChartCard>
      )}
    </SectionShell>
  );
};

// ── Time ─────────────────────────────────────────────────────────────────────
const LEAD_SHORT: Record<string, string> = {
  "Within a day": "<1 day", "1–3 days": "1–3 d", "3–7 days": "3–7 d", "1–2 weeks": "1–2 wk", "2+ weeks": "2+ wk",
};

export const TimeSection = ({ model, nexty, onNavigate }: { model: AnalyticsModel; nexty?: ReactNode; onNavigate?: (view: string) => void }) => {
  const t = model.time;
  const fillData = t.fill.map((r) => ({ label: r.label, value: r.value === null ? null : Math.round(r.value * 100) }));
  const busyCells = t.busy.cells.filter((c) => c.pct !== null);
  const busiest = [...busyCells].sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0))[0];
  const quietest = [...busyCells].sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0))[0];
  const leadTotal = t.leadTime.reduce((s, r) => s + r.count, 0);
  const leadTop = [...t.leadTime].sort((a, b) => b.count - a.count)[0];
  const topRate = t.services[0];
  const noAvailability = !t.hasAvailability;
  const setHours = onNavigate ? (
    <button type="button" onClick={() => onNavigate("Availability")} className="mt-1 inline-flex items-center gap-1 text-xs text-[#F5CD8B] hover:underline">
      Set your open hours <ArrowRight className="w-3 h-3" aria-hidden="true" />
    </button>
  ) : null;

  return (
    <SectionShell id="time" subtitle="How you use the hours you open." nexty={nexty}>
      <ChartCard
        question="How full is your diary?"
        answer={model.kpis.fill.value !== null ? <>{pct(model.kpis.fill.value)} of your open time was booked.</> : undefined}
        definition={D.fill}
        empty={noAvailability || fillData.every((d) => d.value === null)}
        emptyText="Add your open hours in Availability to see how full you are."
      >
        <AreaTrend id="fill" data={fillData} name="Fill rate" format={(v) => `${v}%`} axisFormat={(v) => `${v}%`} max={100} />
      </ChartCard>

      <ChartCard
        question="When are you busiest?"
        answer={busiest && quietest && busiest !== quietest
          ? <>{WEEKDAY_LABELS[busiest.weekday]} {busiest.block} is {pct(Math.min(1, busiest.pct ?? 0))} full; {WEEKDAY_LABELS[quietest.weekday]} {quietest.block} is {pct(quietest.pct)}.</>
          : undefined}
        definition={D.busy}
        empty={t.busy.cells.length === 0}
        emptyText="Add your open hours in Availability to see your busy times."
      >
        <Heatmap
          rows={t.busy.weekdays.map((d) => ({ key: d, label: WEEKDAY_LABELS[d] }))}
          columns={t.busy.blocks}
          cell={(day, block) => {
            const c = t.busy.cells.find((x) => x.weekday === day && x.block === block);
            if (!c || c.openMinutes <= 0) return null;
            return { pct: c.pct, detail: `${pct(Math.min(1, c.pct ?? 0))} full (${hours(Math.round(c.bookedMinutes / 6) / 10)} of ${hours(Math.round(c.openMinutes / 6) / 10)})` };
          }}
        />
        {noAvailability && setHours}
      </ChartCard>

      <ChartCard
        question="Which days fill up?"
        answer={(() => {
          const best = [...t.weekdays].sort((a, b) => b.bookedHours / b.openHours - a.bookedHours / a.openHours)[0];
          return best ? <>{best.label} is your fullest day at {pct(best.bookedHours / best.openHours)}.</> : undefined;
        })()}
        definition={D.weekdays}
        empty={t.weekdays.length === 0}
        emptyText="Add your open hours in Availability to compare days."
      >
        <MeterList rows={t.weekdays.map((w) => ({
          label: w.label,
          ratio: w.openHours > 0 ? w.bookedHours / w.openHours : null,
          figure: `${w.bookedHours} of ${w.openHours} h`,
        }))} />
      </ChartCard>

      <ChartCard
        question="How far ahead do clients book?"
        answer={leadTop && leadTotal > 0 ? <>Most bookings ({pct(leadTop.count / leadTotal)}) are made {leadTop.label.toLowerCase()} ahead.</> : undefined}
        definition={D.leadTime}
        empty={leadTotal < 5}
      >
        <Columns
          data={t.leadTime.map((r) => ({ label: LEAD_SHORT[r.label] ?? r.label, count: r.count }))}
          series={[{ key: "count", name: "Bookings", color: VIZ.series1 }]}
          format={(v) => plural(v, "booking")}
        />
      </ChartCard>

      <ChartCard
        question="Which services earn the most per hour?"
        answer={topRate ? <>{topRate.name} earns {rand(topRate.perHour)} an hour.</> : undefined}
        definition={D.perHour}
        empty={t.services.length === 0}
        className="lg:col-span-2"
      >
        <RankedBars rows={t.services.slice(0, 8).map((s) => ({
          label: s.name,
          value: s.perHour ?? 0,
          figure: `${rand(s.perHour)}/h`,
          sub: plural(s.bookings, "booking"),
        }))} />
      </ChartCard>
    </SectionShell>
  );
};

// ── Clients ──────────────────────────────────────────────────────────────────
export const ClientsSection = ({ model, nexty, onNavigate }: { model: AnalyticsModel; nexty?: ReactNode; onNavigate?: (view: string) => void }) => {
  const c = model.clients;
  const totals = c.newVsReturning.reduce((s, r) => ({ n: s.n + r.newClients, r: s.r + r.returning }), { n: 0, r: 0 });
  const gapTotal = c.gaps.reduce((s, r) => s + r.count, 0);
  const gapTop = [...c.gaps].sort((a, b) => b.count - a.count)[0];
  const weeks = REBOOK_WINDOW_DAYS / 7;
  return (
    <SectionShell id="clients" subtitle="Who's new, who comes back and how often." nexty={nexty}>
      <ChartCard
        question="New or returning?"
        answer={<>{plural(totals.n, "new client")} booked for the first time in this period.</>}
        definition={D.newReturning}
        empty={totals.n + totals.r === 0}
        legend={<Legend items={[{ label: "New", color: VIZ.series1 }, { label: "Returning", color: VIZ.series2 }]} />}
      >
        <Columns
          data={c.newVsReturning.map((r) => ({ label: r.label, newClients: r.newClients, returning: r.returning }))}
          series={[{ key: "newClients", name: "New", color: VIZ.series1 }, { key: "returning", name: "Returning", color: VIZ.series2 }]}
          stacked
          format={(v) => plural(v, "client")}
        />
      </ChartCard>

      <ChartCard
        question={`Do first-timers come back within ${weeks} weeks?`}
        answer={c.rebooking.rate !== null
          ? <>{c.rebooking.returned} of {plural(c.rebooking.eligible, "first-time client")} booked again within {weeks} weeks.{c.rebooking.notYetDue > 0 ? ` ${c.rebooking.notYetDue} more are still inside their ${weeks} weeks.` : ""}</>
          : undefined}
        definition={D.rebook}
        empty={c.rebooking.eligible < MIN_REBOOK_SAMPLE}
        emptyText={c.rebooking.notYetDue > 0
          ? `${plural(c.rebooking.notYetDue, "first-time client")} in this period ${c.rebooking.notYetDue === 1 ? "is" : "are"} still inside the ${weeks}-week window. Try a longer period.`
          : "Not enough first-time clients in this period yet. Try a longer period."}
      >
        <Meter ratio={c.rebooking.rate} label="Rebooking rate" detail={`${c.rebooking.returned} of ${c.rebooking.eligible} came back`} />
      </ChartCard>

      <ChartCard
        question="How long until clients come back?"
        answer={gapTop && gapTotal > 0 ? <>Most return visits ({pct(gapTop.count / gapTotal)}) came after {gapTop.label.replace("wks", "weeks").toLowerCase()}.</> : undefined}
        definition={D.gaps}
        empty={gapTotal < 3}
      >
        <Columns
          data={c.gaps.map((g) => ({ label: g.label.replace("Under 2 wks", "<2").replace(" wks", ""), count: g.count }))}
          series={[{ key: "count", name: "Return visits", color: VIZ.series1 }]}
          format={(v) => plural(v, "visit")}
        />
        <p className="text-[10px] text-white/35 text-center mt-1">Weeks since the previous visit</p>
      </ChartCard>

      <ChartCard
        question="How much rides on your top 5 clients?"
        answer={c.top.share !== null ? <>Your top {c.top.topCount} clients brought in {pct(c.top.share)} of booked value.</> : undefined}
        definition={D.top}
        empty={c.top.share === null}
      >
        <Meter ratio={c.top.share} label="Top-client share" detail={`of ${rand(c.top.total)}`} />
        {onNavigate && (
          <button type="button" onClick={() => onNavigate("Client Management")} className="mt-3 inline-flex items-center gap-1 text-xs text-[#F5CD8B] hover:underline">
            See your clients <ArrowRight className="w-3 h-3" aria-hidden="true" />
          </button>
        )}
      </ChartCard>
    </SectionShell>
  );
};

// ── Money lost ───────────────────────────────────────────────────────────────
export const LostSection = ({ model, nexty }: { model: AnalyticsModel; nexty?: ReactNode }) => {
  const s = model.lost.summary;
  const any = s.cancelled + s.noShows > 0;
  return (
    <SectionShell id="lost" subtitle="Cancellations and no-shows, and what they cost." nexty={nexty}>
      <ChartCard
        question="How much did cancellations and no-shows cost?"
        answer={any
          ? <>{rand(s.lostValue)} in bookings lost to {plural(s.cancelled, "cancellation")} and {plural(s.noShows, "no-show")}.</>
          : "No cancellations or no-shows in this period."}
        definition={D.lost}
        empty={!any}
        emptyText="No cancellations or no-shows in this period."
        legend={<Legend items={[{ label: "Cancelled", color: VIZ.series1 }, { label: "No-show", color: VIZ.series2 }]} />}
      >
        <Columns
          data={model.lost.series.map((r) => ({ label: r.label, cancelled: r.cancelled, noShows: r.noShows }))}
          series={[{ key: "cancelled", name: "Cancelled", color: VIZ.series1 }, { key: "noShows", name: "No-show", color: VIZ.series2 }]}
          stacked
          format={(v) => String(v)}
        />
        <div className="grid grid-cols-2 gap-3 mt-3 text-xs">
          <div className="rounded-xl nexty-inset p-3">
            <p className="text-white/45">Cancellation rate</p>
            <p className="text-lg font-bold text-white/90">{pct(s.cancellationRate)}</p>
          </div>
          <div className="rounded-xl nexty-inset p-3">
            <p className="text-white/45">No-show rate</p>
            <p className="text-lg font-bold text-white/90">{pct(s.noShowRate)}</p>
          </div>
        </div>
      </ChartCard>

      <ChartCard
        question="How many cancel at the last minute?"
        answer={s.lateShare !== null ? <>{s.lateCancellations} of {plural(s.cancelled, "cancellation")} came less than 24 hours before the appointment.</> : undefined}
        definition={D.late}
        empty={s.lateShare === null}
        emptyText="No cancellations with a recorded time in this period."
      >
        <Meter ratio={s.lateShare} label="Share of cancellations made under 24 hours ahead" detail="under 24 hours' notice" />
      </ChartCard>
    </SectionShell>
  );
};

// ── Services ─────────────────────────────────────────────────────────────────
export const ServicesSection = ({ model, nexty }: { model: AnalyticsModel; nexty?: ReactNode }) => {
  const sv = model.services;
  const top = sv.performance[0];
  const leaky = [...sv.pickedVsBooked].filter((r) => r.picked >= 3).sort((a, b) => a.booked / a.picked - b.booked / b.picked)[0];
  return (
    <SectionShell id="services" subtitle="What clients book, and what they look at but don't." nexty={nexty}>
      <ChartCard
        question="What sells?"
        answer={top ? <>{top.name} is your most-booked service ({plural(top.bookings, "booking")}).</> : undefined}
        definition={D.sells}
        empty={sv.performance.length === 0}
      >
        <RankedBars rows={sv.performance.slice(0, 8).map((s) => ({
          label: s.name,
          value: s.bookings,
          figure: plural(s.bookings, "booking"),
          sub: rand(s.revenue),
        }))} />
      </ChartCard>

      <ChartCard
        question="What do people pick but not book?"
        answer={leaky ? <>{leaky.name}: {leaky.booked} of {leaky.picked} visitors who picked it booked.</> : undefined}
        definition={D.picked}
        empty={sv.pickedVsBooked.length === 0}
        emptyText="Shows once people start visiting your booking link."
        legend={<Legend items={[{ label: "Picked (ring)", color: VIZ.series1 }, { label: "Booked (dot)", color: VIZ.series1 }]} />}
      >
        <Dumbbell rows={sv.pickedVsBooked.map((r) => ({ label: r.name, a: r.picked, b: r.booked }))} aLabel="picked" bLabel="booked" />
      </ChartCard>

      <ChartCard
        question="How often do clients book more than one service?"
        answer={sv.multi.share !== null ? <>{sv.multi.multi} of {plural(sv.multi.total, "booking")} had two or more services.</> : undefined}
        definition={D.multi}
        empty={sv.multi.total === 0}
      >
        <Meter ratio={sv.multi.share} label="Bookings with more than one service" detail="of bookings" />
      </ChartCard>
    </SectionShell>
  );
};

// ── Booking link ─────────────────────────────────────────────────────────────
const TRACKED_LINKS = [
  { src: "instagram", label: "Instagram bio" },
  { src: "whatsapp", label: "WhatsApp" },
  { src: "facebook", label: "Facebook" },
  { src: "google", label: "Google profile" },
  { src: "tiktok", label: "TikTok" },
  { src: "qr", label: "QR code / flyer" },
];

export const TrackedLinks = ({ baseUrl }: { baseUrl: string }) => {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (src: string) => {
    const url = `${baseUrl}/?src=${src}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(src);
      setTimeout(() => setCopied((c) => (c === src ? null : c)), 1800);
    } catch {
      toast.error("Couldn't copy. Copy this link instead: " + url);
    }
  };
  return (
    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      {TRACKED_LINKS.map((l) => (
        <li key={l.src}>
          <button
            type="button"
            onClick={() => void copy(l.src)}
            className="w-full min-h-11 flex items-center gap-2 rounded-xl nexty-pill px-3 py-2 text-left text-xs text-white/80"
          >
            {copied === l.src ? <Check className="w-3.5 h-3.5 text-[#53c556] shrink-0" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5 text-white/40 shrink-0" aria-hidden="true" />}
            <span className="font-medium">{l.label}</span>
            <span className="ml-auto text-white/35 truncate">?src={l.src}</span>
          </button>
        </li>
      ))}
    </ul>
  );
};

export const VisitsSection = ({ model, baseUrl, nexty }: { model: AnalyticsModel; baseUrl: string; nexty?: ReactNode }) => {
  const v = model.visits;
  const { current, bucket } = model.window;
  const byBucket = new Map<string, number>();
  (v?.daily ?? []).forEach((d) => {
    const key = bucketKey(d.day, bucket);
    byBucket.set(key, (byBucket.get(key) ?? 0) + d.visits);
  });
  const visitData = bucketKeys(current, bucket).map((key) => ({ label: bucketLabel(key, bucket), value: byBucket.get(key) ?? 0 }));
  const steps = v?.funnel ?? [];
  let worst: { label: string; drop: number } | null = null;
  for (let i = 1; i < steps.length; i++) {
    const prev = steps[i - 1].count;
    if (prev <= 0) continue;
    const drop = 1 - steps[i].count / prev;
    if (!worst || drop > worst.drop) worst = { label: `${steps[i - 1].label.toLowerCase()} → ${steps[i].label.toLowerCase()}`, drop };
  }
  const visitChange = v && v.previousVisits !== null ? changeLabel(v.previousVisits > 0 ? Math.round(((v.totalVisits - v.previousVisits) / v.previousVisits) * 100) : null, "pct") : null;
  const bestSource = (v?.sources ?? []).filter((s) => s.visits >= 5).sort((a, b) => b.bookings / b.visits - a.bookings / a.visits)[0];
  const noData = !v || v.totalVisits === 0;

  return (
    <SectionShell id="visits" subtitle="Who opens your booking link, where they come from and where they stop." nexty={nexty}>
      <ChartCard
        question="How many people opened your booking link?"
        answer={v ? <>{plural(v.totalVisits, "visit")}{visitChange ? <>, <strong className="text-white/80">{visitChange}</strong> on the previous period</> : ""}.</> : undefined}
        definition={D.visits}
        empty={noData}
        emptyText="Visits are counted from now on. Share your tracked links below to see where people come from."
      >
        <AreaTrend id="visits" data={visitData} name="Visits" format={(n) => plural(n, "visit")} axisFormat={(n) => String(n)} />
      </ChartCard>

      <ChartCard
        question="Where do people drop off?"
        answer={worst && worst.drop > 0 ? <>The biggest drop is {worst.label}: {pct(worst.drop)} leave there.</> : undefined}
        definition={D.funnel}
        empty={noData}
      >
        <Funnel steps={steps.map((s) => ({ label: s.label, count: s.count }))} />
      </ChartCard>

      <ChartCard
        question="Where do visitors come from?"
        answer={bestSource ? <>{bestSource.label} visitors book most often ({pct(bestSource.bookings / bestSource.visits)}).</> : undefined}
        definition={D.sources}
        empty={noData}
      >
        <RankedBars rows={(v?.sources ?? []).map((s) => ({
          label: s.label,
          value: s.visits,
          figure: plural(s.visits, "visit"),
          sub: `${s.bookings} booked (${pct(s.visits > 0 ? s.bookings / s.visits : null)})`,
        }))} />
      </ChartCard>

      <ChartCard
        question="Share links that tell you where clients came from"
        answer="Use a different link in each place. Tap to copy."
      >
        <TrackedLinks baseUrl={baseUrl} />
      </ChartCard>
    </SectionShell>
  );
};

// ── Travel ───────────────────────────────────────────────────────────────────
export const TravelSection = ({ model, nexty }: { model: AnalyticsModel; nexty?: ReactNode }) => {
  if (!model.travel) return null;
  const { summary, series } = model.travel;
  return (
    <SectionShell id="travel" subtitle="What call-outs earn against what you spend on fuel." nexty={nexty}>
      <ChartCard
        question="Do call-out fees cover your fuel?"
        answer={summary.fuel > 0
          ? <>{rand(summary.fees)} in call-out fees against {rand(summary.fuel)} of fuel logged.</>
          : <>{rand(summary.fees)} in call-out fees. Log fuel to compare.</>}
        definition={D.travel}
        legend={<Legend items={[{ label: "Call-out fees", color: VIZ.series1 }, { label: "Fuel", color: VIZ.series2 }]} />}
      >
        <Columns
          data={series.map((r) => ({ label: r.label, fees: r.fees, fuel: r.fuel }))}
          series={[{ key: "fees", name: "Call-out fees", color: VIZ.series1 }, { key: "fuel", name: "Fuel", color: VIZ.series2 }]}
          format={rand}
          axisFormat={randShort}
        />
      </ChartCard>
      <div className="grid grid-cols-2 gap-3 content-start">
        <StatTile label="Call-outs" value={String(summary.callouts)} sub="in this period" />
        <StatTile label="Km recorded" value={`${Math.round(summary.km)} km`} sub="on call-out bookings" />
        <StatTile label="Fee per km" value={summary.perKm === null ? "–" : `${rand(summary.perKm)}/km`} sub="call-out fees ÷ km" />
        <StatTile label="Fees after fuel" value={rand(summary.fees - summary.fuel)} sub="call-out fees − fuel" />
      </div>
    </SectionShell>
  );
};
