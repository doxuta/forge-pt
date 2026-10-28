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

/** Median e1RM of a session's working sets; falls back to the 10 < r* <= 12 sets if none are closer to failure. */
export function sessionE1rm(sets: SetLog[]): number | null {
  const preferred: number[] = [];
  const fallback: number[] = [];
  for (const set of sets) {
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
