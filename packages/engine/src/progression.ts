import { targetRirFor } from "./autoreg.ts";
import type { Exercise, Joint, Reason, SetLog } from "./domain.ts";
import { declaredToE1rm, loadForTarget, sessionE1rm } from "./e1rm.ts";
import { cutLoad, MAX_KG, minLoadKg, roundToIncrement } from "./units.ts";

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
  /** The load before an eased session (a sick day, "Tập nhẹ hơn", a break's ramp); null when not eased. */
  easedFrom?: number | null;
  /** The sets the plan asked for (enoughSets); absent when unknown: any number then counts. */
  plannedSets?: number;
}

/**
 * Whether enough of the planned sets were done to earn a step (a load step, a reps-first one, a
 * carry's): the plan's sets less one at most, and two at least, so a session cut short after one
 * good set earns nothing (audit 2026-11-11, finding 9). A plan of one set needs that one.
 */
const enoughSets = (done: number, planned: number | undefined): boolean =>
  planned === undefined || done >= Math.min(planned, Math.max(2, planned - 1));

export interface Prescription {
  loadKg: number | null;
  repRange: [number, number];
  reason: Reason | null;
}

const PAIN_HOLD = 3;
const PAIN_RED_ABOVE = 5;
const CHRONIC_PAIN_CUT = 0.1;
const MAX_STEP_RATIO = 0.1;
const REPS_FIRST_EXTRA = 3;
/** RIR over target, on every set, that takes a big step before the reps-first cap. */
const EARLY_STEP_RIR_GAP = 2;
const DECREASE_CUT = 0.05;
const DECREASE_AFTER_MISSES = 2;
/** The most RIR a set can log: the app's top choice reads "5+". */
export const RIR_SCALE_TOP = 5;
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
 * Whether Epley, without the 12-rep cap, from the weakest working set predicts at least the bottom
 * of the range (reps to failure) at `kg`. Sets beyond 12 reps say nothing to sessionE1rm, but they
 * still tell a step that is too big (a 4 → 6 kg dumbbell) from one the reps support. Reps to
 * failure, not at the target RIR: logged RIR stops at 5 ("5+"), so 28 reps at 4 kg could never
 * reach 6 kg otherwise; a step that comes up a rep short is held by the decrease, never undone.
 */
function reaches(sets: SetLog[], kg: number, ex: Exercise): boolean {
  const e1rms = sets.flatMap((s) =>
    s.isWarmup || s.loadKg === null || s.rir === null
      ? []
      : [s.loadKg * (1 + (s.reps + s.rir) / 30)],
  );
  return e1rms.length > 0 && Math.min(...e1rms) >= kg * (1 + ex.repRange[0] / 30) - 1e-9;
}

/**
 * Load and rep range for the next session of an exercise, never above what a set can log (a
 * 500 kg × 10 bench declared would plan 552,5 kg, which no set could then record).
 */
export function nextPrescription(
  last: LastPerformance | null,
  ex: Exercise,
  declared: { loadKg: number; reps: number } | null,
  targetRir = targetRirFor(ex),
  returning?: Joint,
): Prescription {
  const p = prescribe(last, ex, declared, targetRir, returning);
  return p.loadKg !== null && p.loadKg > MAX_KG
    ? { ...p, loadKg: roundToIncrement(MAX_KG, ex.incrementKg, "down") }
    : p;
}

/**
 * A hold or a carry (spec §4.7): its reps are seconds, logged with no RIR and never calibrated.
 * A bodyweight hold keeps the catalog range: it never goes past the top (reps-first would take a
 * 20–60 s plank to 63). A carry held to the top of its range on every working set takes one step
 * (2 kg) and goes back to the bottom; pain, or a first session back after a joint's rest, holds it.
 * ponytail: no decrease for a carry that falls short; the lifter types a lighter load. Upgrade path:
 * the reps branch's miss streak.
 */
