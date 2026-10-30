import type { Level, RiskClass } from "./domain.ts";

// Weekly fractional sets per muscle (primary 1.0, secondary 0.5). Warm-ups and sets at RIR >= 5 do not count.
// Novice = intermediate: ACSM 2026 (doi 10.1249/MSS.0000000000003897) gives >= 10 with no exception by
// training status.
export const VOLUME_BAND = {
  novice: [10, 16],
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

// Part 2: energy targets, weigh-ins and the weekly check-in.
export const ENERGY = {
  rho: 7700, // kcal per kg for gain and loss [Spec]
  palMin: 1.4,
  palMax: 2.1, // [Spec] §8.1 (ruling P3)
  palBase: { sedentary: 1.5, light: 1.65, moderate: 1.85, heavy: 2.1 },
  palPerTrainingHour: 0.025, // gym hours/week count as moderate activity
  floorKcal: { male: 1500, female: 1200 }, // [Spec]
  deficitShare: 0.25,
  deficitMaxKcal: 750,
  deficitGentleKcal: 500, // lean, or goal is not "lose" [Spec]
  mildRatePct: 0.25, // deficitCapMild => deficit <= 2.75 * W [Claude]
  loseRateMaxPct: 1.0,
  loseRateLeanPct: 0.7,
  gainRateMaxPct: 0.5,
  gainRateAdvancedPct: 0.25,
  leanBmi: 23, // lean := BMI < 23 && WHtR < 0.5 (Browning 2010: 0.5 boundary in 14 countries)
  leanWhtr: 0.5,
  underweightBmi: 18.5, // WHO, unchanged for Asians (WHO expert consultation 2004)
  lowBmi: 20, // Forge's "BMI thấp" band 18.5-20: a lose goal gets no deficit [Chủ dự án 2026-10-30]
} as const;
export const MACROS = {
  proteinGPerKg: { base: 1.6, deficit: 2.0, leanDeficit: 2.4, kidney: 0.8 },
  proteinPerMealGPerKg: 0.4,
  refBmi: 25, // BMI >= 30: protein from the weight at BMI 25
  fatShare: 0.27,
  fatMinGPerKg: 0.5,
  fiberPer1000Kcal: 14,
  fiberMinG: { male: 21, female: 18, maleFrom50: 20, femaleFrom50: 17 },
} as const;
export const WEIGHT = {
  minKg: 30,
  maxKg: 250,
  alpha: 0.1,
  outlierKg: 2.5,
  outlierShare: 0.03,
  rateDays: 14,
} as const;
export const CHECKIN = {
  gain: 0.4,
  stepKcal: 150,
  deadBandKcal: 50,
  windowDays: 28,
  minSpanDays: 14,
  minLast7: 4,
  minPoints: 8,
  gapDays: 7,
  transitionDays: 7,
  largeChangeKcal: 300,
  maintenanceBand: 0.15, // learned maintenance stays within ±15 % of the formula estimate [Claude]; above it only in a week answered "Gần đúng" (ruling P4)
} as const;
export const WAIST = {
  minCm: 10,
  maxCm: 300,
  confirmCm: 3,
  confirmDays: 35,
  remindDays: 14,
} as const; // [Claude] confirmDays covers the 2–4-week cadence the guidance asks for
export const WARNING = {
  fastLossPct: 1.5,
  fastLossLowBmiPct: 1.0, // below ENERGY.lowBmi
  atFloorEvaluations: 3,
  fastLossEvaluations: 2,
} as const;
export const PROJECTION = { waterKg: 1.0, rateSdKgPerWeek: 0.16, weeks: [4, 8, 12] } as const;
export const E1RM_GAIN_PCT_4W = {
  novice: [2, 8],
  intermediate: [1, 4],
  advanced: [0, 1.5],
} as const;
