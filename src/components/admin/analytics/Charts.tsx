/**
 * Chart forms used by the Analytics tab. Line/area/column charts use recharts;
 * ranked bars, the heatmap, dumbbell and funnel are plain HTML so labels wrap
 * and stay readable at phone width.
 */
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { ChartTooltip } from "./ChartKit";
import { AXIS_TICK, VIZ } from "./viz";
import { pct } from "./format";

const tickInterval = (n: number) => (n <= 8 ? 0 : n <= 16 ? 1 : Math.ceil(n / 7) - 1);

// ── This period vs previous period ───────────────────────────────────────────
export const TrendLine = ({
  data,
  format,
  axisFormat,
}: {
  data: { label: string; current: number; previous: number | null }[];
  format: (v: number) => string;
  axisFormat: (v: number) => string;
}) => (
  <div className="h-52">
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 6, right: 6, bottom: 0, left: -6 }}>
        <CartesianGrid vertical={false} stroke={VIZ.grid} />
        <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: VIZ.axis }} interval={tickInterval(data.length)} minTickGap={8} />
        <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={52} tickFormatter={axisFormat} />
        <Tooltip
          cursor={{ stroke: "rgba(255,255,255,0.2)" }}
          content={<ChartTooltip format={(v) => format(v)} names={{ current: "This period", previous: "Previous period" }} />}
        />
        <Line type="monotone" dataKey="previous" stroke={VIZ.previous} strokeWidth={2} strokeDasharray="4 4" dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
        <Line type="monotone" dataKey="current" stroke={VIZ.series1} strokeWidth={2} dot={false} activeDot={{ r: 4, stroke: "#121212", strokeWidth: 2 }} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  </div>
);

