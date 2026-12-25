import { expect, it } from "vitest";
import { render } from "@testing-library/react";
import { ProofTicker } from "@/components/home/ProofTicker";

it("gives every ticker item its own decorative icon and reads each item once", () => {
  const { container } = render(<ProofTicker />);
  const items = [...container.querySelectorAll(".proof-track > div")];
  const read = items.filter((item) => item.getAttribute("aria-hidden") !== "true");
  expect(items).toHaveLength(read.length * 2);
  const icons = read.map((item) => item.querySelector("svg.feature-icon[aria-hidden='true']")?.innerHTML);
  expect(icons.every(Boolean)).toBe(true);
  expect(new Set(icons).size).toBe(read.length);
});
