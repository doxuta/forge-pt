import { addDays, daysBetween, localMidnight, weekStartLocal } from "./time.ts";

// Tiến độ's year grid: one cell a day, darker the more of the four daily things was done.

/** What a day holds, as bits of one number. */
export const DONE = { weigh: 1, eat: 2, sleep: 4, train: 8 } as const;
export type DoneKind = keyof typeof DONE;

/** The grid reaches back this many weeks at most, the current one included. */
export const YEAR_WEEKS = 53;
/** And never fewer than what a large phone's card shows without scrolling. */
export const YEAR_MIN_WEEKS = 21;

export interface YearView {
  /** The Monday the grid starts on. */
  start: string;
  /** Bits of DONE for each day from `start` to today. */
  days: number[];
}

/** How many of the four a day holds (0 to 4): the cell's shade. */
export const doneCount = (bits: number) =>
  Object.values(DONE).reduce((n, bit) => n + (bits & bit ? 1 : 0), 0);

/**
 * The grid for `today` from the days each thing was done on. It starts on the Monday of the first
 * day anything was done, so a new user is not shown a year of empty cells, but no later than
 * YEAR_MIN_WEEKS and no earlier than YEAR_WEEKS ago.
 */
export function yearView(today: string, done: Record<DoneKind, readonly string[]>): YearView {
  const monday = weekStartLocal(localMidnight(today));
  const earliest = addDays(monday, -7 * (YEAR_WEEKS - 1));
  const latest = addDays(monday, -7 * (YEAR_MIN_WEEKS - 1));
  const all = Object.values(done).flat();
  const first = all.length === 0 ? latest : all.reduce((a, b) => (a < b ? a : b));
  const firstMonday = weekStartLocal(localMidnight(first));
  const start = firstMonday < earliest ? earliest : firstMonday > latest ? latest : firstMonday;
  const days = new Array<number>(daysBetween(start, today) + 1).fill(0);
  for (const kind of Object.keys(DONE) as DoneKind[])
    for (const day of done[kind]) {
      const i = daysBetween(start, day);
      if (i >= 0 && i < days.length) days[i] = (days[i] as number) | DONE[kind];
    }
  return { start, days };
}
