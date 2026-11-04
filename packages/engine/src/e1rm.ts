import type { SetLog } from "./domain.ts";
import { roundToIncrement } from "./units.ts";

/** Beyond this many reps-to-failure the Epley estimate is too noisy to use. */
const MAX_REPS_TO_FAILURE = 12;
/** Sets up to this many reps-to-failure are the preferred source for a session e1RM. */
const PREFERRED_REPS_TO_FAILURE = 10;
/** RIR assumed when the user only declares a load x reps (no RIR). */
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

/** Median e1RM of a session's working sets; falls back to the 10 < r* <= 12 sets if none are closer to failure. */
export function sessionE1rm(sets: SetLog[]): number | null {
  const preferred: number[] = [];
  const fallback: number[] = [];
  for (const set of withoutTypos(sets)) {
    if (set.isWarmup || set.loadKg === null || set.rir === null) continue;
    const e1rm = estimateE1rm(set.loadKg, set.reps, set.rir);
    if (e1rm === null) continue;
    const repsToFailure = set.reps + set.rir;
    (repsToFailure <= PREFERRED_REPS_TO_FAILURE ? preferred : fallback).push(e1rm);
  }
  const pool = preferred.length > 0 ? preferred : fallback;
  return pool.length > 0 ? median(pool) : null;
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
