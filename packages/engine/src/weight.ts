import { CHECKIN, WAIST, WEIGHT } from "./constants.ts";
import { toConfirm } from "./girth.ts";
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
  return toConfirm(logs, day, cm, fallbackCm, WAIST.confirmCm, WAIST.confirmDays);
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

/**
 * One day of the average weight. `restart` marks the first day of a stretch a confirmed jump opened,
 * `gap` the first weigh-in after more than CHECKIN.gapDays without one.
 */
export interface TrendPoint {
  day: string;
  kg: number;
  restart?: true;
  gap?: true;
}

/** Accepted weigh-ins split into stretches: a confirmed one (a jump the user said is real) opens a new one. */
function stretches(xs: readonly WeighIn[]): WeighIn[][] {
  const out: WeighIn[][] = [];
  for (const x of xs) {
    const last = out.at(-1);
    if (!last || x.status === "confirmed") out.push([x]);
    else last.push(x);
  }
  return out;
}

/**
 * Exponential trend ("Cân nặng trung bình"), one point per day; unrounded. The first stretch starts
 * at its third weigh-in, at the mean of the first three. A stretch opened by a confirmed weigh-in
 * starts that day at exactly that weight: the user vouched for it, so the average never lags weeks
 * behind a real change. No day is filled in across a jump: a stretch ends at its last weigh-in.
 * Nor across a gap of more than CHECKIN.gapDays: the average steps over it as before (the number
 * after it is the same), but nobody weighed on those days, so only the day after it is given.
 * Nothing is stored: editing that day back to a normal weight (status ok) joins the stretches again.
 */
export function weightTrend(weighIns: readonly WeighIn[]): TrendPoint[] {
  const out: TrendPoint[] = [];
  for (const run of stretches(accepted(weighIns))) {
    const [a, b, c] = run;
    let i: number;
    let trend: number;
    if (a?.status === "confirmed") {
      i = 0;
      trend = a.kg;
      out.push({ day: a.day, kg: trend, restart: true });
    } else if (a && b && c) {
      i = 2;
      trend = (a.kg + b.kg + c.kg) / 3;
      out.push({ day: c.day, kg: trend });
    } else continue;
    let p = run[i] as WeighIn;
    for (const q of run.slice(i + 1)) {
      const n = daysBetween(p.day, q.day);
      const gap = n > CHECKIN.gapDays;
      for (let j = 1; j <= n; j++) {
        trend += WEIGHT.alpha * (p.kg + ((q.kg - p.kg) * j) / n - trend);
        if (!gap) out.push({ day: addDays(p.day, j), kg: trend });
      }
      if (gap) out.push({ day: q.day, kg: trend, gap: true });
      p = q;
    }
  }
  return out;
}

/** Counted weigh-ins after a confirmed jump before the average reads as "many days" again. */
export const FRESH_STRETCH = 7;

/**
 * The confirmed weigh-in the average started again from, while its stretch is still short (fewer
 * than FRESH_STRETCH counted weigh-ins); else null. Right after a confirmed 56 the average is 56
 * too, and "it moves slowly" would say the opposite of what the screen shows.
 */
export function freshRestart(weighIns: readonly WeighIn[]): WeighIn | null {
  const counted = accepted(weighIns);
  const i = counted.findLastIndex((w) => w.status === "confirmed");
  const jump = counted[i];
  return jump && counted.length - i < FRESH_STRETCH ? jump : null;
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

/**
 * A confirmed weigh-in that is a real jump: far from the average before its day, or the first one
 * counted. A small Hồ sơ edit is confirmed too (it restarts the average), but is no jump.
 */
export function isJump(weighIns: readonly WeighIn[], w: WeighIn): boolean {
  if (!accepted(weighIns).some((x) => x.day < w.day)) return true;
  return isOutlier(w.kg, outlierRef(weighIns, w.day, w.kg));
}

/**
 * Trend change over the last 14 days; null until the current stretch is 14 days old, so a confirmed
 * jump is never read as weeks of loss or gain, nor the days of a gap nobody weighed. Null too once
 * the last weigh-in is more than CHECKIN.gapDays before `today`: the gap a weigh-in would open.
 */
export function trendRate(
  series: readonly TrendPoint[],
  today: string,
): { kgPerWeek: number; pctPerWeek: number } | null {
  const d = series.at(-1);
  if (!d || daysBetween(d.day, today) > CHECKIN.gapDays) return null;
  const from = Math.max(
    0,
    series.findLastIndex((x) => x.restart || x.gap),
  );
  const p = series.slice(from).find((x) => x.day === addDays(d.day, -WEIGHT.rateDays));
  if (!p) return null;
  const kgPerWeek = (d.kg - p.kg) / (WEIGHT.rateDays / 7);
  return { kgPerWeek, pctPerWeek: (100 * kgPerWeek) / d.kg };
}

export function isPlausibleWeight(kg: number): boolean {
  return kg >= WEIGHT.minKg && kg <= WEIGHT.maxKg;
}
