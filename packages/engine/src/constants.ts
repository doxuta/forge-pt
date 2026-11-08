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

// Plyo 60 s: judgment, as no trial varies rest between jump sets in adults (spec §4.4).
export const REST_SEC = { compound: 120, isolation: 90, plyometric: 60 } as const;

export const DELOAD_EVERY_WEEKS = {
  novice: 8,
  intermediate: 6,
  advanced: 5,
} as const satisfies Record<Level, number>;
export const DELOAD = { setFactor: 0.6, rirDelta: 2, minRir: 3 } as const;
export const AUTOREG = { step: 0.025, maxDelta: 4, maxReps: 12 } as const;
/**
 * When a main lift has stalled, by level (audit W1). One 14-day, +1 % bar could not tell an
 * on-track trained lifter from a stalled one: Forge's own expected rates (E1RM_GAIN_PCT_4W) put an
 * advanced lifter at 0-0.75 % per 14 days, under that bar by construction, and a 1RM retest varies
 * about 4 % (Grgic 2020, doi 10.1186/s40798-020-00260-z). Trained lifters get a longer window and a
 * lower bar; an advanced lifter is acted on only when the e1RM falls, with a smaller cut.
 * `reduceCut`: the load cut. The window restarts after each deload: an intermediate's 6-week block
 * holds 28 days; an advanced 5-week block only for a lift trained twice a week (a once-a-week lift,
 * the ul4 squat, has 4 points by its last hard session and is never judged). Follow-up (audit W1):
 * keep the window through a scheduled deload, 8 weeks for advanced.
 */
export const STALL = {
  novice: { minGain: 0.01, minExposures: 3, minDays: 14, reduceCut: 0.1 },
  intermediate: { minGain: 0.005, minExposures: 4, minDays: 28, reduceCut: 0.1 },
  advanced: { minGain: -0.01, minExposures: 5, minDays: 28, reduceCut: 0.05 },
} as const satisfies Record<
  Level,
  { minGain: number; minExposures: number; minDays: number; reduceCut: number }
>;
export type StallRule = (typeof STALL)[Level];
export const STALL_ANY_LEVEL = {
  minAdherence: 0.8,
  cutDrop: 0.05, // on a cut, only a drop of 5 % under the earlier median is a real stall
  cutPoints: 3, // ...in each of the last 3 sessions, at every level
} as const;
// A set of 3-5 jumps is about 20 s of work, and the plyo block pays one transition (spec §4.4).
export const SESSION_TIME = {
  warmupMin: 5,
  workSec: 40,
  plyoWorkSec: 20,
  transitionMin: 1,
} as const;
export const AFTER_SPORT_NO_HEAVY_LOWER_HOURS = 24;
/**
 * Core lifts kept out of the automatic schedule while pregnant or breastfeeding, still in the swap
 * list: lying on the back (Mottola 2019, BJSM 53(2):82-89: not known whether supine exercise is
 * safe), hanging, and rollouts. Forge's judgment, leaning safe; the screening asks one question
 * for both states, so breastfeeding gets it too.
 * ponytail: by id. Upgrade path: a catalog position field, and a pregnancy-only question.
 */
export const PREGNANCY_NO_AUTO_CORE: ReadonlySet<string> = new Set([
  // Lying on the back.
  "crunch",
  "weighted-crunch",
  "reverse-crunch",
  "cable-reverse-crunch",
  "bicycle-crunch",
  "dead-bug",
  "mcgill-curl-up",
  "decline-sit-up",
  "lying-leg-raise",
  "hollow-hold",
  "v-up",
  // Hanging, or held up on the arms.
  "hanging-knee-raise",
  "hanging-leg-raise",
  "captains-chair-knee-raise",
  // Rollouts.
  "barbell-rollout",
  "ab-wheel-rollout",
  "body-saw",
  "push-up-walkout",
]);
export const PLYO_MAX_PER_WEEK = 2;
export const PLYO_MIN_GAP_HOURS = 48;
/**
 * Highest plyometric skill (spec §4.4): by level, intermediate up to 3 after `unlockSessions` jump
 * sessions; pregnant or breastfeeding no block; BMI from 30 or 100 kg skill 1; age from 50 skill 2.
 * Back from a break (W5): skill 1 during the ramp of one of `breakCapDays` or more (the lifts ease
 * from 28 days too); after one of `relearnDays` or more (the lifts restart as a novice) the unlock
 * sessions count from the return, for an advanced lifter too. Forge's consistency with its own
 * ramp: no trial tests jump tiers after detraining.
 */
export const PLYO_SKILL = {
  byLevel: { novice: 1, intermediate: 2, advanced: 3 } satisfies Record<Level, 1 | 2 | 3>,
  unlockSessions: 12,
  breakCapDays: 28,
  relearnDays: 90,
  heavyBmi: 30,
  heavyKg: 100,
  olderAge: 50,
} as const;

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
  // gain: 2.0 makes up for logs that miss food [Chủ dự án 2026-11-04, addendum §17.4 item 2]
  proteinGPerKg: { base: 1.6, gain: 2.0, deficit: 2.0, leanDeficit: 2.4, kidney: 0.8 },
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
/**
 * When a cleared non-exerciser's moderate limit ends: ACSM says "progress as tolerated"; the marks
 * read "tolerated" off the log [owner 2026-11-04].
 */
