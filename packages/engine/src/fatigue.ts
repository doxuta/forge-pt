import { DELOAD, DELOAD_EVERY_WEEKS, STALL, STALL_ANY_LEVEL, type StallRule } from "./constants.ts";
import type { Goal, Level, PainKind, PlannedSession, SetLog } from "./domain.ts";
import { localMidnight, weekStartLocal } from "./time.ts";

const DAY_MS = 86_400_000;

/**
 * A lift has stalled when a least-squares line through ln(e1RM) over the window gains less than
 * `rule.minGain` from its first to its last point (advanced: a negative bar, so only a fall), over
 * at least `rule.minExposures` points and `rule.minDays`, while the lifter actually showed up
 * (`adherence` >= `STALL_ANY_LEVEL.minAdherence`). The rule is the lifter's level's (`STALL`).
 * A fit over the whole span, not a point-to-point comparison, so one rep (~2.5 % of e1RM near 10
 * reps) or the e1RM dip at a double-progression load step does not read as a stall (audit CODE-3).
 */
export function detectStall(
  points: Array<{ date: string; e1rm: number }>,
  adherence: number,
  rule: StallRule,
): boolean {
  if (points.length < rule.minExposures || adherence < STALL_ANY_LEVEL.minAdherence) return false;
  const t0 = Math.min(...points.map((p) => Date.parse(p.date)));
  const xs = points.map((p) => (Date.parse(p.date) - t0) / DAY_MS);
  const ys = points.map((p) => Math.log(p.e1rm));
  const spanDays = Math.max(...xs);
  if (spanDays < rule.minDays) return false;
  const mx = xs.reduce((a, b) => a + b) / xs.length;
  const my = ys.reduce((a, b) => a + b) / ys.length;
  let sxy = 0;
  let sxx = 0;
  for (const [i, x] of xs.entries()) {
    sxy += (x - mx) * (ys[i] - my);
    sxx += (x - mx) ** 2;
  }
  return Math.exp((sxy / sxx) * spanDays) - 1 < rule.minGain;
}

export type StallAction = "reduce" | "swap" | "keep";

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** The run at the window's top load, when the newest point is at it; otherwise every point. */
function sinceTopLoad<P extends { date: string; loadKg?: number | null }>(points: P[]): P[] {
  const sorted = [...points].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const loads = sorted.map((p) => p.loadKg ?? null);
  if (loads.includes(null)) return points;
  const top = Math.max(...(loads as number[]));
  return loads.at(-1) === top ? sorted.slice(loads.indexOf(top)) : points;
}

/**
 * What to do about a stalled main lift, or `null` when it has not stalled. Off a cut the Part 1
 * ladder holds: reduce first, swap once a reduce did not help. On a cut a flat e1RM is a success
 * ("keep"); only when all of the last `cutPoints` points sit `cutDrop` (STALL_ANY_LEVEL) under the
 * median of the earlier points is the load reduced, and the exercise is never swapped. The median,
 * not the best point, is the bar: the best of several noisy points runs 1–2 SD high.
 *
 * A load step is progress, and a restarted window can be so short (3 points over 14 days) that the
 * e1RM dip right after the step decides the fit. So a lift still at its top load is also read from
 * its first session at that load, and only what both readings call a stall counts: the second
 * reading can only take an action away, never add one. A step the lifter came back down from is
 * no progress: the whole window is judged.
 */
export function stallAction(x: {
  level: Level;
  goal: Goal;
  points: Array<{ date: string; e1rm: number; loadKg?: number | null }>;
  adherence: number;
  lastStep: string | null;
}): StallAction | null {
  const rule = STALL[x.level];
  if (!detectStall(x.points, x.adherence, rule)) return null;
  if (!detectStall(sinceTopLoad(x.points), x.adherence, rule)) return null;
  if (x.goal !== "lose") return x.lastStep === "reduce" ? "swap" : "reduce";
  // A cut needs earlier points to measure a drop against; with none, nothing is judged yet.
  const { cutPoints, cutDrop } = STALL_ANY_LEVEL;
  if (x.points.length <= cutPoints) return null;
  const sorted = [...x.points].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const ref = median(sorted.slice(0, -cutPoints).map((p) => p.e1rm));
  const dropped = sorted.slice(-cutPoints).every((p) => p.e1rm <= ref * (1 - cutDrop));
  return dropped ? "reduce" : "keep";
}

