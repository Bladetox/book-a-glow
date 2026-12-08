/**
 * Ad screen harness (marketing only, never part of the app build).
 *
 * Renders the REAL Analytics tab components (KpiRow, TimeSection, NextySectionCard,
 * AdminMobileNav) at phone width with fictional SAMPLE data, so the ad can show the
 * product exactly as it looks, without logging in to a real business account.
 *
 * capture.mjs copies this file into a checkout of `main` (src/__ad_harness.tsx) next to
 * ad-harness.html, starts Vite there and screenshots the parts the film needs.
 * Nothing here touches booking, payments, auth or tenant data.
 */
import { createRoot } from "react-dom/client";
import { Menu, Bell } from "lucide-react";
import "./index.css";
import "@/styles/admin-glass.css";
import { KpiRow, TimeSection } from "@/components/admin/analytics/Sections";
import { NextySectionCard } from "@/components/admin/analytics/NextyCard";
import AdminMobileNav from "@/components/admin/AdminMobileNav";
import { PERIOD_OPTIONS } from "@/lib/analytics/period";
import { SECTION_TITLES } from "@/lib/analytics/sections";
import type { AnalyticsInsight } from "@/lib/analytics/insights";

// ── Fictional sample data (labelled "Sample data" in the film) ─────────────────
const wave = (n: number, base: number, amp: number, seed: number) =>
  Array.from({ length: n }, (_, i) => Math.round(base + amp * Math.sin(i * 0.9 + seed) + amp * 0.4 * Math.sin(i * 2.3 + seed * 2)));

const BLOCKS = ["08–10", "10–12", "12–14", "14–16", "16–18"];
const WEEKDAYS = [1, 2, 3, 4, 5, 6]; // Mon–Sat open, Sun closed (Monday first, as in the app)
// how full each two-hour block was (fictional): busy Saturday mornings and Friday afternoons, a quiet Tuesday afternoon
const FULL: Record<number, number[]> = {
  1: [0.42, 0.55, 0.48, 0.36, 0.58],
  2: [0.47, 0.62, 0.41, 0.10, 0.52],
  3: [0.51, 0.66, 0.57, 0.44, 0.61],
  4: [0.56, 0.71, 0.62, 0.53, 0.74],
  5: [0.61, 0.78, 0.69, 0.86, 0.91],
  6: [0.89, 0.95, 0.83, 0.72, 0.6],
};
const cells = WEEKDAYS.flatMap((weekday) =>
  BLOCKS.map((block, i) => {
    const openMinutes = 5 * 120; // 30 days: about five of each weekday
    const pct = FULL[weekday][i];
    return { weekday, block, openMinutes, bookedMinutes: Math.round(pct * openMinutes), pct };
  }),
);

const fill = Array.from({ length: 30 }, (_, i) => ({
  label: `${(i % 30) + 1} Nov`,
  value: [0, 6].includes((i + 3) % 7) ? null : 0.48 + 0.22 * Math.sin(i * 0.8) + ((i + 3) % 7 === 5 ? 0.18 : 0),
}));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const model: any = {
  kpis: {
    collected: { value: 18460, change: 4, spark: wave(12, 600, 120, 1) },
    completed: { value: 52, change: -3, spark: wave(12, 4, 1, 2) },
    perHour: { value: 386, change: 2 },
    fill: { value: 0.64, previous: 0.63, change: 1, spark: wave(12, 60, 9, 3) },
    rebook: { value: 0.41, change: -2 },
    conversion: { value: 0.18, change: 0, spark: wave(12, 18, 3, 4) },
  },
  time: {
    hasAvailability: true,
    fill,
    busy: { weekdays: WEEKDAYS, blocks: BLOCKS, cells },
    weekdays: [
      { label: "Mon", bookedHours: 24, openHours: 50 },
      { label: "Tue", bookedHours: 19, openHours: 50 },
      { label: "Wed", bookedHours: 28, openHours: 50 },
      { label: "Thu", bookedHours: 32, openHours: 50 },
      { label: "Fri", bookedHours: 38, openHours: 50 },
      { label: "Sat", bookedHours: 41, openHours: 50 },
    ],
    leadTime: [
      { label: "Same day", count: 6 },
      { label: "1–2 days", count: 11 },
      { label: "3–7 days", count: 17 },
      { label: "1–2 weeks", count: 12 },
      { label: "2+ weeks", count: 6 },
    ],
    services: [
      { name: "Service A", perHour: 450, bookings: 14 },
      { name: "Service B", perHour: 380, bookings: 21 },
      { name: "Service C", perHour: 320, bookings: 17 },
    ],
  },
};