export const MODERATE_LIFT = { weeks: 12, regularWeeks: 8, sessionsPerWeek: 2, painFreeDays: 14 };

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
  settleDays: 3, // after an off-target week, its water, salt and glycogen drain in ~2–4 days [Claude]; any 1–7 lands the check-in on the same Monday, 3 keeps 18 days of window
  largeChangeKcal: 300,
  maintenanceBand: 0.15, // learned maintenance stays within ±15 % of the formula estimate [Claude]; above it only in a week answered "Gần đúng" (ruling P4)
  gainStallShare: 0.5, // gain goal: a trend at or under this share of the planned gain reads as flat, the line of bodyVerdict's not_gaining [Claude]; no cut then [Chủ dự án 2026-11-04]
} as const;
/**
 * The waist taken: 40–200 cm, the size of the chest and hip ranges [Claude]. The table's CHECK
 * (10–300) is only the integrity bound behind it.
 */
export const WAIST = {
  minCm: 40,
  maxCm: 200,
  confirmCm: 3,
  confirmDays: 35,
  remindDays: 14,
} as const; // [Claude] confirmDays covers the 2–4-week cadence the guidance asks for
/**
 * Tape-measure sites, in cm: the range accepted, the change worth reporting (MDC95 of two
 * self-taken readings), the jump from a reading of the last GIRTH_WINDOW.confirmDays that is asked
 * again before saving, and the gap between two readings that asks for a third. All [Claude] from
 * the measure research §3.3; wrist and ankle (the owner asked for them) follow the limbs, scaled to
 * their size. The shoulder is the chest's class (ANSUR TEM 5.9 mm for trained measurers). The waist
 * keeps WAIST's range and jump.
 */
export const GIRTH = {
  chest: { minCm: 50, maxCm: 200, mdcCm: 3, confirmCm: 4, thirdCm: 1 },
  waist: {
    minCm: WAIST.minCm,
    maxCm: WAIST.maxCm,
    mdcCm: 2.5,
    confirmCm: WAIST.confirmCm,
    thirdCm: 1,
  },
  hip: { minCm: 50, maxCm: 200, mdcCm: 2.5, confirmCm: 3, thirdCm: 1 },
  shoulder: { minCm: 60, maxCm: 200, mdcCm: 3, confirmCm: 4, thirdCm: 1 },
  arm: { minCm: 15, maxCm: 70, mdcCm: 1, confirmCm: 1.5, thirdCm: 0.5 },
  forearm: { minCm: 15, maxCm: 60, mdcCm: 1, confirmCm: 1.5, thirdCm: 0.5 },
  wrist: { minCm: 10, maxCm: 30, mdcCm: 0.5, confirmCm: 1, thirdCm: 0.5 },
  neck: { minCm: 20, maxCm: 70, mdcCm: 1, confirmCm: 1.5, thirdCm: 0.5 },
  thigh: { minCm: 25, maxCm: 110, mdcCm: 2, confirmCm: 3, thirdCm: 0.5 },
  calf: { minCm: 20, maxCm: 80, mdcCm: 1.5, confirmCm: 2, thirdCm: 0.5 },
  ankle: { minCm: 15, maxCm: 40, mdcCm: 0.5, confirmCm: 1, thirdCm: 0.5 },
} as const;
/** Latest window, the gap to the earlier one (both nowDays long), and how far back a jump is checked. */
export const GIRTH_WINDOW = { nowDays: 14, gapDays: 28, confirmDays: WAIST.confirmDays } as const;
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
/** Priority muscles (body-analysis addendum §6). Wave 1 reads the scan, tape and lean-gate parts. */
export const FOCUS = {
  maxMuscles: 3,
  bonus: PRIORITY_MUSCLE_BONUS, // 4
  rampBonus: 2,
  cap: { novice: 20, intermediate: 20, advanced: 25 }, // ≤ VOLUME_SOFT_CAP
  minSets: 2, // per focus exercise
  maxSets: 4,
  sessionSets: 22, // working sets per session, plyo not counted
  enterPoints: 2,
  exitPoints: 0,
  minBlockWeeks: 4,
  rampLookbackDays: 14,
  rampSleepMin: 360, // a 7-night sleep mean under 6 h keeps the first-week dose (training-16)
  scanMaxAgeDays: 120,
  tapeMaxAgeDays: 35,
  // The tape gate of §5.3, not ENERGY.leanWhtr (0.5, the fat-high line of the progress verdict).
  tapeGatePbf: 15,
  tapeGateWhtr: 0.45,
  limbGapPct: 10,
  morningBeforeHour: 10,
} as const;
