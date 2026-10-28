import { targetRirFor } from "./autoreg.ts";
import type { Exercise, Reason, SetLog } from "./domain.ts";
import { declaredToE1rm, loadForTarget, sessionE1rm } from "./e1rm.ts";
import { roundToIncrement } from "./units.ts";

/** Last session's performance on one exercise (assembled from the DB in Task 13). */
export interface LastPerformance {
  loadKg: number | null;
  repRange: [number, number];
  targetRir: number;
  sets: SetLog[];
  /** Last session was this exercise's calibration session. */
  calibration: boolean;
  /** Consecutive sessions, including the last one, where most working sets fell short of the range. */
  missStreak: number;
  /** Used by the session builder only; ignored here. */
  afterBreak: boolean;
}

export interface Prescription {
  loadKg: number | null;
  repRange: [number, number];
  reason: Reason | null;
}

const PAIN_HOLD = 3;
const MAX_STEP_RATIO = 0.1;
const REPS_FIRST_EXTRA = 3;
const DECREASE_FACTOR = 0.95;
const DECREASE_AFTER_MISSES = 2;
/** Epley at r* = 12, used when a calibration set was too light to estimate from. */
const LIGHT_CALIBRATION_FACTOR = 1 + 12 / 30;

const round1 = (x: number) => Math.round(x * 10) / 10;
const round2 = (x: number) => Math.round(x * 100) / 100;

function calibrated(e1rm: number, ex: Exercise, floorKg = 0): Prescription {
  const loadKg = Math.max(
    loadForTarget(e1rm, ex.repRange[0], targetRirFor(ex), ex.incrementKg),
    floorKg,
  );
  return {
    loadKg,
    repRange: ex.repRange,
    reason: { ruleId: "calibration.first_set", params: { e1rm: round1(e1rm) } },
  };
}

/**
 * Load and rep range for the next session of an exercise.
 * Priority: pain > calibration > progression > decrease > hold.
 */
export function nextPrescription(
  last: LastPerformance | null,
  ex: Exercise,
  declared: { loadKg: number; reps: number } | null,
): Prescription {
  if (last === null) {
    const e1rm = declared ? declaredToE1rm(declared.loadKg, declared.reps) : null;
    if (e1rm === null) {
      return { loadKg: null, repRange: ex.repRange, reason: { ruleId: "calibration.first_set" } };
    }
    return calibrated(e1rm, ex);
  }

  const { loadKg, repRange } = last;
  const hold = (reason: Reason | null = null): Prescription => ({ loadKg, repRange, reason });

  const pain = Math.max(0, ...last.sets.map((s) => s.pain ?? 0));
  if (pain >= PAIN_HOLD) return hold({ ruleId: "pain.light", params: { pain } });

  if (last.calibration) {
    const e1rm = sessionE1rm(last.sets);
    if (e1rm !== null) return calibrated(e1rm, ex);
    // Every set had r* > 12: the calibration load was light, so never prescribe below it.
    if (loadKg !== null) return calibrated(loadKg * LIGHT_CALIBRATION_FACTOR, ex, loadKg);
    return hold();
  }

  const working = last.sets.filter((s) => !s.isWarmup);
  if (working.length === 0) return hold();

  const topHit = working.every(
    (s) => s.reps >= repRange[1] && s.rir !== null && s.rir >= last.targetRir,
  );
  if (topHit) {
    const repsCap = ex.repRange[1] + REPS_FIRST_EXTRA;
    const atCap = repRange[1] >= repsCap;
    const smallStep = loadKg !== null && ex.incrementKg / loadKg <= MAX_STEP_RATIO;
    if (loadKg !== null && (smallStep || atCap)) {
      const to = round2(loadKg + ex.incrementKg);
      return {
        loadKg: to,
        repRange: ex.repRange,
        reason: { ruleId: "progression.double", params: { from: loadKg, to } },
      };
    }
    // ponytail: a load-less (bodyweight) entry at the cap just holds; builder skips bodyweight anyway.
    if (atCap) return hold();
    const top = Math.min(repRange[1] + 1, repsCap);
    return {
      loadKg,
      repRange: [repRange[0], top],
      reason: { ruleId: "progression.reps_first", params: { reps: top } },
    };
  }

  const missed = working.filter((s) => s.reps < repRange[0]).length > working.length / 2;
  if (missed && last.missStreak >= DECREASE_AFTER_MISSES && loadKg !== null) {
    const to = roundToIncrement(loadKg * DECREASE_FACTOR, ex.incrementKg, "down");
    return {
      loadKg: to,
      repRange,
      reason: { ruleId: "progression.decrease", params: { from: loadKg, to } },
    };
  }

  return hold();
}
