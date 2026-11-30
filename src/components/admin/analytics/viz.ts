/**
 * Chart colours for the dark admin surface. Checked with the dataviz palette
 * validator against #121212: series gold #c98b3a and blue #338ced pass the
 * lightness band, chroma floor, colour-blind separation and contrast checks.
 */
export const VIZ = {
  series1: "#c98b3a", // this period / primary series (champagne gold, dark-mode step)
  series2: "#338ced", // second series (blue)
  previous: "#6b6b6b", // previous period (de-emphasis grey)
  ink: "rgba(255,255,255,0.88)",
  inkSecondary: "#9c9c9c",
  grid: "rgba(255,255,255,0.06)",
  axis: "#474747",
  track: "rgba(255,255,255,0.07)",
  /** Gold at a given strength, for single-hue magnitude (heatmap cells). */
  gold: (alpha: number) => `rgba(201,139,58,${Math.max(0.06, Math.min(1, alpha)).toFixed(2)})`,
} as const;

export const AXIS_TICK = { fill: VIZ.inkSecondary, fontSize: 11 };
