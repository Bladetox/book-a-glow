import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpc, from, maybeSingle } = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  maybeSingle: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc, from } }));

import { claimPayshapPayment, fetchPublicBookingSummary } from "./publicBooking";

const BOOKING_ID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  rpc.mockReset();
  from.mockReset();
  maybeSingle.mockReset();
});

describe("fetchPublicBookingSummary", () => {
  it("reads the booking through the get_public_booking_summary RPC, never the bookings table", async () => {
    const summary = { id: BOOKING_ID, booking_date: "2099-01-01", start_time: "09:00:00", tenant_id: "t1" };
    maybeSingle.mockResolvedValue({ data: summary, error: null });
    rpc.mockReturnValue({ maybeSingle });

    await expect(fetchPublicBookingSummary(BOOKING_ID)).resolves.toEqual(summary);
    expect(rpc).toHaveBeenCalledWith("get_public_booking_summary", { p_booking_id: BOOKING_ID });
    expect(from).not.toHaveBeenCalled();
  });

  it("returns null when the booking is not visible", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    rpc.mockReturnValue({ maybeSingle });

    await expect(fetchPublicBookingSummary(BOOKING_ID)).resolves.toBeNull();
  });

  it("throws the RPC error so the caller can retry", async () => {
    const error = { message: "network down", code: "" };
    maybeSingle.mockResolvedValue({ data: null, error });
    rpc.mockReturnValue({ maybeSingle });

    await expect(fetchPublicBookingSummary(BOOKING_ID)).rejects.toBe(error);
  });
});

describe("claimPayshapPayment", () => {
  it("claims the booking through the claim_payshap_payment RPC with the tenant and intent", async () => {
    rpc.mockResolvedValue({ data: null, error: null });

    await claimPayshapPayment(BOOKING_ID, "zo-beauty-bar", "full");
    expect(rpc).toHaveBeenCalledWith("claim_payshap_payment", {
      p_booking_id: BOOKING_ID,
      p_tenant_id: "zo-beauty-bar",
      p_intent: "full",
    });
    expect(from).not.toHaveBeenCalled();
  });

  it("throws the RPC error, e.g. a different intent already claimed", async () => {
    const error = { message: "This booking already has a different PayShap payment selection.", code: "P0001" };
    rpc.mockResolvedValue({ data: null, error });

    await expect(claimPayshapPayment(BOOKING_ID, "zo-beauty-bar", "deposit")).rejects.toBe(error);
  });
});
