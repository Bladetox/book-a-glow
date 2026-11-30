/**
 * Shown when the business doesn't have Analytics (Starter, Flow, arrears).
 * Sample charts are static and clearly labelled; the only real numbers are the
 * two booking-link teaser counts.
 */
import { Lock, Sparkles } from "lucide-react";
import { useBookingPageTeaser } from "@/hooks/useAnalyticsData";
import { ChartCard, Legend, Meter, StatTile } from "./ChartKit";
import { VIZ } from "./viz";
import { Columns, Funnel, TrendLine } from "./Charts";
import { rand, randShort } from "./format";

const SAMPLE_TREND = ["1 Nov", "5 Nov", "9 Nov", "13 Nov", "17 Nov", "21 Nov", "25 Nov", "29 Nov"].map((label, i) => ({
  label,
  current: [1800, 2400, 2100, 3200, 2900, 3600, 3300, 4100][i],
  previous: [1500, 1900, 2200, 2000, 2600, 2500, 2800, 2700][i],
}));

const SAMPLE_FUNNEL = [
  { label: "Opened link", count: 120 },
  { label: "Chose service", count: 84 },
  { label: "Chose time", count: 51 },
  { label: "Entered details", count: 30 },
  { label: "Booked", count: 24 },
];

export const AnalyticsLockedPreview = ({ onNavigate }: { onNavigate?: (view: string) => void }) => {
  const teaser = useBookingPageTeaser(true);
  const visits = teaser.data?.visits ?? 0;
  const bookings = teaser.data?.bookings ?? 0;

  return (
    <div className="flex flex-col gap-5 max-w-6xl">
      <div className="rounded-2xl nexty-glass-strong p-5 sm:p-6 relative overflow-hidden">
        <div className="nexty-ambient" aria-hidden="true" />
        <div className="relative flex flex-col gap-3">
          <span className="inline-flex items-center gap-1.5 self-start rounded-full nexty-filter-pill--active px-2.5 py-1 text-[11px] font-semibold text-[#F5CD8B]">
            <Lock className="w-3 h-3" aria-hidden="true" /> Professional
          </span>
          <h3 className="text-lg font-bold text-white/95">See how your business is really doing</h3>
          <p className="text-sm text-white/55 max-w-xl">
            Analytics shows your money, busy times, returning clients, lost bookings and where your clients come from, with a tip from Nexty for each.
          </p>
          {teaser.isSuccess && (
            <p className="text-sm text-white/80">
              <strong className="text-white">{visits}</strong> {visits === 1 ? "person" : "people"} opened your booking link in the last 30 days
              {visits > 0 && <> and <strong className="text-white">{bookings}</strong> booked</>}.
              {visits > 0 ? " Upgrade to see where they came from and where the rest stopped." : " Visits are being counted from now on."}
            </p>
          )}
          <div>
            <button
              type="button"
              onClick={() => onNavigate?.("Settings")}
              className="mt-1 inline-flex min-h-11 items-center gap-2 rounded-xl nexty-action-btn px-4 py-2 text-sm font-semibold text-[#F5CD8B]"
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" /> Upgrade to Professional
            </button>
          </div>
        </div>
      </div>

      <div className="relative" aria-hidden="true">
        <p className="absolute top-2 right-3 z-10 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white/60">Sample data</p>
        <div className="flex flex-col gap-3 blur-[3px] opacity-70 pointer-events-none select-none">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <StatTile label="Collected" value={rand(24800)} change={12} spark={[3, 4, 3, 5, 6, 5, 7]} />
            <StatTile label="Fill rate" value="68%" change={6} changeUnit="pts" spark={[5, 6, 6, 7, 6, 7, 8]} />
            <StatTile label="Rebooked" value="54%" change={-3} changeUnit="pts" />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <ChartCard
              question="Is money coming in faster?"
              legend={<Legend items={[{ label: "This period", color: VIZ.series1 }, { label: "Previous period", color: VIZ.previous, dashed: true }]} />}
            >
              <TrendLine data={SAMPLE_TREND} format={rand} axisFormat={randShort} />
            </ChartCard>
            <ChartCard question="Where do people drop off?">
              <Funnel steps={SAMPLE_FUNNEL} />
            </ChartCard>
            <ChartCard question="New or returning?">
              <Columns
                data={["Jul", "Aug", "Sep", "Oct", "Nov"].map((label, i) => ({ label, n: [6, 8, 5, 9, 7][i], r: [14, 15, 18, 17, 21][i] }))}
                series={[{ key: "n", name: "New", color: VIZ.series1 }, { key: "r", name: "Returning", color: VIZ.series2 }]}
                stacked
                format={String}
              />
            </ChartCard>
            <ChartCard question="Do first-timers come back within 6 weeks?">
              <Meter ratio={0.54} label="Sample" detail="27 of 50 came back" />
            </ChartCard>
          </div>
        </div>
      </div>
    </div>
  );
};
