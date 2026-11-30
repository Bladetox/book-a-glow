import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { useTenant } from "@/contexts/TenantContext";
import { supabase } from "@/integrations/supabase/client";
import {
  fetchAnalyticsAvailability, fetchAnalyticsBookings, fetchAnalyticsFuel, fetchAnalyticsPayments,
  fetchBookingPageStats, fetchBookingPageTeaser, fetchServiceNames,
} from "@/lib/analytics/fetch";
import { buildAnalyticsModel, type AnalyticsModel } from "@/lib/analytics/model";
import { periodWindow, type AnalyticsPeriod, type DateRange } from "@/lib/analytics/period";

const STALE = 5 * 60 * 1000;

/** Data for the Analytics tab. Only call when the business has Analytics. */
export function useAnalyticsData(period: AnalyticsPeriod): {
  model: AnalyticsModel | null;
  loading: boolean;
  error: unknown;
} {
  const { tenantId } = useTenant();
  const today = format(new Date(), "yyyy-MM-dd");
  const window = useMemo(() => periodWindow(period, today), [period, today]);
  const span: DateRange = { start: window.previous.start, end: window.current.end };
  const enabled = !!tenantId;

  const bookings = useQuery({
    queryKey: ["analytics-bookings", tenantId],
    queryFn: () => fetchAnalyticsBookings(tenantId!),
    enabled,
    staleTime: STALE,
  });
  const payments = useQuery({
    queryKey: ["analytics-payments", tenantId, span.start, span.end],
    queryFn: () => fetchAnalyticsPayments(tenantId!, span),
    enabled,
    staleTime: STALE,
  });
  const availability = useQuery({
    queryKey: ["analytics-availability", tenantId],
    queryFn: () => fetchAnalyticsAvailability(tenantId!),
    enabled,
    staleTime: STALE,
  });
  const fuel = useQuery({
    queryKey: ["analytics-fuel", tenantId, span.start, span.end],
    queryFn: () => fetchAnalyticsFuel(tenantId!, span),
    enabled,
    staleTime: STALE,
  });
  const serviceNames = useQuery({
    queryKey: ["analytics-service-names", tenantId],
    queryFn: () => fetchServiceNames(tenantId!),
    enabled,
    staleTime: STALE,
  });
  const visits = useQuery({
    queryKey: ["analytics-visits", tenantId, window.current.start, window.current.end],
    queryFn: async () => {
      const [current, previous] = await Promise.all([
        fetchBookingPageStats(tenantId!, window.current),
        fetchBookingPageStats(tenantId!, window.previous),
      ]);
      return { current, previous };
    },
    enabled,
    staleTime: STALE,
    retry: false,
  });

  const loading = bookings.isLoading || payments.isLoading || availability.isLoading || fuel.isLoading || serviceNames.isLoading;
  const error = bookings.error ?? payments.error ?? availability.error ?? fuel.error ?? serviceNames.error ?? null;

  const model = useMemo(() => {
    if (!bookings.data || !payments.data || !availability.data || !fuel.data || !serviceNames.data) return null;
    return buildAnalyticsModel({
      bookings: bookings.data,
      payments: payments.data,
      availability: availability.data,
      fuel: fuel.data,
      serviceNames: serviceNames.data,
      // Visit stats failing (e.g. not yet deployed) must not hide the rest.
      visits: visits.data ?? null,
    }, window, today);
  }, [bookings.data, payments.data, availability.data, fuel.data, serviceNames.data, visits.data, window, today]);

  return { model, loading: loading || (enabled && visits.isLoading), error };
}

/** The two real numbers shown on the locked preview. */
export function useBookingPageTeaser(enabled: boolean) {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["analytics-teaser", tenantId],
    queryFn: () => fetchBookingPageTeaser(tenantId!),
    enabled: enabled && !!tenantId,
    staleTime: STALE,
    retry: false,
  });
}

/** Nexty tips the admin dismissed or acted on recently (same rule as Recommendations). */
export function useNextySuppressedIds(enabled: boolean) {
  const { tenantId } = useTenant();
  return useQuery({
    queryKey: ["nexty-suppressed", tenantId],
    queryFn: async () => {
      const { data } = await supabase
        .from("nexty_insight_actions")
        .select("insight_id, expires_at")
        .eq("tenant_id", tenantId!);
      const now = Date.now();
      return new Set((data ?? [])
        .filter((r) => !r.expires_at || new Date(r.expires_at).getTime() > now)
        .map((r) => r.insight_id));
    },
    enabled: enabled && !!tenantId,
    staleTime: STALE,
  });
}
