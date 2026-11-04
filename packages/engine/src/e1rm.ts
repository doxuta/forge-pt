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

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const upper = sorted[mid] ?? 0;
  const lower = sorted[sorted.length % 2 === 1 ? mid : mid - 1] ?? 0;
  return (lower + upper) / 2;
}

/**
 * A working set's e1RM this many times the median of its session's other sets is a typo: a missed
 * comma or an extra 0 is 10×, while a ramp from the empty bar (20 × 12 "5+", then 100 × 5) is ~4×.
 */
const TYPO_RATIO = 6;

/**
 * The sets without a loaded working set whose e1RM (uncapped, a missing RIR read as 0) is over
 * TYPO_RATIO times the median of the other sets of that exercise in its session: a missed comma
 * (400 kg for 40) on a lift with nothing to check it against (the first calibration set) must not
 * become the next load or a record that stands once the set can no longer be edited. Only the heavy
 * side is dropped: a light typo makes no record, and of two sets the heavier goes, since which one
 * is the typo cannot be told and a plan too light is safe. A set alone has nothing to judge it by.
 */
export function withoutTypos<T extends SetLog>(sets: T[]): T[] {
  const e1rm = (s: SetLog) =>
    s.isWarmup || s.loadKg === null || s.reps < 1
      ? null
      : s.loadKg * (1 + (s.reps + (s.rir ?? 0)) / 30);
  const groups = new Map<string, number[]>();
  for (const s of sets) {
    const v = e1rm(s);
    const key = `${s.sessionId}|${s.exerciseId}`;
    if (v !== null) groups.set(key, [...(groups.get(key) ?? []), v]);
  }
  return sets.filter((s) => {
    const v = e1rm(s);
    if (v === null) return true;
    const others = [...(groups.get(`${s.sessionId}|${s.exerciseId}`) ?? [])];
    others.splice(others.indexOf(v), 1);
    return others.length === 0 || v <= TYPO_RATIO * median(others);
  });
}

/**
 * Mean e1RM of a session's working sets (spec: "chỉ dùng các hiệp ≤ 10–12 lần"). The mean, not the
 * median: every set's e1RM is linear in its reps, so one more rep on any set lifts the session,
 * the "total reps climbing at one load" a coach reads (a median of three sees only the middle set).
 * A set beyond r* 12 at the session's heaviest load is no weaker than one at r* 12 there (10 @RIR 3
 * beats 10 @RIR 2), so it counts at r* 12, a lower bound, once some set is close enough to failure
 * to trust; dropping it made a stronger session read lower. Lighter back-off sets beyond r* 12 say
 * nothing, and a session with no set within r* 12 has no e1RM. A typo (withoutTypos) is no set.
 */
export function sessionE1rm(sets: SetLog[]): number | null {
  const working = withoutTypos(sets).filter(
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