// ── Single series over time ──────────────────────────────────────────────────
export const AreaTrend = ({
  data,
  name,
  format,
  axisFormat,
  max,
  id,
}: {
  data: { label: string; value: number | null }[];
  name: string;
  format: (v: number) => string;
  axisFormat: (v: number) => string;
  max?: number;
  id: string;
}) => (
  <div className="h-48">
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 6, right: 6, bottom: 0, left: -6 }}>
        <defs>
          <linearGradient id={`area-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={VIZ.series1} stopOpacity={0.35} />
            <stop offset="100%" stopColor={VIZ.series1} stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={VIZ.grid} />
        <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: VIZ.axis }} interval={tickInterval(data.length)} minTickGap={8} />
        <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={44} tickFormatter={axisFormat} domain={[0, max ?? "auto"]} allowDecimals={false} />
        <Tooltip cursor={{ stroke: "rgba(255,255,255,0.2)" }} content={<ChartTooltip format={(v) => format(v)} names={{ value: name }} />} />
        <Area type="monotone" dataKey="value" stroke={VIZ.series1} strokeWidth={2} fill={`url(#area-${id})`} connectNulls activeDot={{ r: 4 }} isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  </div>
);

// ── Columns (single, stacked or grouped) ─────────────────────────────────────
export const Columns = ({
  data,
  series,
  stacked = false,
  format,
  axisFormat,
  categoryKey = "label",
}: {
  data: Record<string, string | number>[];
  series: { key: string; name: string; color: string }[];
  stacked?: boolean;
  format: (v: number) => string;
  axisFormat?: (v: number) => string;
  categoryKey?: string;
}) => (
  <div className="h-48">
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 6, right: 6, bottom: 0, left: -6 }} barCategoryGap="18%" barGap={2}>
        <CartesianGrid vertical={false} stroke={VIZ.grid} />
        <XAxis dataKey={categoryKey} tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: VIZ.axis }} interval={tickInterval(data.length)} minTickGap={4} />
        <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={axisFormat ? 56 : 36} tickFormatter={axisFormat} allowDecimals={false} />
        <Tooltip
          cursor={{ fill: "rgba(255,255,255,0.04)" }}
          content={<ChartTooltip format={(v) => format(v)} names={Object.fromEntries(series.map((s) => [s.key, s.name]))} />}
        />
        {series.map((s, i) => (
          <Bar
            key={s.key}
            dataKey={s.key}
            name={s.name}
            fill={s.color}
            stackId={stacked ? "stack" : undefined}
            radius={!stacked || i === series.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
            stroke={stacked ? "#121212" : undefined}
            strokeWidth={stacked ? 1 : 0}
            maxBarSize={36}
            isAnimationActive={false}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  </div>
);

// ── Ranked horizontal bars ───────────────────────────────────────────────────
export const RankedBars = ({
  rows,
  max,
}: {
  rows: { label: string; value: number; figure: string; sub?: string }[];
  max?: number;
}) => {
  const top = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((row) => (
        <li key={row.label} title={`${row.label}: ${row.figure}${row.sub ? ` · ${row.sub}` : ""}`}>
          <div className="flex items-baseline justify-between gap-3 text-xs">
            <span className="text-white/75 truncate min-w-0">{row.label}</span>
            <span className="shrink-0 tabular-nums">
              <span className="text-white/90 font-semibold">{row.figure}</span>
              {row.sub && <span className="text-white/35 ml-1.5">{row.sub}</span>}
            </span>
          </div>
          <div className="mt-1 h-2 rounded-full overflow-hidden" style={{ background: VIZ.track }} aria-hidden="true">
            <div className="h-full rounded-full" style={{ width: `${Math.max(2, (row.value / top) * 100)}%`, background: VIZ.series1 }} />
          </div>
        </li>
      ))}
    </ul>
  );
};

// ── Weekday × time heatmap ───────────────────────────────────────────────────
export const Heatmap = ({
  rows,
  columns,
  cell,
}: {
  rows: { key: number; label: string }[];
  columns: string[];
  cell: (row: number, column: string) => { pct: number | null; detail: string } | null;
}) => (
  <div className="overflow-x-auto -mx-1 px-1">
    <table className="w-full border-separate" style={{ borderSpacing: 3 }}>
      <thead>
        <tr>
          <th className="w-9" />
          {columns.map((c) => (
            <th key={c} scope="col" className="text-[10px] font-medium text-white/40 pb-1 whitespace-nowrap">{c}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key}>
            <th scope="row" className="text-[11px] font-medium text-white/55 text-left pr-1">{r.label}</th>
            {columns.map((c) => {
              const v = cell(r.key, c);
              const ratio = v?.pct ?? null;
              return (
                <td
                  key={c}
                  title={v ? `${r.label} ${c}: ${v.detail}` : `${r.label} ${c}: closed`}
                  className="h-9 rounded-md text-center text-[10px] font-semibold tabular-nums"
                  style={{
                    background: ratio === null ? "rgba(255,255,255,0.025)" : VIZ.gold(0.12 + Math.min(1, ratio) * 0.88),
                    color: ratio !== null && ratio > 0.55 ? "#121212" : "rgba(255,255,255,0.75)",
                  }}
                >
                  {ratio === null ? "" : pct(Math.min(1, ratio))}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

// ── Dumbbell: two values per row on one scale ───────────────────────────────
export const Dumbbell = ({
  rows,
  aLabel,
  bLabel,
}: {
  rows: { label: string; a: number; b: number }[];
  aLabel: string;
  bLabel: string;
}) => {
  const max = Math.max(1, ...rows.map((r) => Math.max(r.a, r.b)));
  const x = (v: number) => `${(v / max) * 100}%`;
  return (
    <ul className="flex flex-col gap-3.5">
      {rows.map((row) => (
        <li key={row.label} title={`${row.label}: ${aLabel} ${row.a}, ${bLabel} ${row.b}`}>
          <div className="flex items-baseline justify-between gap-3 text-xs">
            <span className="text-white/75 truncate min-w-0">{row.label}</span>
            <span className="shrink-0 tabular-nums text-white/55">
              <span className="text-white/90 font-semibold">{row.b}</span> of {row.a} booked
            </span>
          </div>
          <div className="relative mt-2 h-3" aria-hidden="true">
            <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2" style={{ background: VIZ.track }} />
            <div
              className="absolute top-1/2 h-0.5 -translate-y-1/2"
              style={{ left: x(Math.min(row.a, row.b)), width: `calc(${x(Math.abs(row.a - row.b))})`, background: "rgba(201,139,58,0.45)" }}
            />
            <span className="absolute top-1/2 w-3 h-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2" style={{ left: x(row.a), borderColor: VIZ.series1, background: "#121212" }} />
            <span className="absolute top-1/2 w-3 h-3 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: x(row.b), background: VIZ.series1, boxShadow: "0 0 0 2px #121212" }} />
          </div>
        </li>
      ))}
    </ul>
  );
};

// ── Funnel: steps in order with the drop between them ───────────────────────
export const Funnel = ({ steps }: { steps: { label: string; count: number }[] }) => {
  const first = Math.max(1, steps[0]?.count ?? 1);
  return (
    <ol className="flex flex-col">
      {steps.map((step, i) => {
        const prev = i > 0 ? steps[i - 1].count : null;
        const drop = prev && prev > 0 ? 1 - step.count / prev : null;
        const share = step.count / first;
        return (
          <li key={step.label}>
            {drop !== null && drop > 0 && (
              <p className="text-[10px] text-[#f18a59]/90 py-1">↓ {pct(drop)} left here</p>
            )}
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className="text-white/75">{step.label}</span>
              <span className="tabular-nums">
                <span className="text-white/90 font-semibold">{step.count}</span>
                <span className="text-white/35 ml-1.5">{pct(share)}</span>
              </span>
            </div>
            <div className="mt-1 h-3 rounded-full overflow-hidden" style={{ background: VIZ.track }} aria-hidden="true">
              <div className="h-full rounded-full" style={{ width: `${Math.max(2, share * 100)}%`, background: VIZ.gold(0.4 + 0.6 * share) }} />
            </div>
          </li>
        );
      })}
    </ol>
  );
};
