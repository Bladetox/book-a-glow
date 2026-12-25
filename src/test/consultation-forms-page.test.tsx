import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/components/home/Orb", () => ({ Orb: () => null }));
import ConsultationForms from "@/pages/ConsultationForms";

it("explains the forms, links safely to iTOO and doesn't promise a paid claim", () => {
  render(<MemoryRouter><ConsultationForms /></MemoryRouter>);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/insurance until we need it/i);
  const link = screen.getByRole("link", { name: /iTOO's guide/i });
  expect(link.getAttribute("href")).toBe("https://itoo.co.za/the-hub/beauty-in-insurance/");
  expect(link.getAttribute("rel")).toContain("noopener");
  const partner = screen.getByRole("link", { name: "Visit iTOO's website" });
  expect(partner.getAttribute("href")).toBe("https://itoo.co.za/");
  expect(partner.getAttribute("target")).toBe("_blank");
  expect(screen.queryByRole("link", { name: /view pricing/i })).toBeNull();
  expect(screen.getByText(/can't guarantee that a claim is paid/i)).toBeTruthy();
});
