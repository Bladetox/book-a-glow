import { expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/components/home/Orb", () => ({ Orb: () => null }));
import ConsultationForms from "@/pages/ConsultationForms";

it("explains the forms, links safely to iTOO and doesn't promise a paid claim", () => {
  render(<MemoryRouter><ConsultationForms /></MemoryRouter>);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/insurance until we need it/i);
  const link = screen.getByRole("link", { name: /iTOO's guide/i });
  expect(link.getAttribute("href")).toBe("https://itoo.co.za/the-hub/beauty-in-insurance/");
  expect(link.getAttribute("rel")).toContain("noopener");
  const main = within(screen.getByRole("main"));
  // iTOO appears once, as advice; the buttons belong to NextSlot and sit in the closing section.
  expect(main.getAllByRole("link").filter(a => a.getAttribute("href")?.includes("itoo.co.za"))).toEqual([link]);
  const closing = within(screen.getByRole("heading", { name: "Set up your forms with NextSlot." }).parentElement!);
  expect(closing.getByRole("link", { name: "Start for free" }).getAttribute("href")).toBe("/onboarding");
  expect(closing.getByRole("link", { name: "View pricing" }).getAttribute("href")).toBe("/pricing");
  expect(main.getAllByRole("link", { name: /start for free|view pricing/i })).toHaveLength(2);
  expect(main.queryByText(/optional/i)).toBeNull();
  expect(screen.getByText(/can't guarantee that a claim is paid/i)).toBeTruthy();
});