function seconds(last: LastPerformance | null, ex: Exercise, returning?: Joint): Prescription {
  // A hold carries no load, even one an old bundle (which reads it as a loaded lift) made him type.
  const loadKg = ex.loadType === "bodyweight" ? null : (last?.loadKg ?? null);
  const working = last?.sets.filter((s) => !s.isWarmup) ?? [];
  // Every set, as the reps branch reads pain: a pain report is logged as a warm-up.
  const sore = returning !== undefined || !!last?.sets.some((s) => (s.pain ?? 0) >= PAIN_HOLD);
  const top =
    last !== null &&
    working.length > 0 &&
    enoughSets(working.length, last.plannedSets) &&
    working.every((s) => s.reps >= last.repRange[1]);
  if (loadKg === null || sore || !top) return { loadKg, repRange: ex.repRange, reason: null };
  const to = round2(loadKg + ex.incrementKg);
  return {
    loadKg: to,
    repRange: ex.repRange,
    reason: { ruleId: "progression.double", params: { from: loadKg, to } },
  };
}

/**
 * Load and rep range for the next session of an exercise, uncapped.
 * Priority: pain (long-standing: hold, ~10 % lighter or a rep lower; otherwise hold) > calibration
 * > progression > decrease > hold.
 * `targetRir` is the RIR the session will actually ask for (the builder raises it for deload,
 * a return from a break and moderate-only); a calibrated load is chosen for that RIR.
 * `returning` is the joint this lift has just been spared for: its first session back never adds.
 */
