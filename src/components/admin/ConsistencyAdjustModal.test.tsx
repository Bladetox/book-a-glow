import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { format } from "date-fns";
import ConsistencyAdjustModal, { type AdjustableGuest } from "./ConsistencyAdjustModal";
import type { ConsistencyAdjustment } from "@/lib/consistencyAdjustments";

const rpc = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const guest: AdjustableGuest = {
  canonical_client_id: "client-1",
  client_name: "Test Guest",
  consecutive_count: 5,
  is_active: false,
  streak_start: "2026-11-01",
};

const adjustment: ConsistencyAdjustment = {
  id: "adj-1",
  canonical_client_id: "client-1",
  delta: 1,
  effective_date: "2026-11-19",
  reason: "Visit booked under a companion's account",
  created_at: "2026-11-19T10:00:00Z",
};

const renderModal = (props: Partial<React.ComponentProps<typeof ConsistencyAdjustModal>> = {}) => {
  const onClose = vi.fn();
  const onChanged = vi.fn().mockResolvedValue(undefined);
  render(
    <ConsistencyAdjustModal
      open
      programId="program-1"
      guest={guest}
      requiredBookings={6}
      windowDays={35}
      adjustments={[]}
      onClose={onClose}
      onChanged={onChanged}
      {...props}
    />,
  );
  return { onClose, onChanged };
};

describe("ConsistencyAdjustModal", () => {
  beforeEach(() => rpc.mockReset());

  it("renders a dialog for the guest with their current count", () => {
    renderModal();
    expect(screen.getByRole("dialog", { name: "Adjust bookings for Test Guest" })).toBeTruthy();
    expect(screen.getByText(/Currently/).textContent).toBe("Currently 5 of 6");
    expect(screen.getByText("+1")).toBeTruthy();
  });

  it("warns when the adjustment gives the guest the consistency rate", () => {
    renderModal();
    expect(screen.getByText(/New total/).textContent).toBe("New total 6 of 6");
    expect(screen.getByText("Gets the consistency rate from their next booking.")).toBeTruthy();
  });

  it("keeps Save disabled until a reason is entered", () => {
    renderModal();
    const save = screen.getByRole("button", { name: "Save adjustment" }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Companion booking" } });
    expect(save.disabled).toBe(false);
  });

  it("does not let a removal take the guest below zero", () => {
    renderModal({ guest: { ...guest, consecutive_count: 1 } });
    fireEvent.click(screen.getByLabelText("One fewer"));
    expect(screen.getByText("-1")).toBeTruthy();
    expect((screen.getByLabelText("One fewer") as HTMLButtonElement).disabled).toBe(true);
  });

  it("saves through the RPC with today's date, the amount and the trimmed reason", async () => {
    rpc.mockResolvedValue({ data: [{ adjustment_id: "a", consecutive_count: 6, is_active: true }], error: null });
    const { onClose, onChanged } = renderModal();
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "  Companion booking  " } });
    fireEvent.click(screen.getByRole("button", { name: "Save adjustment" }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(rpc).toHaveBeenCalledWith("adjust_consistency_count", {
      p_program_id: "program-1",
      p_canonical_client_id: "client-1",
      p_delta: 1,
      p_effective_date: format(new Date(), "yyyy-MM-dd"),
      p_reason: "Companion booking",
    });
    expect(onChanged).toHaveBeenCalled();
  });

  it("shows the server's message and stays open when saving fails", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "Turn on consistency pricing before adjusting guest counts." } });
    const { onClose } = renderModal();
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Companion booking" } });
    fireEvent.click(screen.getByRole("button", { name: "Save adjustment" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Turn on consistency pricing before adjusting guest counts.",
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it("asks for confirmation before removing an adjustment", async () => {
    rpc.mockResolvedValue({ data: [{ consecutive_count: 4, is_active: false }], error: null });
    const { onChanged } = renderModal({ adjustments: [adjustment] });
    expect(screen.getByText(adjustment.reason)).toBeTruthy();

    fireEvent.click(screen.getByLabelText("Remove +1 adjustment"));
    expect(rpc).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText("Confirm removing +1 adjustment"));

    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(rpc).toHaveBeenCalledWith("void_consistency_count_adjustment", { p_adjustment_id: "adj-1" });
  });

  it("labels adjustments from an earlier streak", () => {
    renderModal({ adjustments: [{ ...adjustment, id: "old", effective_date: "2026-08-01" }] });
    expect(screen.getByText(/earlier streak/)).toBeTruthy();
  });

  it("closes on the backdrop, the X and Escape", () => {
    const { onClose } = renderModal();
    fireEvent.click(document.querySelector('[aria-hidden="true"].backdrop-blur-sm') as HTMLElement);
    fireEvent.click(screen.getByLabelText("Close"));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
