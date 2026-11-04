import { CHECKIN, ENERGY, MACROS } from "./constants.ts";
import type { Goal, Level } from "./domain.ts";
import { localDate } from "./time.ts";
import { floorTo } from "./units.ts";

export type Sex = "male" | "female";
export type JobActivity = "sedentary" | "light" | "moderate" | "heavy";
export interface NutritionLimits {
  noCalorieDeficit: boolean;
  deficitCapMild: boolean;
  noHighProtein: boolean;
}
export interface EnergyContext {
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  waistCm: number | null;
  jobActivity: JobActivity;
  daysPerWeek: number;
  minutesPerSession: number;
  goal: Goal;
  ratePctPerWeek: number;
  level: Level;
  limits: NutritionLimits;
}
export type ClampBound = "step" | "deficit" | "floor";
export type BmiBand = "under" | "low" | "normal" | "over" | "obese";
export interface Macros {
  proteinG: number;
  proteinGPerKg: number;
  proteinPerMealG: number;
  fatG: number;
  carbG: number;
  fiberG: number;
  fiberMinG: number;
}

const isRecord = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);

/** Reads the stored screening row; anything missing or malformed means "no limit". */
export function nutritionLimits(
  row: { limits?: unknown; answers?: unknown } | undefined,
): NutritionLimits {
  const limits = isRecord(row?.limits) ? row.limits : {};
  const answers = isRecord(row?.answers) ? row.answers : {};
  return {
    noCalorieDeficit: limits.noCalorieDeficit === true,
    // The doctor's clearance in Part 1 covers exercise only, so the drug answer still caps the deficit.
    deficitCapMild: limits.deficitCapMild === true || answers.insulinOrSulfonylurea === true,
    noHighProtein: limits.noHighProtein === true,
  };
}

/** Age by the Vietnam calendar year of `now`. */
export function ageFrom(birthYear: number, now: Date): number {
  return Number(localDate(now).slice(0, 4)) - birthYear;
}

// Henry (2005) coefficients [w, h(m), c] in MJ/day by sex and age band (<30, 30–59, >=60).
const HENRY = {
  male: [
    [0.06, 1.31, 0.473],
    [0.0476, 2.26, -0.574],
    [0.0478, 2.26, -1.07],
  ],
  female: [
    [0.0433, 2.57, -1.18],
    [0.0342, 2.1, -0.0486],
    [0.0356, 1.76, 0.0448],
  ],
} as const;

export function rmr(ctx: EnergyContext): { mifflin: number; henry: number; ganpule: number } {
  const { weightKg: w, heightCm: h, age: a, sex } = ctx;
  const male = sex === "male";
  const [hw, hh, hc] = HENRY[sex][a < 30 ? 0 : a < 60 ? 1 : 2];
  return {
    mifflin: 9.99 * w + 6.25 * h - 4.92 * a + (male ? 166 : 0) - 161,
    henry: (hw * w + hh * (h / 100) + hc) * 239.006,
    ganpule: ((0.0481 * w + 0.0234 * h - 0.0138 * a - (male ? 0.4235 : 0.9708)) * 1000) / 4.186,
  };
}

export function pal(job: JobActivity, daysPerWeek: number, minutesPerSession: number): number {
  const raw =
    ENERGY.palBase[job] + (ENERGY.palPerTrainingHour * daysPerWeek * minutesPerSession) / 60;
  return Math.min(ENERGY.palMax, Math.max(ENERGY.palMin, raw));
}

export function round10(x: number): number {
  return Math.round(x / 10) * 10;
}

/** Formula maintenance: Mifflin × PAL; the other two equations only widen the shown range. */
export function maintenancePrior(ctx: EnergyContext): { kcal: number; low: number; high: number } {
  const r = rmr(ctx);
  const p = pal(ctx.jobActivity, ctx.daysPerWeek, ctx.minutesPerSession);
  const all = [r.mifflin, r.henry, r.ganpule];
  return {
    kcal: Math.round(r.mifflin * p),
    // Outward to 10 kcal, so the shown range always contains kcal (2641 is not "2530–2640").
    low: Math.floor((Math.min(...all) * p) / 10) * 10,
    high: Math.ceil((Math.max(...all) * p) / 10) * 10,
  };
}

/**
 * Snapped to 12 significant digits: 64 / 1.6² is 24.999999999999996 in floating point, which every
 * cut-off (shown band, the lose hold under 20, lean under 23) must read as the 25 it is by hand.
 */
export function bmi(weightKg: number, heightCm: number): number {
  return Number((weightKg / (heightCm / 100) ** 2).toPrecision(12));
}

