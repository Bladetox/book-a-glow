import { describe, expect, it } from "vitest";
import { changeLabel, pct, rand, randShort } from "./format";

describe("analytics formatting", () => {
  it("formats rand amounts, including negatives", () => {
    expect(rand(1234.4)).toBe(`R ${(1234).toLocaleString("en-ZA")}`);
    expect(rand(-1535)).toBe(`−R ${(1535).toLocaleString("en-ZA")}`);
    expect(rand(null)).toBe("–");
  });

  it("shortens axis amounts", () => {
    expect(randShort(950)).toBe("R 950");
    expect(randShort(1500)).toBe("R 1.5k");
    expect(randShort(15000)).toBe("R 15k");
  });

  it("formats ratios and changes", () => {
    expect(pct(0.534)).toBe("53%");
    expect(pct(null)).toBe("–");
    expect(changeLabel(12, "pct")).toBe("+12%");
    expect(changeLabel(-3, "pts")).toBe("−3 pts");
    expect(changeLabel(null, "pct")).toBeNull();
  });
});
