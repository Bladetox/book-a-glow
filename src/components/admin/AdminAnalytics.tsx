/**
 * Analytics tab (Professional). Chart-first view of one period compared with
 * the period before it. Lower plans see a locked preview.
 * Scope: docs/ANALYTICS_TAB_BUILD_SCOPE.md
 */
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { useTenant } from "@/contexts/TenantContext";
import { useAnalyticsData, useNextySuppressedIds } from "@/hooks/useAnalyticsData";
import { buildAnalyticsInsights, insightForSection } from "@/lib/analytics/insights";
import { NextySectionCard } from "@/components/admin/analytics/NextyCard";
import { PERIOD_OPTIONS, type AnalyticsPeriod } from "@/lib/analytics/period";
import { AnalyticsLockedPreview } from "@/components/admin/analytics/LockedPreview";
import {
  ClientsSection, KpiRow, LostSection, MoneySection, ServicesSection,
  TimeSection, TravelSection, VisitsSection,
} from "@/components/admin/analytics/Sections";
import { SECTION_TITLES, type SectionId } from "@/components/admin/analytics/sectionIds";

const PERIOD_KEY = "ns_analytics_period";

function readPeriod(): AnalyticsPeriod {
  try {
    const v = localStorage.getItem(PERIOD_KEY);
    if (v && PERIOD_OPTIONS.some((o) => o.value === v)) return v as AnalyticsPeriod;
  } catch {
    // storage unavailable: use the default
  }
  return "30d";
}

function savePeriod(p: AnalyticsPeriod) {
  try { localStorage.setItem(PERIOD_KEY, p); } catch { /* storage unavailable */ }
}

export interface AdminAnalyticsProps {
  enabled: boolean;
  onNavigate?: (view: string) => void;
  /** Section to scroll to when opened from a Nexty tip or a link. */
  focusSection?: string | null;
  /** Show a Nexty tip at the top of each section (Nexty is a Professional feature). */
  nextyEnabled?: boolean;
}

const AnalyticsView = ({ onNavigate, focusSection, nextyEnabled = false }: Omit<AdminAnalyticsProps, "enabled">) => {
  const { tenantId, tenant } = useTenant();
  const [period, setPeriod] = useState<AnalyticsPeriod>(readPeriod);
  const { model, loading, error } = useAnalyticsData(period);
  const { data: suppressed } = useNextySuppressedIds(nextyEnabled);
  const periodLabel = PERIOD_OPTIONS.find((o) => o.value === period)?.label ?? "";

  // Same model as the charts, so every number in a tip matches the chart below it.
  const tips = useMemo(() => {
    if (!nextyEnabled || !model) return [];
    return buildAnalyticsInsights(model, { periodLabel: `the last ${periodLabel}`, isMobile: !!model.travel })
      .filter((t) => !suppressed?.has(t.id));
  }, [nextyEnabled, model, periodLabel, suppressed]);

  const renderNexty = (section: SectionId) => {
    const tip = insightForSection(tips, section);
    return tip ? <NextySectionCard insight={tip} onNavigate={onNavigate} /> : null;
  };
  const baseUrl = tenant?.custom_domain ? `https://${tenant.custom_domain}` : `https://${tenantId}.nextslot.co.za`;

  useEffect(() => {
    if (!model || !focusSection) return;
    const el = document.getElementById(`analytics-${focusSection}`);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [model, focusSection]);

  const choose = (p: AnalyticsPeriod) => { setPeriod(p); savePeriod(p); };
  const compareLabel = PERIOD_OPTIONS.find((o) => o.value === period)?.compareLabel ?? "";
  const sections: SectionId[] = ["money", "time", "clients", "lost", "services", "visits", ...(model?.travel ? ["travel" as const] : [])];
  const jump = (id: SectionId) => document.getElementById(`analytics-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div className="flex flex-col gap-6 max-w-6xl pb-10">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Period">
          {PERIOD_OPTIONS.map((o) => (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={period === o.value}
              onClick={() => choose(o.value)}
              className={`min-h-9 rounded-full px-3.5 text-xs font-semibold transition-colors ${period === o.value ? "nexty-filter-pill--active text-[#F5CD8B]" : "nexty-pill text-white/60"}`}
            >
              {o.label}
            </button>
          ))}
          <span className="text-[11px] text-white/35 ml-1">compared with the {compareLabel}</span>
        </div>
        <nav aria-label="Analytics sections" className="flex gap-1.5 overflow-x-auto scrollbar-hide -mx-1 px-1">
          {sections.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => jump(id)}
              className="shrink-0 min-h-8 rounded-full px-3 text-[11px] font-medium text-white/50 hover:text-white/85 border border-white/[0.08] hover:border-white/20 transition-colors"
            >
              {SECTION_TITLES[id]}
            </button>
          ))}
        </nav>
      </div>

      {error ? (
        <div className="rounded-2xl nexty-tint-error p-5 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-[#ff6b6b] shrink-0" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold text-white/90">Analytics couldn't load</p>
            <p className="text-xs text-white/55 mt-1">Check your connection and try again. {error instanceof Error ? error.message : ""}</p>
          </div>
        </div>
      ) : loading || !model ? (
        <div className="flex flex-col gap-3" aria-busy="true">
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
            {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-28 rounded-2xl nexty-card animate-pulse" />)}
          </div>
          <div className="h-64 rounded-2xl nexty-card flex items-center justify-center">
            <Loader2 className="w-5 h-5 text-white/20 animate-spin" aria-label="Loading analytics" />
          </div>
        </div>
      ) : (
        <>
          <KpiRow model={model} />
          <MoneySection model={model} nexty={renderNexty("money")} />
          <TimeSection model={model} nexty={renderNexty("time")} onNavigate={onNavigate} />
          <ClientsSection model={model} nexty={renderNexty("clients")} onNavigate={onNavigate} />
          <LostSection model={model} nexty={renderNexty("lost")} />
          <ServicesSection model={model} nexty={renderNexty("services")} />
          <VisitsSection model={model} baseUrl={baseUrl} nexty={renderNexty("visits")} />
          <TravelSection model={model} nexty={renderNexty("travel")} />
        </>
      )}
    </div>
  );
};

const AdminAnalytics = ({ enabled, ...rest }: AdminAnalyticsProps) =>
  enabled ? <AnalyticsView {...rest} /> : <AnalyticsLockedPreview onNavigate={rest.onNavigate} />;

export default AdminAnalytics;
