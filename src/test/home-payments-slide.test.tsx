import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { FeaturesSection } from "@/components/home/FeaturesSection";

it("shows every payment option and links to the payments page", () => {
  render(<MemoryRouter><FeaturesSection /></MemoryRouter>);
  expect(screen.getByText("PayShap")).toBeTruthy();
  for (const name of ["Yoco", "iKhokha", "PayFast"]) expect(screen.getByAltText(name)).toBeTruthy();
  const stages = [...document.querySelectorAll(".home-features__stage")].map((el) => el.textContent);
  expect(stages).toEqual(["Get paid", "Protect", "Capture", "See", "Grow"]);
  expect(screen.getByRole("link", { name: /See how payments work/i }).getAttribute("href")).toBe("/payments");
  expect(screen.getByRole("link", { name: /See how consultation forms work/i }).getAttribute("href")).toBe("/consultation-forms");
  expect(document.querySelectorAll(".home-features__visual--image img[alt]:not([alt=''])")).toHaveLength(4);
  expect(screen.getByText(/Flow and Professional\. Add your own questions on Professional\./)).toBeTruthy();
  expect(screen.getAllByRole("button", { name: /how nextslot works \d of 5/i })).toHaveLength(5);
});
