/**
 * Loads the raw rows the analytics model needs. Every read goes through the
 * signed-in admin's row-level security, the same as the Dashboard.
 */
import { supabase } from "@/integrations/supabase/client";
import { buildClientIdentityKeys } from "@/lib/clientIdentity";
import type { AvailabilityRow } from "./availability";
import type { AnalyticsBooking, AnalyticsPayment, FuelExpense } from "./metrics";
import type { AnalyticsInputs, BookingPageStats } from "./model";
import type { DateRange, PeriodWindow } from "./period";

type PageResponse = PromiseLike<{ data: unknown[] | null; error: unknown }>;

async function fetchAllPages<T>(queryForRange: (from: number, to: number) => PageResponse): Promise<T[]> {
  const pageSize = 500;
  const rows: T[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await queryForRange(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < pageSize) break;
  }
  return rows;
}

interface BookingRow {
  id: string;
  booking_date: string;
  start_time: string | null;
  end_time: string | null;
  status: string | null;
  total_amount: number | null;
  created_at: string | null;
  cancelled_at: string | null;
  is_call_out: boolean | null;
  call_out_fee: number | null;
  call_out_distance_km: number | null;
  balance_due: number | null;
  full_payment_received: boolean | null;
  final_payment_paid: boolean | null;
  canonical_client_id: string | null;
  client_id: string | null;
  client_name: string | null;
  guest_name: string | null;
  client_email: string | null;
  guest_email: string | null;
  client_phone: string | null;
  guest_phone: string | null;
  items: AnalyticsBooking["items"] | null;
}

/** All of the business's bookings (client history needs every visit). */
export async function fetchAnalyticsBookings(tenantId: string): Promise<AnalyticsBooking[]> {
  const rows = await fetchAllPages<BookingRow>((from, to) => supabase
    .from("bookings")
    .select(`
      id, booking_date, start_time, end_time, status, total_amount, created_at, cancelled_at,
      is_call_out, call_out_fee, call_out_distance_km, balance_due, full_payment_received, final_payment_paid,
      canonical_client_id, client_id, client_name, guest_name, client_email, guest_email, client_phone, guest_phone,
      items:booking_items(service_id, service_name, price, quantity, duration_minutes)
    `)
    .eq("tenant_id", tenantId)
    .order("booking_date", { ascending: true })
    .order("id", { ascending: true })
    .range(from, to));

  const identity = buildClientIdentityKeys(rows);
  return rows.map((r) => ({
    id: r.id,
    booking_date: r.booking_date,
    start_time: r.start_time,
    end_time: r.end_time,
    status: r.status,
    total_amount: r.total_amount,
    created_at: r.created_at,
    cancelled_at: r.cancelled_at,
    is_call_out: r.is_call_out,
    call_out_fee: r.call_out_fee,
    call_out_distance_km: r.call_out_distance_km,
    balance_due: r.balance_due,
    fully_paid: r.full_payment_received === true || r.final_payment_paid === true,
    clientKey: identity.get(r.id) ?? null,
    items: r.items ?? [],
  }));
}

export async function fetchAnalyticsPayments(tenantId: string, range: DateRange): Promise<AnalyticsPayment[]> {
  const from = new Date(`${range.start}T00:00:00`).toISOString();
  const to = new Date(`${range.end}T23:59:59.999`).toISOString();
  return fetchAllPages<AnalyticsPayment>((a, b) => supabase
    .from("payments")
    .select("amount, created_at")
    .eq("tenant_id", tenantId)
    .in("status", ["completed", "paid"])
    .gte("created_at", from)
    .lte("created_at", to)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true })
    .range(a, b));
}

const STAFF_ROLES = ["owner", "admin", "staff"];

/** Availability for staff profiles, as the Dashboard uses for its fill rate. */
export async function fetchAnalyticsAvailability(tenantId: string): Promise<AvailabilityRow[]> {
  const staff = await fetchAllPages<{ id: string }>((a, b) => supabase
    .from("profiles")
    .select("id")
    .eq("tenant_id", tenantId)
    .in("role", STAFF_ROLES)
    .order("id", { ascending: true })
    .range(a, b));
  if (staff.length === 0) return [];
  return fetchAllPages<AvailabilityRow>((a, b) => supabase
    .from("staff_availability")
    .select("staff_id, day_of_week, day_enabled, slot_start_time, slot_end_time, is_available, specific_date")
    .eq("tenant_id", tenantId)
    .in("staff_id", staff.map((s) => s.id))
    .order("id", { ascending: true })
    .range(a, b));
}

export async function fetchAnalyticsFuel(tenantId: string, range: DateRange): Promise<FuelExpense[]> {
  return fetchAllPages<FuelExpense>((a, b) => supabase
    .from("fuel_expenses")
    .select("amount, expense_date")
    .eq("tenant_id", tenantId)
    .gte("expense_date", range.start)
    .lte("expense_date", range.end)
    .order("expense_date", { ascending: true })
    .order("id", { ascending: true })
    .range(a, b));
}

export async function fetchServiceNames(tenantId: string): Promise<Map<string, string>> {
  const rows = await fetchAllPages<{ id: string; name: string | null }>((a, b) => supabase
    .from("services")
    .select("id, name")
    .eq("tenant_id", tenantId)
    .order("id", { ascending: true })
    .range(a, b));
  return new Map(rows.map((r) => [r.id, r.name ?? "Service"]));
}

/** Booking-link stats. Throws when the business doesn't have Analytics. */
export async function fetchBookingPageStats(tenantId: string, range: DateRange): Promise<BookingPageStats> {
  const { data, error } = await supabase.rpc("get_booking_page_stats", {
    p_tenant_id: tenantId,
    p_start: range.start,
    p_end: range.end,
  });
  if (error) throw error;
  return data as unknown as BookingPageStats;
}

export async function fetchBookingPageTeaser(tenantId: string): Promise<{ visits: number; bookings: number }> {
  const { data, error } = await supabase.rpc("get_booking_page_teaser", { p_tenant_id: tenantId });
  if (error) throw error;
  return data as unknown as { visits: number; bookings: number };
}

/** Everything for one period window in one go (used by Nexty). */
export async function fetchAnalyticsInputs(
  tenantId: string,
  window: PeriodWindow,
  options: { includeVisits: boolean },
): Promise<AnalyticsInputs> {
  const span: DateRange = { start: window.previous.start, end: window.current.end };
  const [bookings, payments, availability, fuel, serviceNames, visits] = await Promise.all([
    fetchAnalyticsBookings(tenantId),
    fetchAnalyticsPayments(tenantId, span),
    fetchAnalyticsAvailability(tenantId),
    fetchAnalyticsFuel(tenantId, span),
    fetchServiceNames(tenantId),
    options.includeVisits
      ? Promise.all([fetchBookingPageStats(tenantId, window.current), fetchBookingPageStats(tenantId, window.previous)])
        .then(([current, previous]) => ({ current, previous }))
        .catch(() => null)
      : Promise.resolve(null),
  ]);
  return { bookings, payments, availability, fuel, serviceNames, visits };
}
