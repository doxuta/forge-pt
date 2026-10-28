import type { Reason } from "./domain.ts";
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
 * A day is expected when skipping it would leave the week behind an even pace,
 * capped at the forgiving weekly target `max(1, d − 1)` (the `weekStreak` target).
 * d = 4 → thresholds 0,1,1,2,2,3,3; d = 5 → 0,1,2,2,3,4,4 (Monday is never expected).
 * Whether `day` itself was trained does not matter here.
 */
export function expectedOn(
  day: string,
  trainedDays: readonly string[],
  daysPerWeek: number,
): boolean {
  const weekStart = weekStartLocal(localMidnight(day));
  const weekday = daysBetween(weekStart, day) + 1; // Monday = 1 … Sunday = 7
  // Count training days, not sessions: two sessions on one day are one day.
  let doneBefore = 0;
  for (const t of new Set(trainedDays)) if (t >= weekStart && t < day) doneBefore += 1;
  return (
    doneBefore < Math.min(Math.floor((daysPerWeek * weekday) / 7), Math.max(1, daysPerWeek - 1))
  );
}

/** Walks back from yesterday to `since` (at most 14 days), stopping at a trained day or a second miss. */
export function habitStatus(x: {
  trainedDays: readonly string[];
  daysPerWeek: number;
  today: string;
  since: string;
}): HabitStatus {
  const trained = new Set(x.trainedDays);
  const oldest = addDays(x.today, -LOOKBACK_DAYS);
  let misses = 0;
  for (
    let day = addDays(x.today, -1);
    day >= x.since && day >= oldest && misses < 2;
    day = addDays(day, -1)
  ) {
    if (trained.has(day)) break;
    if (expectedOn(day, x.trainedDays, x.daysPerWeek)) misses += 1;
  }
  const missState: MissState = misses === 0 ? "none" : misses === 1 ? "once" : "twice_plus";
  const trainedToday = trained.has(x.today);
  return {
    expectedToday: !trainedToday && expectedOn(x.today, x.trainedDays, x.daysPerWeek),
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
