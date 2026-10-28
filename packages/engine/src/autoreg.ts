import { AUTOREG, MIN_RIR, TARGET_RIR } from "./constants.ts";
import type { Exercise, MovementPattern } from "./domain.ts";
import { roundToIncrement } from "./units.ts";

export const SINGLE_JOINT_PATTERNS: readonly MovementPattern[] = [
  "isolation",
  "core",
  "plyometric",
];

/** Target RIR: 2 for multi-joint lifts, 1 otherwise, raised to the risk-class floor. */
export function targetRirFor(ex: Exercise): number {
  const base = SINGLE_JOINT_PATTERNS.includes(ex.pattern)
    ? TARGET_RIR.isolation
    : TARGET_RIR.compound;
  return Math.max(base, MIN_RIR[ex.riskClass]);
}

/**
 * Load for the next set after a set logged at `actualRir`: 2.5% per RIR of deviation
 * (capped at 4), only when off target by 2+ and the set was at most 12 reps.
 */
export function adjustNextSetLoad(
  loadKg: number,
  targetRir: number,
  actualRir: number,
  reps: number,
  incrementKg: number,
): number {
  const delta = actualRir - targetRir;
  if (reps > AUTOREG.maxReps || Math.abs(delta) <= 1) return loadKg;
  const factor = 1 + Math.sign(delta) * AUTOREG.step * Math.min(Math.abs(delta), AUTOREG.maxDelta);
  return roundToIncrement(loadKg * factor, incrementKg, "nearest");
}
