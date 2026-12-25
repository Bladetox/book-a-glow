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
  const buttons = main.getAllByRole("link", { name: "Visit iTOO's website" });
  expect(buttons).toHaveLength(2);
  for (const button of buttons) {
    expect(button.getAttribute("href")).toBe("https://itoo.co.za/");
    expect(button.getAttribute("target")).toBe("_blank");
  }
  expect(main.queryByRole("link", { name: /view pricing|start for free/i })).toBeNull();
  expect(main.getByText("This step is optional, but highly advised.")).toBeTruthy();
  expect(screen.getByText(/can't guarantee that a claim is paid/i)).toBeTruthy();
});
