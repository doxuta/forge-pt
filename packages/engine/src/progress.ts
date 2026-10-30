import { ENERGY, PROJECTION } from "./constants.ts";
import type { Exercise, Goal, Level, Reason, SetLog } from "./domain.ts";
import type { BmiBand } from "./energy.ts";
import { bestOf } from "./records.ts";
import type { TrendPoint, WaistLog, WeighIn } from "./weight.ts";

const round1 = (x: number) => Math.round(x * 10) / 10;

/** One e1RM point per session: the best working set of `ex` (null RIR counts as 0), rounded to 0.1 kg. */
export function e1rmPoints(
  ex: Exercise,
  sessions: Array<{ day: string; sets: SetLog[] }>,
): Array<{ day: string; e1rm: number }> {
  return sessions.flatMap(({ day, sets }) => {
    const best = bestOf(
      ex,
      sets.filter((s) => s.exerciseId === ex.id),
    );
    return best?.kind === "e1rm" ? [{ day, e1rm: round1(best.value) }] : [];
  });
}

/** Weight band at 4, 8 and 12 weeks: planned rate from (T - E), +/- water and Hall & Chow noise. */
export function projectionBand(x: {
  trendKg: number;
  targetKcal: number;
  maintenanceKcal: number;
  heightCm: number;
  goal: Goal;
}): Array<{ weeks: number; low: number; mid: number; high: number }> {
  const lose = x.goal === "lose";
  // A cut stops at BMI 20 (energy.ts), so the projection never forecasts below it; a lifter already
  // under it is held at maintenance, so the floor is today's weight, never a climb up to BMI 20.
  const floorKg = Math.min(x.trendKg, ENERGY.lowBmi * (x.heightCm / 100) ** 2);
  const ratePlan = (100 * 7 * (x.targetKcal - x.maintenanceKcal)) / (7700 * x.trendKg); // %/week
  return PROJECTION.weeks.map((weeks) => {
    let c = x.trendKg * (1 + ratePlan / 100) ** weeks;
    if (lose) c = Math.max(c, floorKg);
    const h = PROJECTION.waterKg + PROJECTION.rateSdKgPerWeek * weeks;
    return {
      weeks,
      low: round1(lose ? Math.max(c - h, floorKg) : c - h),
      mid: round1(c),
      high: round1(c + h),
    };
  });
}

export interface ProgressLift {
  exerciseId: string;
  nameVi: string;
  points: Array<{ day: string; e1rm: number }>;
  next: { loadKg: number | null; reps: [number, number]; reasons: Reason[] } | null;
  reason: Reason;
}

/**
 * One day of food logs against the targets in force that day. kcal and proteinG are null when
 * nothing was logged: no log is not "ate nothing". approx: an estimated line is in the sum.
 */
export interface FoodDay {
  day: string;
  kcal: number | null;
  proteinG: number | null;
  approx: boolean;
  targetKcal: number;
  targetProteinG: number;
}

export interface ProgressView {
  weighIns: WeighIn[];
  /** The average weight; a point with `restart` starts a new line (a confirmed jump). */
  trend: TrendPoint[];
  rateKgPerWeek: number | null;
  projection: Array<{ weeks: number; low: number; mid: number; high: number }> | null;
  /**
   * Why there is no projection when it is not only the weigh-ins: the target is held by the health
   * questions ("screening") or waits for the user to review eating and weighing ("recheck").
   */
  projectionHeld: "screening" | "recheck" | null;
  body: {
    bmi: number;
    bmiBand: BmiBand;
    whtr: number | null;
    waistCm: number | null;
    waistDay: string | null;
  };
  waist: WaistLog[]; // every waist log, oldest first
  lifts: ProgressLift[];
  /** "Ăn từng ngày": the last 14 days since the targets started, newest first. */
  foodDays: FoodDay[];
  level: Level;
  goal: Goal;
  ratePctPerWeek: number;
  reasons: Reason[];
}