/**
 * Whether a height and weight can be one person. Each field alone has its own range, but a slip
 * pairs them badly: 100 cm for 170 reads as BMI 70 and halves the protein. "impossible" lies outside
 * what a living adult reaches (refused); "unusual" is rare but real, so the forms ask once.
 */
export function bodyPlausibility(
  weightKg: number,
  heightCm: number,
): "ok" | "unusual" | "impossible" {
  const value = bmi(weightKg, heightCm);
  if (value < 10 || value > 100) return "impossible";
  return value < 15 || value > 50 ? "unusual" : "ok";
}

/**
 * BMI as shown: cut to 1 decimal, never rounded up, so every cut-off (all multiples of 0.1) gives
 * the same answer on the shown number as on the raw one: 19.99 shows 19.9, not "20.0" with a cut held.
 */
export function bmiShown(value: number): number {
  return floorTo(value, 1);
}

/** Waist-to-height ratio as shown: cut to 2 decimals like BMI, so 0.4994 shows 0.49, still lean. */
export const whtrShown = (waistCm: number, heightCm: number): number =>
  floorTo(waistCm / heightCm, 2);

/**
 * Vietnam MoH 2022 cut-offs (WHO's 18.5 for underweight), plus Forge's "low" band 18.5-20 inside
 * MoH "normal", where a lose goal gets no deficit. Reads the shown value, which agrees with the raw one.
 */
export function bmiBand(value: number): BmiBand {
  const shown = bmiShown(value);
  if (shown < ENERGY.underweightBmi) return "under";
  if (shown < ENERGY.lowBmi) return "low";
  return shown < 23 ? "normal" : shown < 25 ? "over" : "obese";
}

const rawBmi = (ctx: EnergyContext) => bmi(ctx.weightKg, ctx.heightCm);
// Under BMI 20 (low or underweight) a lose goal is held at maintenance.
export const loseAtLowBmi = (ctx: EnergyContext) =>
  ctx.goal === "lose" && rawBmi(ctx) < ENERGY.lowBmi;

/**
 * Lean := BMI < 23 and waist-to-height ratio < 0.5 (Part 2 has no body-fat estimate). An unknown
 * waist under BMI 23 counts as lean: a safety guard fails closed (audit COMPUTED-1).
 */
export function isLean(ctx: EnergyContext): boolean {
  return (
    rawBmi(ctx) < ENERGY.leanBmi &&
    (ctx.waistCm === null || ctx.waistCm / ctx.heightCm < ENERGY.leanWhtr)
  );
}

/** The fastest gain the targets give this level, %BW per week. */
export const gainRateCap = (level: Level): number =>
  level === "advanced" ? ENERGY.gainRateAdvancedPct : ENERGY.gainRateMaxPct;

/** Signed %BW per week after the safety caps. */
export function effectiveRate(ctx: EnergyContext): number {
  // Pregnancy or breastfeeding freezes the controller at maintenance, whatever the goal (Part 2 §2.4).
  if (ctx.limits.noCalorieDeficit) return 0;
  if (ctx.goal === "gain") return Math.min(ctx.ratePctPerWeek, gainRateCap(ctx.level));
  if (ctx.goal !== "lose" || loseAtLowBmi(ctx)) return 0;
  const cap = Math.min(
    isLean(ctx) ? ENERGY.loseRateLeanPct : ENERGY.loseRateMaxPct,
    ctx.limits.deficitCapMild ? ENERGY.mildRatePct : Number.POSITIVE_INFINITY,
  );
  return 0 - Math.min(ctx.ratePctPerWeek, cap); // 0 - x keeps a zero rate at +0
}

/** Daily kcal balance for a %BW/week rate: rho times kg per DAY. Not rounded. */
export function balanceKcal(ratePct: number, weightKg: number): number {
  return (ENERGY.rho * ratePct * weightKg) / 100 / 7;
}

export function maxDeficit(ctx: EnergyContext, maintenanceKcal: number): number {
  if (ctx.limits.noCalorieDeficit || loseAtLowBmi(ctx)) return 0;
  return Math.min(
    ENERGY.deficitShare * maintenanceKcal,
    ENERGY.deficitMaxKcal,
    isLean(ctx) || ctx.goal !== "lose" ? ENERGY.deficitGentleKcal : Number.POSITIVE_INFINITY,
    ctx.limits.deficitCapMild
      ? (ENERGY.rho * ENERGY.mildRatePct * ctx.weightKg) / 100 / 7
      : Number.POSITIVE_INFINITY,
  );
}

/**
 * Clamp chain, in order: (a) weekly step, (b) deficit cap on max(E, formula), (c) sex floor,
 * which always wins. No surplus cap (owner 2026-10-30 "bỏ mức trần"): a surplus only comes from
 * the gain rate, which effectiveRate already caps at 0.5 %/week (0.25 % advanced).
 * Not rounded; the caller applies round10 once.
 */
