import type { Level, RiskClass } from "./domain.ts";

// Weekly fractional sets per muscle (primary 1.0, secondary 0.5). Warm-ups and sets at RIR >= 5 do not count.
export const VOLUME_BAND = {
  novice: [6, 10],
  intermediate: [10, 16],
  advanced: [12, 20],
} as const satisfies Record<Level, readonly [number, number]>;

// Minor muscles (biceps, triceps, rear delts, calves, abs): floor 6, ceiling follows the level's band ceiling.
export const MINOR_VOLUME_FLOOR = 6;
export const MINOR_VOLUME_BAND = {
  novice: [MINOR_VOLUME_FLOOR, VOLUME_BAND.novice[1]],
  intermediate: [MINOR_VOLUME_FLOOR, VOLUME_BAND.intermediate[1]],
  advanced: [MINOR_VOLUME_FLOOR, VOLUME_BAND.advanced[1]],
} as const satisfies Record<Level, readonly [number, number]>;

export const PRIORITY_MUSCLE_BONUS = 4;
export const VOLUME_SOFT_CAP = 25;
export const VOLUME_HARD_CAP = 30;
export const MAX_SETS_PER_MUSCLE_PER_SESSION = 10;
export const JUNK_SET_RIR = 5; // a working set logged at this RIR or easier is not counted

export const REP_RANGE = {
  compound: [6, 10],
  isolation: [10, 20],
  isolationHighRep: [12, 25], // calves and side delts
} as const;

export const TARGET_RIR = { compound: 2, isolation: 1 } as const;

// Lowest RIR the plan may target, by exercise risk class.
export const MIN_RIR = { A: 2, B: 1, C: 0 } as const satisfies Record<RiskClass, number>;

export const REST_SEC = { compound: 120, isolation: 90, plyometric: 90 } as const;

export const DELOAD_EVERY_WEEKS = {
  novice: 8,
  intermediate: 6,
  advanced: 5,
} as const satisfies Record<Level, number>;
export const DELOAD = { setFactor: 0.6, rirDelta: 2, minRir: 3 } as const;
export const AUTOREG = { step: 0.025, maxDelta: 4, maxReps: 12 } as const;
export const STALL = {
  minGain: 0.01,
  minExposures: 3,
  minDays: 14,
  minAdherence: 0.8,
  cutDrop: 0.05, // on a cut, only a drop of 5 % under the earlier median is a real stall
} as const;
export const SESSION_TIME = { warmupMin: 5, workSec: 40, transitionMin: 1 } as const;
export const AFTER_SPORT_NO_HEAVY_LOWER_HOURS = 24;
export const PLYO_MAX_PER_WEEK = 2;
