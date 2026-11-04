import type { Reason } from "./domain.ts";
import { weekSessionTarget } from "./streak.ts";
import { addDays, daysBetween, localMidnight, weekStartLocal } from "./time.ts";

/** A state, never a count: the app must not say how many sessions were missed. */
export type MissState = "none" | "once" | "twice_plus";

export interface HabitStatus {
  expectedToday: boolean;
  trainedToday: boolean;
  missState: MissState;
  reasons: Reason[];
}

const LOOKBACK_DAYS = 14;

/**
 * A day is expected when skipping it would leave the week behind an even pace, capped at the
 * weekStreak target of its week (`weekSessionTarget`: `max(1, d − 1)`, less d/7 per day of that
 * week marked ill or away, so a week the streak lowers to 0 has no expected day).
 * d = 4 → thresholds 0,1,1,2,2,3,3; d = 5 → 0,1,2,2,3,4,4 (Monday is never expected).
 * The pace counts training days (two sessions on one day are one day) and earns d/7 per day only
 * on days not marked: a week back from a trip is paced from its first day home, as a program that
 * starts mid-week is paced from its first day, and the sessions of a sick stretch are never owed
 * afterwards. The cap counts done sessions, as `weekStreak` does, so a week the app calls met never
 * has an expected day.
 * Whether `day` itself was trained does not matter here.
 */
export function expectedOn(
  day: string,
  trainedDays: readonly string[],
  daysPerWeek: number,
  programStart = "",
  excusedDays: readonly string[] = [],
): boolean {
  const weekStart = weekStartLocal(localMidnight(day));
  const weekEnd = addDays(weekStart, 7);
  const paceFrom = programStart > weekStart ? programStart : weekStart;
  const excused = [...new Set(excusedDays)].filter((e) => e >= weekStart && e < weekEnd);
  // Monday (or the program's first day) = 1; days marked ill or away earn no pace.
  const weekday =
    daysBetween(paceFrom, day) + 1 - excused.filter((e) => e >= paceFrom && e <= day).length;
  const before = trainedDays.filter((t) => t >= weekStart && t < day);
  return (
    before.length < weekSessionTarget(daysPerWeek, excused.length) &&
    new Set(before).size < Math.floor((daysPerWeek * weekday) / 7)
  );
}

/**
 * Walks back from yesterday to `since` (at most 14 days), stopping at a trained day or a second miss.
 * `trainedDays` holds one entry per session; `since` is the day after the program started.
 */
export function habitStatus(x: {
  trainedDays: readonly string[];
  daysPerWeek: number;
  today: string;
  since: string;
  /** Days marked ill or away: never a miss, the walk steps over them, and they lower their week. */
  excusedDays?: readonly string[];
}): HabitStatus {
  const trained = new Set(x.trainedDays);
  const excused = new Set(x.excusedDays ?? []);
  const start = addDays(x.since, -1);
  const expected = (day: string) =>
    expectedOn(day, x.trainedDays, x.daysPerWeek, start, x.excusedDays);
  const oldest = addDays(x.today, -LOOKBACK_DAYS);
  let misses = 0;
  for (
    let day = addDays(x.today, -1);
    day >= x.since && day >= oldest && misses < 2;
    day = addDays(day, -1)
  ) {
    if (trained.has(day)) break;
    if (excused.has(day)) continue;
    if (expected(day)) misses += 1;
  }
  const missState: MissState = misses === 0 ? "none" : misses === 1 ? "once" : "twice_plus";
  const trainedToday = trained.has(x.today);
  return {
    expectedToday: !trainedToday && !excused.has(x.today) && expected(x.today),
    trainedToday,
    missState,
    reasons:
      missState === "none"
        ? []
        : [
            { ruleId: missState === "once" ? "habit.missed_once" : "habit.never_miss_twice" },
            { ruleId: "habit.minimum_session" },
          ],
  };
}
