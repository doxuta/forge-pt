import { type HabitStatus, localDate, type WeekStreak } from "@forge/engine";
import { queryOptions } from "@tanstack/react-query";
import { api } from "../lib/api.ts";
import { readCopy, saveCopy } from "../lib/savedCopy.ts";
import { flushOutbox } from "./outbox.ts";

/** GET /api/stats, as `Stats` in apps/api/src/routes/progress.ts (web does not depend on @forge/api). */
export type Stats = WeekStreak & {
  /** Sessions the plan has each week; missing from a copy saved before it existed. */
  planned?: number;
  /** Done sessions in each of the last 6 weeks, oldest first; missing from an older copy. */
  lastWeeks?: Array<{ week: string; done: number }>;
  /** Null without an active program. */
  habit: HabitStatus | null;
  /** This week, Monday first: minutes of finished sessions and sports started that day. */
  days: Array<{ day: string; minutes: number }>;
  /** A measuring day; missing from a copy saved before it existed. */
  measureDue?: boolean;
};

const SAVED = "stats";

export const statsQueryOptions = queryOptions({
  queryKey: ["stats"],
  queryFn: async () => {
    // Push a just-finished session first, so it is counted.
    await flushOutbox().catch(() => {});
    const stats = await api<Stats>("/api/stats");
    // Saved for Hôm nay, which still shows this week offline (today's copy only).
    saveCopy(SAVED, { day: localDate(new Date()), stats });
    return stats;
  },
});

/** Today's stats as last fetched on this device; null for another day's copy or none. */
export function savedStats(): Stats | null {
  const saved = readCopy<{ day: string; stats: Stats }>(SAVED);
  return saved?.day === localDate(new Date()) ? saved.stats : null;
}