/**
 * The done sessions that make a local week (Monday to Sunday) a trained week for the scheduled
 * deload: half the plan's sessions rounded up, and 2 at least (3 of 5, 2 of 4). A Forge choice
 * (audit 2026-11-11, finding 4): the deload answers fatigue built up over hard weeks, and one
 * session a week builds none, so six such weeks must not earn a light week.
 */
export const trainedWeekSessions = (plannedPerWeek: number): number =>
  Math.max(2, Math.ceil(plannedPerWeek / 2));

/**
 * `weeksSinceDeload` for deloadDue: the trained weeks since `from` (the last deload's end, the
 * first program's start, or the return from the last 7+ days with no session, which counts as a
 * deload itself). Only whole weeks before `thisWeek` (its Monday) count, so a deload still starts
 * on a Monday and lasts its week. `sessionDays` are local dates of done sessions; days before
 * `from` are left out.
 */
export function trainedWeeks(x: {
  sessionDays: readonly string[];
  from: string;
  thisWeek: string;
  minSessions: number;
}): number {
  const perWeek = new Map<string, number>();
  for (const day of x.sessionDays) {
    const week = weekStartLocal(localMidnight(day));
    if (day >= x.from && week < x.thisWeek) perWeek.set(week, (perWeek.get(week) ?? 0) + 1);
  }
  return [...perWeek.values()].filter((n) => n >= x.minSessions).length;
}

export function deloadDue(x: {
  /** Trained weeks since the last deload (trainedWeeks), not calendar weeks. */
  weeksSinceDeload: number;
  level: Level;
  stalledMainLifts: number;
  jointPain: boolean;
  fatigue: boolean;
}): { due: boolean; reason: "deload.scheduled" | "deload.reactive" | null } {
  if (x.weeksSinceDeload >= DELOAD_EVERY_WEEKS[x.level])
    return { due: true, reason: "deload.scheduled" };
  if (x.stalledMainLifts >= 2 && (x.jointPain || x.fatigue))
    return { due: true, reason: "deload.reactive" };
  return { due: false, reason: null };
}

/** Deload week: 60% of the sets (min 1), RIR +2 (min 3, plyo `null` stays `null`), same loads. */
export function applyDeload(s: PlannedSession): PlannedSession {
  return {
    ...s,
    deload: true,
    exercises: s.exercises.map((e) => ({
      ...e,
      sets: e.sets
        .slice(0, Math.max(1, Math.round(e.sets.length * DELOAD.setFactor)))
        .map((set) => ({
          ...set,
          targetRir:
            set.targetRir === null
              ? null
              : Math.max(DELOAD.minRir, set.targetRir + DELOAD.rirDelta),
        })),
    })),
  };
}

/**
 * The first session after a day marked ill: loads at 90 % and each set stopped 1 rep earlier, as
 * the 14-day break step. A Forge choice: no trial measures the first session back from a cold.
 */
export const ILLNESS_RETURN = {
  loadFactor: 0.9,
  volumeFactor: 1,
  rirDelta: 1,
  weeks: 0,
  restartNovice: false,
} as const;

/** A night shorter than this (minutes) offers an easier session the next day. A Forge choice. */
export const SHORT_SLEEP_MINUTES = 360;

/** Why Forge offers an easier session today; the lifter chooses, nothing is forced. */
export type Readiness = { reason: "short_sleep"; minutes: number } | { reason: "sick" };

/** Today's offer from last night's logged sleep and today's sick mark (ill wins over sleep). */
export function readinessToday(x: {
  sleepMinutes: number | null;
  sickToday: boolean;
}): Readiness | null {
  if (x.sickToday) return { reason: "sick" };
  if (x.sleepMinutes !== null && x.sleepMinutes < SHORT_SLEEP_MINUTES)
    return { reason: "short_sleep", minutes: x.sleepMinutes };
  return null;
}

