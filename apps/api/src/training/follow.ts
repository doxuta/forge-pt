import { type Db, dayFlags, sleepLogs, weighIns } from "@forge/db";
import {
  addDays,
  type FollowHistory,
  type GirthLog,
  type InBodyScan,
  localDate,
  MACROS,
  type Muscle,
  type PlannedSession,
  type Site,
} from "@forge/engine";
import { and, asc, eq, gte } from "drizzle-orm";
import { loadTargets } from "../nutrition/targets.ts";
import { foodDaysFor } from "../routes/progress.ts";

/** A focus item's key ends in its muscle: `${slot}:focus:${m}`. */
const FOCUS_ITEM = /:focus:([a-z_]+)$/;

/**
 * What §8's replay reads (followFocus), from `from` on: weigh-ins, food against each day's
 * targets, sleep, day flags, the done sessions' days and the working sets of their focus items.
 */
export async function loadFollowHistory(
  db: Db,
  userId: string,
  at: Date,
  x: {
    from: string;
    today: string;
    profile: FollowHistory["profile"];
    programStart: string;
    noHighProtein: boolean;
    scans: readonly InBodyScan[];
    girths: Partial<Record<Site, readonly GirthLog[]>>;
    sessions: ReadonlyArray<{
      status: string;
      startedAt: Date;
      plan: PlannedSession;
      logs: ReadonlyArray<{
        exerciseId: string;
        swappedFrom: string | null;
        isWarmup: boolean;
        loadKg: number | null;
        reps: number;
        rir: number | null;
      }>;
    }>;
  },
): Promise<FollowHistory> {
  const days: string[] = [];
  for (let d = x.from; d < x.today; d = addDays(d, 1)) days.push(d);
  const [{ rateSwitch, goalSwitch }, weighs, foodDays, sleep, flags] = await Promise.all([
    loadTargets(db, userId, at),
    db
      .select({ day: weighIns.day, kg: weighIns.kg, status: weighIns.status })
      .from(weighIns)
      .where(and(eq(weighIns.userId, userId), gte(weighIns.day, x.from)))
      .orderBy(asc(weighIns.day)),
    // Only days before today: `today` is never in `days`, so its target is not read.
    foodDaysFor(db, userId, at, { day: x.today, kcal: 0, proteinG: 0 }, days),
    db
      .select({
        day: sleepLogs.day,
        bedTime: sleepLogs.bedTime,
        wakeTime: sleepLogs.wakeTime,
        minutes: sleepLogs.minutes,
      })
      .from(sleepLogs)
      .where(and(eq(sleepLogs.userId, userId), gte(sleepLogs.day, x.from))),
    db
      .select({ day: dayFlags.day })
      .from(dayFlags)
      .where(and(eq(dayFlags.userId, userId), gte(dayFlags.day, x.from))),
  ]);
  const done = x.sessions.filter((s) => s.status === "done");
  const focusSets: FollowHistory["focusSets"] = {};
  for (const s of done) {
    const day = localDate(s.startedAt);
    for (const pe of s.plan.exercises) {
      const m = FOCUS_ITEM.exec(pe.itemKey)?.[1] as Muscle | undefined;
      if (!m) continue;
      const sets = s.logs
        .filter(
          (l) => !l.isWarmup && (l.exerciseId === pe.exerciseId || l.swappedFrom === pe.exerciseId),
        )
        .map((l) => ({
          day,
          exerciseId: l.exerciseId,
          loadKg: l.loadKg,
          reps: l.reps,
          rir: l.rir,
          deload: s.plan.deload,
        }));
      focusSets[m] = [...(focusSets[m] ?? []), ...sets];
    }
  }
  return {
    profile: x.profile,
    programStart: x.programStart,
    proteinGPerKg: x.noHighProtein ? MACROS.proteinGPerKg.kidney : MACROS.proteinGPerKg.gain,
    rateSwitch,
    goalSwitch,
    scans: x.scans,
    weighIns: weighs,
    foodDays,
    sleep,
    girths: x.girths,
    trainedDays: done.map((s) => localDate(s.startedAt)),
    flaggedDays: flags.map((f) => f.day),
    focusSets,
  };
}
