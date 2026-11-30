/**
 * Building blocks for Analytics charts: card chrome, stat tiles, meters,
 * legends and tooltips. Colours live in ./viz.
 */
import { useState, type ReactNode } from "react";
import { BarChart3, Info, TrendingDown, TrendingUp, Minus } from "lucide-react";
import { AdminMetricExplanation } from "@/components/admin/AdminMetricExplanation";
import { changeLabel } from "./format";
import { VIZ } from "./viz";



// ── Card ─────────────────────────────────────────────────────────────────────
export interface Definition {
  title: string;
  explain: string;
  calculationNote?: string;
  benchmark?: string;
}

export const ChartCard = ({
  question,
  answer,
  definition,
  empty,
  emptyText = "Not enough data in this period yet.",
  legend,
  children,
  className = "",
}: {
  question: string;
  answer?: ReactNode;
  definition?: Definition;
  empty?: boolean;
  emptyText?: string;
  legend?: ReactNode;
  children: ReactNode;
  className?: string;
}) => {
  const [infoOpen, setInfoOpen] = useState(false);
  return (
    <section className={`rounded-2xl nexty-card p-4 sm:p-5 min-w-0 ${className}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-sm font-semibold text-white/90 leading-snug">{question}</h4>
          {answer && !empty && <p className="text-xs text-white/55 mt-1 leading-relaxed">{answer}</p>}
        </div>
        {definition && (
          <button
            type="button"
            onClick={() => setInfoOpen(true)}
            aria-label={`What does "${definition.title}" mean?`}
            className="-mr-2 -mt-2 min-h-11 min-w-11 inline-flex items-center justify-center rounded-full text-white/30 hover:text-white/70 transition-colors"
          >
            <Info className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>
      {legend && !empty && <div className="mt-3">{legend}</div>}
      <div className="mt-3">
        {empty ? (
          <div className="h-28 flex flex-col items-center justify-center gap-2 text-center">
            <BarChart3 className="w-5 h-5 text-white/15" aria-hidden="true" />
            <p className="text-xs text-white/35 max-w-[16rem]">{emptyText}</p>
          </div>
        ) : children}
      </div>
      {definition && (
        <AdminMetricExplanation
          open={infoOpen}
          onOpenChange={setInfoOpen}
          title={definition.title}
          description={definition.explain}
          calculationNote={definition.calculationNote}
          benchmark={definition.benchmark}
        />
      )}
    </section>
  );
};

// ── Legend ───────────────────────────────────────────────────────────────────
export const Legend = ({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) => (
  <ul className="flex flex-wrap gap-x-4 gap-y-1" aria-label="Legend">
    {items.map((item) => (
      <li key={item.label} className="flex items-center gap-1.5 text-[11px] text-white/55">
        {item.dashed ? (
          <span className="inline-block w-3.5 border-t-2 border-dashed" style={{ borderColor: item.color }} aria-hidden="true" />
        ) : (
          <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: item.color }} aria-hidden="true" />
        )}
        {item.label}
      </li>
    ))}
  </ul>
);

// ── Tooltip (recharts content) ───────────────────────────────────────────────
interface TooltipRow { name?: string | number; value?: number | string | (number | string)[]; color?: string; dataKey?: string | number }

export const ChartTooltip = ({
  active,
  payload,
  label,
  format,
  names,
}: {
  active?: boolean;
  payload?: TooltipRow[];
  label?: string | number;
  format: (value: number, key: string) => string;
  names?: Record<string, string>;
}) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="nexty-glass-strong rounded-xl px-3 py-2 text-xs shadow-lg">
      {label !== undefined && <p className="text-white/50 mb-1">{label}</p>}
      {payload.map((row) => {
        const key = String(row.dataKey ?? row.name ?? "");
        const value = Array.isArray(row.value) ? row.value[0] : row.value;
        if (value === null || value === undefined) return null;
        return (
          <p key={key} className="flex items-center gap-2 text-white/90">
            <span className="inline-block w-2 h-2 rounded-sm" style={{ background: row.color }} aria-hidden="true" />
            <span className="text-white/55">{names?.[key] ?? row.name}</span>
            <span className="font-semibold ml-auto tabular-nums">{format(Number(value), key)}</span>
          </p>
        );
      })}
    </div>
  );
};

// ── Stat tile ────────────────────────────────────────────────────────────────
function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2 || values.every((v) => v === 0)) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${28 - ((v - min) / span) * 24 - 2}`).join(" ");
  return (
    <svg viewBox="0 0 100 28" preserveAspectRatio="none" className="w-full h-7 mt-2" aria-hidden="true">
      <polyline points={pts} fill="none" stroke={VIZ.series1} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

export const StatTile = ({
  label,
  value,
  change,
  changeUnit = "pct",
  higherIsBetter = true,
  spark = [],
  sub,
  onClick,
}: {
  label: string;
  value: string;
  change?: number | null;
  changeUnit?: "pct" | "pts";
  higherIsBetter?: boolean;
  spark?: number[];
  sub?: string;
  onClick?: () => void;
}) => {
  const text = changeLabel(change ?? null, changeUnit);
  const good = change !== null && change !== undefined && change !== 0 && (change > 0) === higherIsBetter;
  const bad = change !== null && change !== undefined && change !== 0 && !good;
  const Icon = !change ? Minus : change > 0 ? TrendingUp : TrendingDown;
  const body = (
    <>
      <p className="text-[11px] font-medium text-white/45 uppercase tracking-wide">{label}</p>
      <p className="text-xl sm:text-2xl font-bold text-white/95 mt-1 truncate">{value}</p>
      {text ? (
        <p className={`flex items-center gap-1 text-[11px] mt-1 ${good ? "text-[#53c556]" : bad ? "text-[#f18a59]" : "text-white/40"}`}>
          <Icon className="w-3 h-3" aria-hidden="true" />
          <span>{text}</span>
          <span className="text-white/30">vs before</span>
        </p>
      ) : (
        <p className="text-[11px] mt-1 text-white/30">{sub ?? "No earlier data to compare"}</p>
      )}
      <Sparkline values={spark} />
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className="rounded-2xl nexty-card p-3.5 sm:p-4 text-left min-w-0 hover:border-white/20 transition-colors">
      {body}
    </button>
  ) : (
    <div className="rounded-2xl nexty-card p-3.5 sm:p-4 min-w-0">{body}</div>
  );
};

// ── Meters ───────────────────────────────────────────────────────────────────
export const Meter = ({
  ratio,
  label,
  detail,
  color = VIZ.series1,
}: {
  ratio: number | null;
  label: string;
  detail?: string;
  color?: string;
}) => (
  <div>
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-3xl font-bold text-white/95">{ratio === null ? "–" : `${Math.round(ratio * 100)}%`}</span>
      {detail && <span className="text-xs text-white/45 text-right">{detail}</span>}
    </div>
    <div
      className="mt-2 h-2.5 rounded-full overflow-hidden"
      style={{ background: VIZ.track }}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={ratio === null ? undefined : Math.round(ratio * 100)}
    >
      <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, (ratio ?? 0) * 100))}%`, background: color }} />
    </div>
  </div>
);

export const MeterList = ({
  rows,
}: {
  rows: { label: string; ratio: number | null; figure: string }[];
}) => (
  <ul className="flex flex-col gap-2.5">
    {rows.map((row) => (
      <li key={row.label} className="grid grid-cols-[3rem_1fr_auto] items-center gap-3 text-xs">
        <span className="text-white/70 font-medium">{row.label}</span>
        <div className="h-2.5 rounded-full overflow-hidden" style={{ background: VIZ.track }} aria-hidden="true">
          <div className="h-full rounded-full" style={{ width: `${Math.min(100, (row.ratio ?? 0) * 100)}%`, background: VIZ.series1 }} />
        </div>
        <span className="text-white/60 tabular-nums text-right">{row.figure}</span>
      </li>
    ))}
  </ul>
);

/** Thin two-part split with its figures beside it. */
export const SplitBar = ({
  parts,
}: {
  parts: { label: string; value: number; color: string; figure: string }[];
}) => {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  return (
    <div>
      <div className="flex h-3 rounded-full overflow-hidden gap-[2px]" aria-hidden="true">
        {parts.filter((p) => p.value > 0).map((p) => (
          <div key={p.label} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />
        ))}
      </div>
      <ul className="mt-3 flex flex-col gap-1.5">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2 text-xs">
            <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: p.color }} aria-hidden="true" />
            <span className="text-white/60">{p.label}</span>
            <span className="ml-auto text-white/85 font-semibold tabular-nums">{p.figure}</span>
            <span className="text-white/35 w-10 text-right tabular-nums">{Math.round((p.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
};
