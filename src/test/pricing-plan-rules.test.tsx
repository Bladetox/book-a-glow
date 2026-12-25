import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { FEATURE_REGISTRY, type FlagKey } from "@/lib/featureFlags/registry";
import Pricing from "@/pages/Pricing";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getUser: async () => ({ data: { user: null }, error: null }) } },
}));

/** Rows in the pricing table and the app feature each one describes. */
const ROWS: Record<string, FlagKey> = {
  "Slot hold (time-limited reservation)": "slot_hold",
  "Deposit system (% configurable)": "deposit_payments",
  "Mobile / call-out mode (travel fee calculation)": "call_out",
  "Google Calendar sync": "google_calendar_sync",
  "Suggested add-ons at checkout": "suggested_addons",
  "Yoco payments": "yoco_payments",
  "iKhokha payments": "ikhokha_payments",
  "PayFast payments": "payfast_payments",
  "Client blocking (by phone + reason)": "blocked_clients",
  "Client alerts (flagged notes per client)": "client_alerts",
  "Loyalty tracker (service cadence and status)": "loyalty_module",
  "Admin records client occasions (birthdays, etc.)": "special_occasions",
  "Ready-made consultation form and answers viewer": "consultations",
  "Analytics charts (money, time, clients, lost revenue)": "analytics_tab",
  "Nexty insights (prioritised, rand impact)": "ai_insights",
  "Custom domain": "custom_domain",
};
const ORDER = ["starter", "flow", "professional"];

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} unobserve() {} });
});

it("shows each feature from the plan the app's feature registry gives it to", () => {
  render(<MemoryRouter><Pricing /></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: /full feature comparison/i }));
  const table = screen.getByRole("table");
  for (const [label, key] of Object.entries(ROWS)) {
    const plan = FEATURE_REGISTRY.find((f) => f.key === key)!.plan;
    const cells = within(table).getByText(label).closest("tr")!.querySelectorAll("td");
    const shown = ORDER.map((_, i) => !!cells[i + 1].querySelector(".lucide-check"));
    expect(shown, label).toEqual(ORDER.map((_, i) => i >= ORDER.indexOf(plan)));
  }
});
