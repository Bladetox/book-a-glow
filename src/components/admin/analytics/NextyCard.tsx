/** "Nexty says" card shown at the top of an Analytics section. */
import { ArrowRight } from "lucide-react";
import { AdminNextyOrb } from "@/components/admin/AdminNextyOrb";
import type { AnalyticsInsight } from "@/lib/analytics/insights";

export const NextySectionCard = ({
  insight,
  onNavigate,
}: {
  insight: AnalyticsInsight;
  onNavigate?: (view: string) => void;
}) => {
  // Links back into this tab are pointless here: the chart is right below.
  const action = insight.actionView && !insight.actionView.startsWith("Analytics") ? insight.actionView : null;
  return (
    <div className="rounded-2xl nexty-glass relative overflow-hidden p-4 flex gap-3" role="note" aria-label="Nexty tip">
      <div className="shrink-0 pt-0.5">
        <AdminNextyOrb size="small" />
      </div>
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#F5CD8B]">Nexty says</p>
        <p className="text-sm font-semibold text-white/90 mt-0.5">{insight.title}</p>
        <p className="text-xs text-white/60 mt-1 leading-relaxed">{insight.message}</p>
        {action && onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate(action)}
            className="mt-2.5 inline-flex min-h-9 items-center gap-1.5 rounded-lg nexty-action-btn px-3 text-xs font-semibold text-[#F5CD8B]"
          >
            {insight.actionLabel ?? "Open"} <ArrowRight className="w-3 h-3" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
};
