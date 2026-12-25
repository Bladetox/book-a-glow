import { describe, expect, it } from "vitest";
import { carouselStops, nearestStop } from "@/components/home/carouselStops";

describe("carousel stops", () => {
  it("keeps one stop per card when one card fits", () => {
    expect(carouselStops([0, 300, 600, 900, 1200], 1200)).toEqual([0, 300, 600, 900, 1200]);
  });
  it("merges the cards that share the final position when two fit", () => {
    const stops = carouselStops([0, 500, 1000, 1500, 2000], 1490);
    expect(stops).toEqual([0, 500, 1000, 1490]);
    expect(nearestStop(stops, 1490)).toBe(stops.length - 1);
  });
  it("treats a resting spot just short of the end as the end", () => {
    const stops = carouselStops([0, 374, 748, 1122, 1496], 1190);
    expect(stops).toEqual([0, 374, 748, 1190]);
    expect(nearestStop(stops, 1122)).toBe(stops.length - 1);
  });
  it("lights the last dot at the end when the last card stops short of the edge", () => {
    const stops = carouselStops([0, 300, 600], 560);
    expect(nearestStop(stops, 560)).toBe(stops.length - 1);
  });
});