/**
 * "Tập nhẹ hơn" (readiness.easy): main and secondary loads at 90 %, each set stopped 1 rep
 * earlier, and one set fewer per exercise from 3 sets. The illness.return numbers plus the set;
 * a Forge choice, no trial doses the session after a short night.
 */
export const READINESS_EASY = { ...ILLNESS_RETURN, setsLess: 1, minSetsToCut: 3 } as const;

/** Ramp-back after a gap since the last session; 90+ days restarts the novice calibration. */
export function breakAdjustment(daysSinceLast: number): {
  loadFactor: number;
  volumeFactor: number;
  rirDelta: number;
  weeks: number;
  restartNovice: boolean;
} {
  const restartNovice = daysSinceLast >= 90;
  if (daysSinceLast >= 28)
    return { loadFactor: 0.8, volumeFactor: 0.7, rirDelta: 1, weeks: 2, restartNovice };
  if (daysSinceLast >= 14)
    return { loadFactor: 0.9, volumeFactor: 1, rirDelta: 1, weeks: 1, restartNovice };
  return { loadFactor: 1, volumeFactor: 1, rirDelta: 0, weeks: 0, restartNovice };
}

/**
 * A lift that was only out of the plan while training went on (its slot came up late, a rotation,
 * a swap) is eased from this many days away: under it the lift is planned as ever, steps included.
 * A Forge choice: the same muscles were trained meanwhile, and strength holds through 3 to 4 weeks
 * even with no training at all (Bosquet 2013), so someone who trains twice a week on a five-day
 * programme, each lift coming up every 15 to 20 days, must still progress.
 */
export const LIFT_AWAY_DAYS = 28;

/** Unanswered pain flags the muscles from this level up: the red light (above 5). */
const PAIN_FLAG_MIN = 6;

/**
 * Long-standing pain from this level up is treated as new pain: "stable and tolerable" does not
 * reach 8 of 10, and Smith 2017 only supports modifying with tolerable pain. A Forge choice.
 */
export const CHRONIC_PAIN_CEILING = 8;

/** New pain (above 0): answered "new", or answered "long-standing" at or above the ceiling. */
export function isNewPain(pain: number | null, kind: PainKind | null | undefined): boolean {
  const level = pain ?? 0;
  return level > 0 && (kind === "acute" || (kind === "chronic" && level >= CHRONIC_PAIN_CEILING));
}

/** From this level the session asks "Đau ở đâu?": the yellow light, where the lifter can tell. */
export const PAIN_SITE_MIN = 3;

/**
 * Whether a logged pain flags the area for 7 days, so the builder avoids it: the joint it was
 * located at, or else the exercise's primary and secondary muscles (painAreas in @forge/content).
 * New pain (new injury, swelling, rising, numbness or weakness, sharp; or long-standing at 8 or
 * more) does at any level; long-standing stable pain below the ceiling never does: progression
 * lightens the lift instead (Smith 2017, BJSM). With the kind unanswered, a named joint counts
 * from the level the question is asked (the lifter said where, and was told it is spared);
 * otherwise the old red rule holds.
 */
export function painFlagsMuscles(log: Pick<SetLog, "pain" | "painKind" | "painSite">): boolean {
  if (log.painKind) return isNewPain(log.pain, log.painKind);
  const named = log.painSite && log.painSite !== "unknown";
  return (log.pain ?? 0) >= (named ? PAIN_SITE_MIN : PAIN_FLAG_MIN);
}

/** Pain traffic light on a 0–10 scale; pain worse the next morning or rising week over week is red. */
export function painLight(
  during: number,
  nextMorning: number | null,
  risingWeekly: boolean,
): "green" | "amber" | "red" {
  if ((nextMorning !== null && nextMorning > during) || risingWeekly || during > 5) return "red";
  return during > 2 ? "amber" : "green";
}
