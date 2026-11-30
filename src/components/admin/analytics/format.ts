/** Display helpers for the Analytics tab. */

export const rand = (value: number | null | undefined): string => {
  if (value === null || value === undefined || !Number.isFinite(value)) return "–";
  const whole = Math.round(value);
  return `${whole < 0 ? "−" : ""}R ${Math.abs(whole).toLocaleString("en-ZA")}`;
};

/** Compact rand for axis ticks: R 1.2k, R 15k. */
export const randShort = (value: number): string => {
  if (Math.abs(value) >= 1000) {
    const k = value / 1000;
    return `R ${k >= 10 ? Math.round(k) : k.toFixed(1).replace(/\.0$/, "")}k`;
  }
  return `R ${Math.round(value)}`;
};

/** 0.534 → "53%". */
export const pct = (ratio: number | null | undefined, digits = 0): string =>
  ratio === null || ratio === undefined || !Number.isFinite(ratio) ? "–" : `${(ratio * 100).toFixed(digits)}%`;

export const hours = (value: number): string => `${value % 1 === 0 ? value : value.toFixed(1)} h`;

export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

/** "+12%" / "−3 pts" style change label. */
export function changeLabel(change: number | null, unit: "pct" | "pts"): string | null {
  if (change === null) return null;
  const sign = change > 0 ? "+" : change < 0 ? "−" : "±";
  return `${sign}${Math.abs(change)}${unit === "pct" ? "%" : " pts"}`;
}
