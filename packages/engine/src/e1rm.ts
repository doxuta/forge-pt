import type { SetLog } from "./domain.ts";
import { roundToIncrement } from "./units.ts";

/** Beyond this many reps-to-failure the Epley estimate is too noisy to use. */
const MAX_REPS_TO_FAILURE = 12;
/**
 * RIR assumed when the user only declares a load x reps (no RIR). The onboarding copy asks for a
 * set done with about 2 reps left, so a declared set is not read as a max.
 */
const DECLARED_RIR = 2;

/**
 * Estimated 1RM from a set, counting reps in reserve as reps-to-failure.
 * Returns null when reps + rir + bias is above 12 (too far from failure to trust).
 */
export function estimateE1rm(
  loadKg: number,
  reps: number,
  rir: number,
  biasReps = 0,
): number | null {
  const repsToFailure = reps + rir + biasReps;
  if (repsToFailure > MAX_REPS_TO_FAILURE) return null;
  if (repsToFailure <= 1) return loadKg;
  // ponytail: Epley inverse; upgrade to Nuzzo REPS~%1RM tables if loads feel off
  return loadKg * (1 + repsToFailure / 30);
}

/**
 * Mean e1RM of a session's working sets (spec: "chỉ dùng các hiệp ≤ 10–12 lần"). The mean, not the
 * median: every set's e1RM is linear in its reps, so one more rep on any set lifts the session,
 * the "total reps climbing at one load" a coach reads (a median of three sees only the middle set).
 * A set beyond r* 12 at the session's heaviest load is no weaker than one at r* 12 there (10 @RIR 3
 * beats 10 @RIR 2), so it counts at r* 12, a lower bound, once some set is close enough to failure
 * to trust; dropping it made a stronger session read lower. Lighter back-off sets beyond r* 12 say
 * nothing, and a session with no set within r* 12 has no e1RM.
 */
export function sessionE1rm(sets: SetLog[]): number | null {
  const working = sets.filter(
    (s): s is SetLog & { loadKg: number; rir: number } =>
      !s.isWarmup && s.loadKg !== null && s.rir !== null,
  );
  const top = Math.max(...working.map((s) => s.loadKg));
  let trusted = 0;
  const e1rms: number[] = [];
  for (const set of working) {
    const e1rm = estimateE1rm(set.loadKg, set.reps, set.rir);
    if (e1rm !== null) trusted++;
    const counted = e1rm ?? (set.loadKg === top ? estimateE1rm(top, MAX_REPS_TO_FAILURE, 0) : null);
    if (counted !== null) e1rms.push(counted);
  }
  return trusted > 0 ? e1rms.reduce((a, b) => a + b) / e1rms.length : null;
}

/** e1RM from a declared load x reps ("I can do 60 kg for 8"), assuming RIR 2. */
export function declaredToE1rm(loadKg: number, reps: number): number | null {
  return estimateE1rm(loadKg, reps, DECLARED_RIR);
}

/** Working load for a rep/RIR target, rounded down to the machine step. */
export function loadForTarget(
  e1rm: number,
  targetReps: number,
  targetRir: number,
  incrementKg: number,
): number {
  return roundToIncrement(e1rm / (1 + (targetReps + targetRir) / 30), incrementKg, "down");
}
