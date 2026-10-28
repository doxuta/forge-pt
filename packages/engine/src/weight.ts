import { WAIST, WEIGHT } from "./constants.ts";
import { addDays, daysBetween } from "./time.ts";

export interface WaistLog {
  day: string;
  cm: number;
}
// day null = the profile waist
export type WaistResult =
  | { saved: true; waist: WaistLog }
  | { saved: false; previous: WaistLog | { day: null; cm: number } };

/** Newest waist by day; with no log, the profile waist. */
export function latestWaist(logs: readonly WaistLog[], fallbackCm: number | null): number | null {
  let newest: WaistLog | undefined;
  for (const l of logs) if (!newest || l.day > newest.day) newest = l;
  return newest ? newest.cm : fallbackCm;
}

/**
 * The reading to confirm with the user, or null. Compares with the newest log before `day` when it
 * is at most WAIST.confirmDays old; with no log before `day`, with the profile waist.
 */
export function waistToConfirm(
  logs: readonly WaistLog[],
  day: string,
  cm: number,
  fallbackCm: number | null,
): WaistLog | { day: null; cm: number } | null {
  let prev: WaistLog | undefined;
  for (const l of logs) if (l.day < day && (!prev || l.day > prev.day)) prev = l;
  if (prev) {
    if (daysBetween(prev.day, day) > WAIST.confirmDays) return null;
    return Math.abs(cm - prev.cm) > WAIST.confirmCm ? prev : null;
  }
  if (fallbackCm === null) return null;
  return Math.abs(cm - fallbackCm) > WAIST.confirmCm ? { day: null, cm: fallbackCm } : null;
}

export type WeighInStatus = "ok" | "confirmed" | "excluded";
export interface WeighIn {
  day: string;
  kg: number;
  status: WeighInStatus;
}

/** Weigh-ins that count: not excluded, one per day (the last given wins), sorted by day. */
export function accepted(weighIns: readonly WeighIn[]): WeighIn[] {
  const byDay = new Map<string, WeighIn>();
  for (const x of weighIns) if (x.status !== "excluded") byDay.set(x.day, x);
  return [...byDay.values()].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}

/** Exponential trend, one point per day from the third accepted weigh-in to the last; unrounded. */
export function weightTrend(weighIns: readonly WeighIn[]): Array<{ day: string; kg: number }> {
  const [a, b, c, ...rest] = accepted(weighIns);
  if (!a || !b || !c) return [];
  let trend = (a.kg + b.kg + c.kg) / 3;
  const out = [{ day: c.day, kg: trend }];
  let p = c;
  for (const q of rest) {
    const n = daysBetween(p.day, q.day);
    for (let j = 1; j <= n; j++) {
      trend += WEIGHT.alpha * (p.kg + ((q.kg - p.kg) * j) / n - trend);
      out.push({ day: addDays(p.day, j), kg: trend });
    }
    p = q;
  }
  return out;
}

export function currentWeight(weighIns: readonly WeighIn[], fallbackKg: number): number {
  return weightTrend(weighIns).at(-1)?.kg ?? accepted(weighIns).at(-1)?.kg ?? fallbackKg;
}

/** Reference for the outlier check of a weigh-in on `day`: trend, else mean of earlier ones, else profile weight. */
export function outlierRef(weighIns: readonly WeighIn[], day: string, fallbackKg: number): number {
  const before = accepted(weighIns).filter((x) => x.day < day);
  const last = weightTrend(before).at(-1);
  if (last) return last.kg;
  if (before.length) return before.reduce((s, x) => s + x.kg, 0) / before.length;
  return fallbackKg;
}

export function isOutlier(kg: number, refKg: number): boolean {
  return Math.abs(kg - refKg) > Math.max(WEIGHT.outlierKg, WEIGHT.outlierShare * refKg);
}

/** Trend change over the last 14 days; null until the trend is 14 days old. */
export function trendRate(
  series: Array<{ day: string; kg: number }>,
): { kgPerWeek: number; pctPerWeek: number } | null {
  const d = series.at(-1);
  if (!d) return null;
  const p = series.find((x) => x.day === addDays(d.day, -WEIGHT.rateDays));
  if (!p) return null;
  const kgPerWeek = (d.kg - p.kg) / (WEIGHT.rateDays / 7);
  return { kgPerWeek, pctPerWeek: (100 * kgPerWeek) / d.kg };
}

export function isPlausibleWeight(kg: number): boolean {
  return kg >= WEIGHT.minKg && kg <= WEIGHT.maxKg;
}