export function clampTarget(
  raw: number,
  x: {
    maintenanceKcal: number;
    prevKcal: number | null;
    exemptStep: boolean;
    ctx: EnergyContext;
    priorKcal?: number;
  },
): { kcal: number; lo: number; bound: ClampBound[] } {
  const { maintenanceKcal: e, prevKcal: prev, ctx } = x;
  const prior = x.priorKcal ?? maintenancePrior(ctx).kcal;
  const eRef = Math.max(e, prior);
  const deficitLo = eRef - maxDeficit(ctx, eRef);
  const floor = ENERGY.floorKcal[ctx.sex];
  const bound: ClampBound[] = [];
  let t = raw;
  const apply = (next: number, tag: ClampBound) => {
    if (next !== t) {
      t = next;
      bound.push(tag);
    }
  };
  if (!x.exemptStep && prev !== null)
    apply(Math.min(prev + CHECKIN.stepKcal, Math.max(prev - CHECKIN.stepKcal, t)), "step");
  apply(Math.max(t, deficitLo), "deficit");
  apply(Math.max(t, floor), "floor");
  return { kcal: t, lo: Math.max(deficitLo, floor), bound };
}

export function initialTarget(ctx: EnergyContext): { kcal: number; bound: ClampBound[] } {
  const e0 = maintenancePrior(ctx).kcal;
  const b = balanceKcal(effectiveRate(ctx), ctx.weightKg);
  const c = clampTarget(e0 + b, { maintenanceKcal: e0, prevKcal: null, exemptStep: true, ctx });
  return { kcal: round10(c.kcal), bound: c.bound };
}

/** Macros for a rounded target `kcal`. */
export function macroTargets(kcal: number, ctx: EnergyContext): Macros {
  const w = ctx.weightKg;
  const h = ctx.heightCm / 100;
  const refKg = rawBmi(ctx) < 30 ? w : MACROS.refBmi * h * h;
  const r = effectiveRate(ctx);
  const g = MACROS.proteinGPerKg;
  const perKg = ctx.limits.noHighProtein
    ? g.kidney
    : r < 0
      ? isLean(ctx)
        ? g.leanDeficit
        : g.deficit
      : ctx.goal === "gain"
        ? g.gain
        : g.base;
  const proteinG = Math.round(perKg * refKg);
  const fatG = Math.round(Math.max((MACROS.fatShare * kcal) / 9, MACROS.fatMinGPerKg * w));
  const from50 = ctx.age >= 50;
  const f = MACROS.fiberMinG;
  return {
    proteinG,
    proteinGPerKg: perKg,
    proteinPerMealG: Math.round(MACROS.proteinPerMealGPerKg * refKg),
    fatG,
    carbG: Math.max(0, Math.round((kcal - 4 * proteinG - 9 * fatG) / 4)),
    fiberG: Math.round((MACROS.fiberPer1000Kcal * kcal) / 1000),
    fiberMinG:
      ctx.sex === "male" ? (from50 ? f.maleFrom50 : f.male) : from50 ? f.femaleFrom50 : f.female,
  };
}

/**
 * METs per sport, [casual, hard] (2024 Adult Compendium: soccer casual 7.0 / competitive 10.0,
 * badminton social 5.5 / competitive 7.0, jogging 7.0 / running ~10 km/h 9.8, other moderate /
 * vigorous). Effort 7 of 10 or more (sRPE) reads as hard.
 */
export const SPORT_MET = {
  football: [7, 10],
  badminton: [5.5, 7],
  run: [7, 9.8],
  other: [4, 7],
} as const;
export const SPORT_HARD_SRPE = 7;

/**
 * Extra kcal a sport burns beyond resting, rounded to 10: (MET − 1) × kg × hours (ACSM net
 * cost). It goes on top of that day's target only: the gym sessions are already in the PAL.
 */
export function sportKcal(
  kind: keyof typeof SPORT_MET,
  durationMin: number,
  srpe: number,
  weightKg: number,
): number {
  const met = SPORT_MET[kind][srpe >= SPORT_HARD_SRPE ? 1 : 0];
  return Math.round(((met - 1) * weightKg * durationMin) / 60 / 10) * 10;
}

/** The sport kcal of each Vietnam day the sports started on. */
export function sportKcalByDay(
  sports: ReadonlyArray<{
    kind: keyof typeof SPORT_MET;
    startedAt: Date;
    durationMin: number;
    srpe: number;
  }>,
  weightKg: number,
): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of sports) {
    const day = localDate(s.startedAt);
    out.set(day, (out.get(day) ?? 0) + sportKcal(s.kind, s.durationMin, s.srpe, weightKg));
  }
  return out;
}