function prescribe(
  last: LastPerformance | null,
  ex: Exercise,
  declared: { loadKg: number; reps: number } | null,
  targetRir: number,
  returning?: Joint,
): Prescription {
  if (ex.measure === "seconds") return seconds(last, ex, returning);
  if (last === null) {
    const e1rm = declared ? declaredToE1rm(declared.loadKg, declared.reps) : null;
    if (e1rm === null) {
      return { loadKg: null, repRange: ex.repRange, reason: { ruleId: "calibration.first_set" } };
    }
    // A barbell lift declared on the empty bar or above starts on it, never under it.
    return calibrated(e1rm, ex, targetRir, minLoadKg(ex, declared?.loadKg ?? null));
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
    const lighter = cutLoad(loadKg, CHRONIC_PAIN_CUT, ex);
    if (lighter < loadKg) return { loadKg: lighter, repRange, reason };
    // The smallest step takes off far more than 10 % (or the bar is empty): nothing else eases
    // this session, so as the decrease does, the load holds and the bottom of the range drops a rep.
    const reps = Math.max(1, repRange[0] - 1);
    return {
      loadKg,
      repRange: [reps, repRange[1]],
      reason: { ruleId: "pain.chronic", params: { pain, reps } },
    };
  }
  if (pain >= PAIN_HOLD) return hold({ ruleId: "pain.light", params: { pain } });
  if (returning) return hold({ ruleId: "pain.return", params: { joint: returning } });

  // The session after a sick day, a "Tập nhẹ hơn" one or a break's ramp was eased on purpose: done
  // within the range, the next one goes straight back to the load from before, instead of rebuilding
  // a step at a time. That is a return to a known load, not an earned step, so it has its own reason.
  if (last.easedFrom != null && loadKg !== null && last.easedFrom > loadKg) {
    const working = last.sets.filter((s) => !s.isWarmup);
    const short = working.filter((s) => s.reps < repRange[0]).length * 2 > working.length;
    if (!short)
      return {
        loadKg: last.easedFrom,
        repRange,
        reason: { ruleId: "progression.restore", params: { from: loadKg, to: last.easedFrom } },
      };
  }

  // A bodyweight lift has no load to calibrate: its plan carries none, which reads as calibration.
  if (last.calibration && ex.loadType !== "bodyweight") {
    // A barbell lift calibrated on the empty bar or above never comes back under it.
    const bar = minLoadKg(ex, loadKg);
    // Loaded sets logged before RIR became required (Part 2) may lack it.
    // A missing RIR is read as RIR 0, the lowest e1RM those reps allow, and the next load is
    // capped at the logged one: it must never make the next session heavier.
    const unrated = last.sets.some((s) => !s.isWarmup && s.loadKg !== null && s.rir === null);
    if (unrated) {
      const e1rm = sessionE1rm(last.sets.map((s) => (s.rir === null ? { ...s, rir: 0 } : s)));
      if (e1rm === null || loadKg === null) return hold();
      const p = calibrated(e1rm, ex, targetRir, bar);
      return { ...p, loadKg: Math.min(p.loadKg as number, loadKg) };
    }
    const e1rm = sessionE1rm(last.sets);
    if (e1rm !== null) return calibrated(e1rm, ex, targetRir, bar);
    // Every set had r* > 12: the calibration load was light, so never prescribe below it, and go
    // one step up when the reps say the bottom of the range still fits there.
    if (loadKg !== null) {
      const up = round2(loadKg + ex.incrementKg);
      const floor = reaches(last.sets, up, ex) ? up : loadKg;
      return calibrated(loadKg * LIGHT_CALIBRATION_FACTOR, ex, targetRir, floor);
    }
    return hold();
  }

  const working = last.sets.filter((s) => !s.isWarmup);
  if (working.length === 0) return hold();

  const topHit =
    enoughSets(working.length, last.plannedSets) &&
    working.every((s) => s.reps >= repRange[1] && s.rir !== null && s.rir >= last.targetRir);
  if (topHit) {
    const repsCap = ex.repRange[1] + REPS_FIRST_EXTRA;
    const atCap = repRange[1] >= repsCap;
    if (loadKg !== null) {
      const to = round2(loadKg + ex.incrementKg);
      const smallStep = ex.incrementKg / loadKg <= MAX_STEP_RATIO;
      // At the cap a big step is taken only when the reps say the bottom of the range fits there,
      // or when every set was logged "5+": at a light load (2 kg at 28 reps) no log can say more,
      // and holding would keep the lift there for good. A step that comes up short holds the new
      // load with a lower bottom (the decrease), never falls back.
      const offScale = working.every((s) => s.rir !== null && s.rir >= RIR_SCALE_TOP);
      // Short of the cap, a big step is still taken when every set was far easier than asked (RIR
      // at least 2 over target, the gap the spec's in-session adjustment acts on) and the reps say
      // the bottom of the range fits there: a light machine stack (30 kg, 5 kg plates) would
      // otherwise sit at RIR 5+ for three more sessions, too light to count as hard sets.
      const farEasier = working.every(
        (s) => s.rir !== null && s.rir >= last.targetRir + EARLY_STEP_RIR_GAP,
      );
      const supported = reaches(working, to, ex);
      if (smallStep || (atCap ? offScale || supported : farEasier && supported))
        return {
          loadKg: to,
          repRange: ex.repRange,
          reason: { ruleId: "progression.double", params: { from: loadKg, to } },
        };
    }
    // ponytail: at the cap with a step the reps do not support the lift just holds; a lifter who
    // logs more reps, "5+" or a heavier set moves it on. A bodyweight lift has no weight step for
    // reps-first to wait on, so at the top of its range it holds too.
    if (atCap || loadKg === null) return hold();
    const top = Math.min(repRange[1] + 1, repsCap);
    return {
      loadKg,
      repRange: [repRange[0], top],
      reason: { ruleId: "progression.reps_first", params: { reps: top } },
    };
  }

  // A bodyweight lift whose bottom came down gets its own range back once every set reaches it.
  if (
    loadKg === null &&
    repRange[0] < ex.repRange[0] &&
    working.every((s) => s.reps >= ex.repRange[0])
  )
    return { loadKg, repRange: [ex.repRange[0], repRange[1]], reason: null };

  const missed = working.filter((s) => s.reps < repRange[0]).length > working.length / 2;
  if (missed && last.missStreak >= DECREASE_AFTER_MISSES) {
    const to = loadKg === null ? null : cutLoad(loadKg, DECREASE_CUT, ex);
    if (loadKg !== null && to !== null && to < loadKg)
      return {
        loadKg: to,
        repRange,
        reason: { ruleId: "progression.decrease", params: { from: loadKg, to } },
      };
    // The smallest step takes off far more than 5 % (or the bar is empty), or there is no load to
    // take off (bodyweight): the load holds and the bottom of the range comes down one rep, again
    // each session the lift still falls short.
    const reps = Math.max(1, repRange[0] - 1);
    return {
      loadKg,
      repRange: [reps, repRange[1]],
      reason: {
        ruleId: "progression.decrease",
        params: loadKg === null ? { bottom: reps } : { from: loadKg, reps },
      },
    };
  }

  return hold();
}
