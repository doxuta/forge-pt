import { weekStartLocal } from "./time.ts";

export interface WeekStreak {
  /** Consecutive passed weeks, counted back from last week; this week joins once it passes. */
  streakWeeks: number;
  thisWeekDone: number;
  weekTarget: number;
  totalDone: number;
}

const WEEK_MS = 7 * 86_400_000;

/** Monday date string (YYYY-MM-DD) of the week before the one starting on `weekStart`. */
function previousWeekStart(weekStart: string): string {
  return new Date(Date.parse(`${weekStart}T00:00:00Z`) - WEEK_MS).toISOString().slice(0, 10);
}

/**
 * A week (Mon-Sun, +07) passes with at least `max(1, daysPerWeek - 1)` done gym sessions.
 * An unfinished current week never breaks the streak.
 */
export function weekStreak(doneSessionStarts: Date[], daysPerWeek: number, now: Date): WeekStreak {
  const weekTarget = Math.max(1, daysPerWeek - 1);
  const perWeek = new Map<string, number>();
  for (const at of doneSessionStarts) {
    const key = weekStartLocal(at);
    perWeek.set(key, (perWeek.get(key) ?? 0) + 1);
  }
  const thisWeek = weekStartLocal(now);
  const thisWeekDone = perWeek.get(thisWeek) ?? 0;
  let streakWeeks = thisWeekDone >= weekTarget ? 1 : 0;
  // Terminates: weekTarget >= 1 and only finitely many weeks hold any session.
  let week = previousWeekStart(thisWeek);
  while ((perWeek.get(week) ?? 0) >= weekTarget) {
    streakWeeks += 1;
    week = previousWeekStart(week);
  }
  return { streakWeeks, thisWeekDone, weekTarget, totalDone: doneSessionStarts.length };
}
