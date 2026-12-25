/**
 * Scroll positions a carousel can rest at. When several cards fit on screen the
 * last ones share the final position, or sit so close to it that the last card is
 * already in view, so stops less than a third of a card apart count as one.
 */
export const carouselStops = (offsets: number[], maxScroll: number): number[] => {
  const minGap = Math.max((offsets[1] ?? 0) / 3, 1);
  const reachable = offsets.map((offset) => Math.min(offset, maxScroll));
  return reachable.filter((stop, i) => i === reachable.length - 1 || reachable[i + 1] - stop >= minGap);
};

export const nearestStop = (stops: number[], scrollLeft: number): number =>
  stops.reduce((best, stop, i) => (Math.abs(stop - scrollLeft) < Math.abs(stops[best] - scrollLeft) ? i : best), 0);
