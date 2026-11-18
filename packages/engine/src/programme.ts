import { addDays, localMidnight, weekStartLocal } from "./time.ts";

/**
 * When Forge offers a programme of fewer days (round 3, idea 2). All Forge's choices, no trial
 * behind them: two weeks so one bad week is not read as a habit, half the plan so a week one
 * session short (the streak's own slack) never triggers it, and a week with 3 or more days marked
 * ill or away says nothing about the plan. `keepDays`: how long "Giữ" hides the card.
 */
export const PROGRAMME_SUGGEST = { weeks: 2, share: 0.5, offDays: 3, keepDays: 28 } as const;

/** The programme offered, and the two weeks it was read from, older first. */
export interface ProgrammeSuggestion {
  /** Days a week of the programme offered. */
  days: 2 | 3;
  /** Days a week of the plan now. */
  planned: number;
  weeks: Array<{ weekStart: string; done: number }>;
}

/**
 * A programme matching the sessions really done, or null. Read from the last two complete weeks
 * (Monday to Sunday, +07): when together they hold at most half the planned sessions, the offer
 * is 2 days a week, or 3 when the average was over 2. Never the plan's own days or more: Forge
 * does not suggest upward. A week with 3 or more days marked ill or away, or before the programme
 * started (a plan changed since is not judged on the old one's weeks), is left out, and then
 * nothing is offered. Only an offer: the plan changes when the lifter saves it.
 */
export function suggestProgramme(x: {
  /** Local day (YYYY-MM-DD). */
  today: string;
  daysPerWeek: number;
  /** Local day the active programme started. */
  programStart: string;
  /** Local days of the done sessions, one entry each. */
  sessionDays: readonly string[];
  /** Days marked ill, away or another break. */
  flaggedDays: readonly string[];
}): ProgrammeSuggestion | null {
  const thisWeek = weekStartLocal(localMidnight(x.today));
  const flagged = new Set(x.flaggedDays);
  const weeks = Array.from({ length: PROGRAMME_SUGGEST.weeks }, (_, i) => {
    const weekStart = addDays(thisWeek, -7 * (PROGRAMME_SUGGEST.weeks - i));
    const days = Array.from({ length: 7 }, (_, d) => addDays(weekStart, d));
    return {
      weekStart,
      done: x.sessionDays.filter((s) => s >= weekStart && s <= (days[6] as string)).length,
      off: days.filter((d) => flagged.has(d) || d < x.programStart).length,
    };
  });
  if (weeks.some((w) => w.off >= PROGRAMME_SUGGEST.offDays)) return null;
  const done = weeks.reduce((n, w) => n + w.done, 0);
  if (done > x.daysPerWeek * weeks.length * PROGRAMME_SUGGEST.share) return null;
  const days = done / weeks.length > 2 ? 3 : 2;
  if (days >= x.daysPerWeek) return null;
  return {
    days,
    planned: x.daysPerWeek,
    weeks: weeks.map(({ weekStart, done }) => ({ weekStart, done })),
  };
}
