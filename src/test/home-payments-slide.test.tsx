import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/components/home/Orb", () => ({ Orb: () => null }));
import { FeaturesSection } from "@/components/home/FeaturesSection";

it("shows every payment option and links to the payments page", () => {
  render(<MemoryRouter><FeaturesSection /></MemoryRouter>);
  expect(screen.getByText("PayShap")).toBeTruthy();
  for (const name of ["Yoco", "iKhokha", "PayFast"]) expect(screen.getByAltText(name)).toBeTruthy();
  expect(screen.getByRole("link", { name: /See how payments work/i }).getAttribute("href")).toBe("/payments");
  expect(screen.getAllByRole("button", { name: /how nextslot works \d of 4/i })).toHaveLength(4);
});