// The "open hours that rarely get booked" tip, worded exactly as src/lib/analytics/insights.ts words it
// (analytics_dead_hours) for this sample data: Tue 14–16, 10 open hours, 10% booked, 64% overall, last 30 days.
const periodLabel = PERIOD_OPTIONS.find((o) => o.value === "30d")?.label ?? "30 days";
const when = `the last ${periodLabel}`;
const tip: AnalyticsInsight = {
  id: "analytics_dead_hours",
  type: "capacity",
  section: "time",
  priority: "info",
  title: "Tue 14–16 Rarely Gets Booked",
  message:
    `You were open for 10 hours in the Tue 14–16 block in ${when}, and only 10% of it was booked, against 64% overall. ` +
    `Either close it and move those hours to a busier time, or offer a small discount for that block only.`,
  actionLabel: "Change Hours",
  actionView: "Availability",
} as AnalyticsInsight;

const noop = () => {};
const sections = ["money", "time", "clients", "lost", "services", "visits"] as const;

const Screen = () => (
  <div className="admin-app bg-black text-white" style={{ width: 390 }} data-admin-viewport="compact">
    {/* top bar, as AdminShell draws it at phone width (the bell is drawn without its live data hook) */}
    <header id="ad-header" className="border-b border-black bg-black flex items-center justify-between px-4" style={{ height: "4rem" }}>
      <div className="flex items-center gap-3 min-w-0">
        <span className="min-h-11 min-w-11 flex items-center justify-center -ml-2 text-white/40"><Menu className="w-5 h-5" /></span>
        <h1 className="text-sm font-semibold tracking-tight text-white/90 truncate">Analytics</h1>
      </div>
      <div className="flex items-center gap-3">
        <span className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-semibold" style={{ background: "rgba(200,164,107,0.18)", color: "#F5CD8B" }}>YS</span>
        <span className="min-h-11 min-w-11 flex items-center justify-center text-white/50"><Bell className="w-5 h-5" /></span>
      </div>
    </header>

    <div id="ad-content" className="p-4">
      <div className="flex flex-col gap-6 pb-10">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {PERIOD_OPTIONS.map((o) => (
              <span key={o.value} className={`min-h-9 inline-flex items-center rounded-full px-3.5 text-xs font-semibold ${o.value === "30d" ? "nexty-filter-pill--active text-[#F5CD8B]" : "nexty-pill text-white/60"}`}>{o.label}</span>
            ))}
            <span className="text-[11px] text-white/35 ml-1">compared with the {PERIOD_OPTIONS.find((o) => o.value === "30d")?.compareLabel}</span>
          </div>
          <nav className="flex gap-1.5 overflow-hidden -mx-1 px-1">
            {sections.map((id) => (
              <span key={id} className="shrink-0 min-h-8 inline-flex items-center rounded-full px-3 text-[11px] font-medium text-white/50 border border-white/[0.08]">{SECTION_TITLES[id]}</span>
            ))}
          </nav>
        </div>
        <div id="ad-kpis"><KpiRow model={model} /></div>
        <div id="ad-time"><TimeSection model={model} nexty={<div id="ad-nexty"><NextySectionCard insight={tip} onNavigate={noop} /></div>} onNavigate={noop} /></div>
      </div>
    </div>

    <div id="ad-nav"><AdminMobileNav activeView="Analytics" onSelect={noop} /></div>
  </div>
);

createRoot(document.getElementById("root")!).render(<Screen />);
