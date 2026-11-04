import { localMidnight, weekStartLocal } from "./time.ts";

export interface WeekStreak {
  /** Consecutive passed weeks, counted back from last week; this week joins once it passes. */
  streakWeeks: number;
  thisWeekDone: number;
  /**
   * The plan's sessions that keep the streak, as every screen states it. A week with days marked
   * ill or away needs fewer (see weekStreak), which only the count itself reads.
   * ponytail: in such a week the screens under-promise (they still say the plan's number). To show
   * the lowered target, move Hôm nay's Highlights and SummaryCard, /api/week (Tuần's footer) and
   * the assistant's line together, each with its own words for a target of 0.
   */
  weekTarget: number;
  totalDone: number;
}

const WEEK_MS = 7 * 86_400_000;

/** Monday date string (YYYY-MM-DD) of the week before the one starting on `weekStart`. */
function previousWeekStart(weekStart: string): string {
  return new Date(Date.parse(`${weekStart}T00:00:00Z`) - WEEK_MS).toISOString().slice(0, 10);
}

/**
 * Sessions that keep the streak in a week with `flaggedInWeek` days marked ill or away: each takes
 * daysPerWeek / 7 of a session off `max(1, daysPerWeek - 1)`, rounded once per week. 0 or less: the
 * week asks for nothing. Shared by weekStreak and the habit's expected days (habit.ts expectedOn).
 */
export function weekTargetFor(daysPerWeek: number, flaggedInWeek = 0): number {
  return Math.max(1, daysPerWeek - 1) - Math.round((flaggedInWeek * daysPerWeek) / 7);
}

/**
 * A week (Mon-Sun, +07) passes with at least `max(1, daysPerWeek - 1)` done gym sessions.
 * An unfinished current week never breaks the streak. Days marked ill, away or another break
 * (`flaggedDays`, YYYY-MM-DD) are not missed sessions: each takes daysPerWeek / 7 of a session off
 * its week's target (rounded per week), and a week whose target falls to 0 neither breaks nor
 * extends the streak.
 */
export function weekStreak(
  doneSessionStarts: Date[],
  daysPerWeek: number,
  now: Date,
  flaggedDays: readonly string[] = [],
): WeekStreak {
  const weekTarget = weekTargetFor(daysPerWeek);
  const perWeek = new Map<string, number>();
  for (const at of doneSessionStarts) {
    const key = weekStartLocal(at);
    perWeek.set(key, (perWeek.get(key) ?? 0) + 1);
  }
  const flagged = new Map<string, number>();
  for (const day of new Set(flaggedDays)) {
    const key = weekStartLocal(localMidnight(day));
    flagged.set(key, (flagged.get(key) ?? 0) + 1);
  }
  const targetOf = (week: string) => weekTargetFor(daysPerWeek, flagged.get(week));
  const thisWeek = weekStartLocal(now);
  const thisWeekDone = perWeek.get(thisWeek) ?? 0;
  const thisTarget = targetOf(thisWeek);
  let streakWeeks = thisTarget > 0 && thisWeekDone >= thisTarget ? 1 : 0;
  // Terminates: only finitely many weeks hold a flag or a session, and any other week's target
  // is weekTarget >= 1.
  for (let week = previousWeekStart(thisWeek); ; week = previousWeekStart(week)) {
    const target = targetOf(week);
    if (target <= 0) continue;
    if ((perWeek.get(week) ?? 0) < target) break;
    streakWeeks += 1;
  }
  return { streakWeeks, thisWeekDone, weekTarget, totalDone: doneSessionStarts.length };
}
