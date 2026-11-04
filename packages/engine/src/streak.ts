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

/**
 * The sessions a week asks for: `max(1, d - 1)`, less d / 7 of a session for each day it cannot be
 * asked of (marked ill or away, or before the first program), rounded per week. May be 0 or below:
 * the week then asks for nothing. The streak, Tuần qua and the habit pace all read it.
 */
export const weekSessionTarget = (daysPerWeek: number, offDays: number): number =>
  Math.max(1, daysPerWeek - 1) - Math.round((offDays * daysPerWeek) / 7);

/**
 * A week against that target: met with enough done, never less than one, so marking days can only
 * help (a marked week that was trained still counts); "off" with nothing asked and nothing done,
 * which neither breaks nor extends a streak.
 */
export function weekMark(done: number, target: number): "met" | "short" | "off" {
  if (target <= 0 && done === 0) return "off";
  return done >= Math.max(1, target) ? "met" : "short";
}

/** A program as the week targets read it: in force from `from` (local day) until the next one's. */
export type ProgramSpan = { from: string; daysPerWeek: number };

/**
 * The training days a stretch [from, to) was planned at: the lowest of the programs in force in
 * any part of it, as a change mid-week lowers the rest of that week (spec, Ngày tập dự kiến). A
 * stretch before the first program reads the first; null with no program. `spans` oldest first.
 */
export function plannedDays(
  spans: readonly ProgramSpan[],
  from: string,
  to: string,
): number | null {
  const inForce = spans.filter((s, i) => {
    const next = spans[i + 1]?.from;
    return s.from < to && (next === undefined || (next > from && next > s.from));
  });
  const days = (inForce.length > 0 ? inForce : spans.slice(0, 1)).map((s) => s.daysPerWeek);
  return days.length > 0 ? Math.min(...days) : null;
}

/** Monday date string (YYYY-MM-DD) of the week before the one starting on `weekStart`. */
function previousWeekStart(weekStart: string): string {
  return new Date(Date.parse(`${weekStart}T00:00:00Z`) - WEEK_MS).toISOString().slice(0, 10);
}

/**
 * A week (Mon-Sun, +07) passes with at least `max(1, d - 1)` done gym sessions, d being the days
 * of the plan that week (`daysOfWeek`, by its Monday): a schedule changed today never rescores the
 * weeks before it. `daysPerWeek` is today's plan, the target the screens state.
 * An unfinished current week never breaks the streak. Days marked ill, away or another break
 * (`flaggedDays`, YYYY-MM-DD) are not missed sessions: see weekSessionTarget and weekMark.
 */
export function weekStreak(
  doneSessionStarts: Date[],
  daysPerWeek: number,
  now: Date,
  flaggedDays: readonly string[] = [],
  daysOfWeek: (weekStart: string) => number = () => daysPerWeek,
): WeekStreak {
  const weekTarget = weekSessionTarget(daysPerWeek, 0);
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
  const markOf = (week: string) =>
    weekMark(perWeek.get(week) ?? 0, weekSessionTarget(daysOfWeek(week), flagged.get(week) ?? 0));
  const thisWeek = weekStartLocal(now);
  const thisWeekDone = perWeek.get(thisWeek) ?? 0;
  let streakWeeks = markOf(thisWeek) === "met" ? 1 : 0;
  // Terminates: only finitely many weeks hold a flag or a session, and any other week is short.
  for (let week = previousWeekStart(thisWeek); ; week = previousWeekStart(week)) {
    const mark = markOf(week);
    if (mark === "off") continue;
    if (mark === "short") break;
    streakWeeks += 1;
  }
  return { streakWeeks, thisWeekDone, weekTarget, totalDone: doneSessionStarts.length };
}
