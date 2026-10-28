import { DELOAD, DELOAD_EVERY_WEEKS, STALL } from "./constants.ts";
import type { Goal, Level, PlannedSession } from "./domain.ts";

const DAY_MS = 86_400_000;

/**
 * A lift has stalled when the median e1RM of its last `STALL.minExposures` points is under
 * the best earlier point by less than `STALL.minGain`, over at least `STALL.minDays`, while
 * the lifter actually showed up (`adherence` >= `STALL.minAdherence`).
 */
export function detectStall(
  points: Array<{ date: string; e1rm: number }>,
  adherence: number,
): boolean {
  if (points.length <= STALL.minExposures || adherence < STALL.minAdherence) return false;
  const sorted = [...points].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const earlier = sorted.slice(0, -STALL.minExposures);
  const last = sorted.slice(-STALL.minExposures);
  const best = Math.max(...earlier.map((p) => p.e1rm));
  const recent = last.map((p) => p.e1rm).sort((a, b) => a - b)[Math.floor(last.length / 2)];
  const spanDays = (Date.parse(last[last.length - 1].date) - Date.parse(sorted[0].date)) / DAY_MS;
  return recent < best * (1 + STALL.minGain) && spanDays >= STALL.minDays;
}

export type StallAction = "reduce" | "swap" | "keep";

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * What to do about a stalled main lift, or `null` when it has not stalled. Off a cut the Part 1
 * ladder holds: reduce first, swap once a reduce did not help. On a cut a flat e1RM is a success
 * ("keep"); only when all of the last `STALL.minExposures` points sit `STALL.cutDrop` under the
 * median of the earlier points is the load reduced, and the exercise is never swapped. The median,
 * not the best point, is the bar: the best of several noisy points runs 1–2 SD high.
 */
export function stallAction(x: {
  goal: Goal;
  points: Array<{ date: string; e1rm: number }>;
  adherence: number;
  lastStep: string | null;
}): StallAction | null {
  if (!detectStall(x.points, x.adherence)) return null;
  if (x.goal !== "lose") return x.lastStep === "reduce" ? "swap" : "reduce";
  const sorted = [...x.points].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const ref = median(sorted.slice(0, -STALL.minExposures).map((p) => p.e1rm));
  const dropped = sorted
    .slice(-STALL.minExposures)
    .every((p) => p.e1rm <= ref * (1 - STALL.cutDrop));
  return dropped ? "reduce" : "keep";
}

export function deloadDue(x: {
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

/** Pain traffic light on a 0–10 scale; pain worse the next morning or rising week over week is red. */
export function painLight(
  during: number,
  nextMorning: number | null,
  risingWeekly: boolean,
): "green" | "amber" | "red" {
  if ((nextMorning !== null && nextMorning > during) || risingWeekly || during > 5) return "red";
  return during > 2 ? "amber" : "green";
}
