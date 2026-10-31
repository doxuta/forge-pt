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
  /** The load before the first session after a sick day eased it; null when not eased. */
  easedFrom?: number | null;
}

export interface Prescription {
  loadKg: number | null;
  repRange: [number, number];
  reason: Reason | null;
}

const PAIN_HOLD = 3;
const PAIN_RED_ABOVE = 5;
const CHRONIC_PAIN_FACTOR = 0.9;
const MAX_STEP_RATIO = 0.1;
const REPS_FIRST_EXTRA = 3;
const DECREASE_FACTOR = 0.95;
const DECREASE_AFTER_MISSES = 2;
/** Epley at r* = 12, used when a calibration set was too light to estimate from. */
const LIGHT_CALIBRATION_FACTOR = 1 + 12 / 30;

const round1 = (x: number) => Math.round(x * 10) / 10;
const round2 = (x: number) => Math.round(x * 100) / 100;

/**
 * Load for the bottom of the rep range at `targetRir`, never below `floorKg` nor one machine step
 * (a light lift would otherwise round down to 0 kg).
 */
function calibrated(e1rm: number, ex: Exercise, targetRir: number, floorKg = 0): Prescription {
  const loadKg = Math.max(
    loadForTarget(e1rm, ex.repRange[0], targetRir, ex.incrementKg),
    floorKg,
    ex.incrementKg,
  );
  return {
    loadKg,
    repRange: ex.repRange,
    reason: { ruleId: "calibration.first_set", params: { e1rm: round1(e1rm) } },
  };
}

/**
 * Load and rep range for the next session of an exercise.
 * Priority: pain (long-standing: hold or ~10 % lighter; otherwise hold) > calibration > progression
 * > decrease > hold.
 * `targetRir` is the RIR the session will actually ask for (the builder raises it for deload,
 * a return from a break and moderate-only); a calibrated load is chosen for that RIR.
 */
export function nextPrescription(
  last: LastPerformance | null,
  ex: Exercise,
  declared: { loadKg: number; reps: number } | null,
  targetRir = targetRirFor(ex),
): Prescription {
  if (last === null) {
    const e1rm = declared ? declaredToE1rm(declared.loadKg, declared.reps) : null;
    if (e1rm === null) {
      return { loadKg: null, repRange: ex.repRange, reason: { ruleId: "calibration.first_set" } };
    }
    return calibrated(e1rm, ex, targetRir);
  }

  const { loadKg, repRange } = last;
  const hold = (reason: Reason | null = null): Prescription => ({ loadKg, repRange, reason });

  const worst = last.sets.reduce<SetLog | null>(
    (w, s) => ((s.pain ?? 0) > (w?.pain ?? 0) ? s : w),
    null,
  );
  const pain = worst?.pain ?? 0;
  if (pain >= PAIN_HOLD && worst?.painKind === "chronic") {
    // Long-standing pain: keep the lift and lighten it (Smith 2017, BJSM); red pain takes ~10 % off,
    // and double progression then brings the load back one small step at a time.
    const reason: Reason = { ruleId: "pain.chronic", params: { pain } };
    if (pain <= PAIN_RED_ABOVE || loadKg === null) return hold(reason);
    const lighter = roundToIncrement(loadKg * CHRONIC_PAIN_FACTOR, ex.incrementKg, "down");
    return { loadKg: lighter > 0 ? lighter : loadKg, repRange, reason };
  }
  if (pain >= PAIN_HOLD) return hold({ ruleId: "pain.light", params: { pain } });

  // The session after a sick day was eased on purpose: done within the range, the next one goes
  // straight back to the load from before, instead of rebuilding a step at a time.
  if (last.easedFrom != null && loadKg !== null && last.easedFrom > loadKg) {
    const working = last.sets.filter((s) => !s.isWarmup);
    const short = working.filter((s) => s.reps < repRange[0]).length * 2 > working.length;
    if (!short)
      return {
        loadKg: last.easedFrom,
        repRange,
        reason: { ruleId: "progression.double", params: { from: loadKg, to: last.easedFrom } },
      };
  }

  if (last.calibration) {
    // Loaded sets logged before RIR became required (Part 2) may lack it.
    // A missing RIR is read as RIR 0, the lowest e1RM those reps allow, and the next load is
    // capped at the logged one: it must never make the next session heavier.
    const unrated = last.sets.some((s) => !s.isWarmup && s.loadKg !== null && s.rir === null);
    if (unrated) {
      const e1rm = sessionE1rm(last.sets.map((s) => (s.rir === null ? { ...s, rir: 0 } : s)));
      if (e1rm === null || loadKg === null) return hold();
      const p = calibrated(e1rm, ex, targetRir);
      return { ...p, loadKg: Math.min(p.loadKg as number, loadKg) };
    }
    const e1rm = sessionE1rm(last.sets);
    if (e1rm !== null) return calibrated(e1rm, ex, targetRir);
    // Every set had r* > 12: the calibration load was light, so never prescribe below it.
    if (loadKg !== null)
      return calibrated(loadKg * LIGHT_CALIBRATION_FACTOR, ex, targetRir, loadKg);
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
