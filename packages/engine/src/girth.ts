import { GIRTH, GIRTH_WINDOW } from "./constants.ts";
import { addDays, daysBetween } from "./time.ts";

/** Display order, as the owner listed them: vòng 1, 2, 3, then the shoulder and arm down, the neck, the leg down. */
export const SITES = [
  "chest",
  "waist",
  "hip",
  "shoulder",
  "arm",
  "forearm",
  "wrist",
  "neck",
  "thigh",
  "calf",
  "ankle",
] as const;
export type Site = (typeof SITES)[number];
/** Sites stored in body_measurements; the waist keeps its own log (waist_logs). */
export type GirthSite = Exclude<Site, "waist">;

export interface GirthLog {
  day: string;
  cm: number;
}

// toPrecision first: (33.3 + 33.4) / 2 is 33.349999…, which must round to 33.4 as by hand; and
// halves round away from zero, so -1.75 is -1.8 like 1.75 is 1.8.
const round1 = (x: number) =>
  Math.sign(x) * (Math.round(Number((Math.abs(x) * 10).toPrecision(12))) / 10);
const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

/** One session's value: one reading as is, the mean of two, the median of three; 0.1 cm. */
export function sessionValue(readings: readonly number[]): number | null {
  const [a, b, c] = [...readings].sort((x, y) => x - y);
  if (a === undefined || readings.length > 3) return null;
  if (b === undefined) return round1(a);
  return round1(c === undefined ? (a + b) / 2 : b);
}

/** Two readings further apart than the site allows: a third one settles it (the median). */
export function needsThird(site: Site, readings: readonly number[]): boolean {
  const [a, b] = readings;
  // Rounded first: 33.6 - 33 is 0.6000000000000014, and exactly the limit must not ask.
  return (
    readings.length === 2 &&
    a !== undefined &&
    b !== undefined &&
    round1(Math.abs(a - b)) > GIRTH[site].thirdCm
  );
}

/**
 * The reading to confirm with the user, or null: the newest log before `day` when it is at most
 * `confirmDays` old and further than `confirmCm` from `cm`; with no log before `day`, the
 * fallback (the waist typed at onboarding).
 */
export function toConfirm(
  logs: readonly GirthLog[],
  day: string,
  cm: number,
  fallbackCm: number | null,
  confirmCm: number,
  confirmDays: number,
): GirthLog | { day: null; cm: number } | null {
  let prev: GirthLog | undefined;
  for (const l of logs) if (l.day < day && (!prev || l.day > prev.day)) prev = l;
  const far = (ref: number) => round1(Math.abs(cm - ref)) > confirmCm;
  if (prev) return daysBetween(prev.day, day) <= confirmDays && far(prev.cm) ? prev : null;
  return fallbackCm !== null && far(fallbackCm) ? { day: null, cm: fallbackCm } : null;
}

/** Whether today is a measuring day: nothing measured yet, or the cadence has passed. */
export function measureDue(lastDay: string | null, today: string, cadenceDays: 3 | 7): boolean {
  return lastDay === null || daysBetween(lastDay, today) >= cadenceDays;
}

/**
 * - never: no measurement at all;
 * - skipped: none in the latest window (left out of the last sessions), or nothing taped at all
 *   within the window before today, so no "now" to speak of;
 * - new: measured lately, nothing four weeks before to compare with;
 * - up / down / same: the latest window against four weeks before, against the site's error.
 */
export type GirthState = "never" | "skipped" | "new" | "up" | "down" | "same";
export interface GirthReading {
  site: Site;
  state: GirthState;
  /** The newest log. */
  last: GirthLog | null;
  /** Mean of the latest window; null when skipped or never. */
  now: number | null;
  /** `now` minus the mean four weeks before; null unless up, down or same. */
  d4w: number | null;
}

/**
 * Each site against itself, in SITES order. The windows run back from the latest day any site
 * was measured (A): the latest is [A-13, A], the earlier one [A-41, A-28]. Means of windows, not
 * single readings, so a cadence of 3 days and one of 7 reach the same verdict; a change counts
 * from exactly the site's error (GIRTH.mdcCm) up. With A itself older than that window before
 * `today`, every measured site is skipped: a change from months ago is not "4 weeks" any more.
 */
export function readGirths(
  series: Partial<Record<Site, readonly GirthLog[]>>,
  today: string,
): GirthReading[] {
  const days = Object.values(series).flatMap((logs) => logs.map((l) => l.day));
  const latest = days.reduce<string | null>((m, d) => (m === null || d > m ? d : m), null);
  const stale = latest !== null && latest < addDays(today, -(GIRTH_WINDOW.nowDays - 1));
  return SITES.map((site): GirthReading => {
    const logs = series[site] ?? [];
    let last: GirthLog | null = null;
    for (const l of logs) if (!last || l.day > last.day) last = l;
    if (!last || latest === null) return { site, state: "never", last: null, now: null, d4w: null };
    const within = (from: number, to: number) =>
      logs
        .filter((l) => l.day >= addDays(latest, -to) && l.day <= addDays(latest, -from))
        .map((l) => l.cm);
    const { nowDays, gapDays } = GIRTH_WINDOW;
    const recent = within(0, nowDays - 1);
    const before = within(gapDays, gapDays + nowDays - 1);
    if (stale || recent.length === 0) return { site, state: "skipped", last, now: null, d4w: null };
    const now = round1(mean(recent));
    if (before.length === 0) return { site, state: "new", last, now, d4w: null };
    const d4w = round1(mean(recent) - mean(before));
    const mdc = GIRTH[site].mdcCm;
    const state = d4w >= mdc ? "up" : d4w <= -mdc ? "down" : "same";
    return { site, state, last, now, d4w };
  });
}
