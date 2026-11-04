import type { CheckinStatus } from "./checkin.ts";
import { ENERGY, PROJECTION } from "./constants.ts";
import type { Exercise, Goal, Level, Reason, RuleId, SetLog } from "./domain.ts";
import { sessionE1rm } from "./e1rm.ts";
import type { BmiBand } from "./energy.ts";
import type { BodyVerdict } from "./verdict.ts";
import type { TrendPoint, WaistLog, WeighIn } from "./weight.ts";

const round1 = (x: number) => Math.round(x * 10) / 10;

/**
 * Plan reasons that make an exercise light on purpose (a return after a break or a sick day, a
 * "Tập nhẹ hơn" day, a pain hold or cut): its e1RM says what was asked, not what the lifter can do.
 */
export const EASED_RULES: ReadonlySet<RuleId> = new Set<RuleId>([
  "break.return",
  "illness.return",
  "readiness.easy",
  "pain.light",
  "pain.chronic",
]);

/**
 * One e1RM point per session of `ex`, rounded to 0.1 kg: sessionE1rm, the number the stall window
 * reads, so Tiến độ and Tuần never disagree on a lift by computing it differently. A missing RIR
 * reads as 0, as in progression. Records keep the best set (bestOf).
 */
export function e1rmPoints(
  ex: Exercise,
  sessions: Array<{ day: string; sets: SetLog[]; eased?: ReadonlySet<string> }>,
): Array<{ day: string; e1rm: number; eased?: true }> {
  if (!ex.e1rmEligible) return [];
  return sessions.flatMap(({ day, sets, eased }) => {
    const e1rm = sessionE1rm(
      sets
        .filter((s) => s.exerciseId === ex.id && s.reps >= 1)
        .map((s) => (s.rir === null ? { ...s, rir: 0 } : s)),
    );
    if (e1rm === null) return [];
    return [{ day, e1rm: round1(e1rm), ...(eased?.has(ex.id) && { eased: true as const }) }];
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
  /** eased: a session that lightened this lift on purpose (EASED_RULES); the verdict skips it. */
  points: Array<{ day: string; e1rm: number; eased?: true }>;
  /** Tuần calls it stalled right now (reduce or swap); the verdict does not count it as stronger. */
  stalled?: true;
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
   * questions ("screening"), waits for the user to review eating and weighing ("recheck"), or
   * leaves out the weeks the user said they ate off target ("intake").
   */
  projectionHeld: "screening" | "recheck" | "intake" | null;
  body: {
    bmi: number;
    bmiBand: BmiBand;
    /** The profile's height, for BMI along the weight line. */
    heightCm: number;
    whtr: number | null;
    waistCm: number | null;
    waistDay: string | null;
  };
  waist: WaistLog[]; // every waist log, oldest first
  lifts: ProgressLift[];
  /** "Ăn từng ngày": the last 14 days since the targets started, newest first. */
  foodDays: FoodDay[];
  /** The last 14 nights logged, newest first. */
  sleep: SleepLog[];
  /** "Tuần qua": the 7 days before today, checked one by one. */
  weekCheck: WeekCheck;
  /** "Lên cơ hay lên mỡ": weight, waist, limb girths and strength over the last four weeks. */
  verdict: BodyVerdict;
  level: Level;
  goal: Goal;
  ratePctPerWeek: number;
  reasons: Reason[];
}

/** Calories count as "đủ" within this share of the target either way. A Forge choice. */
export const INTAKE_BAND = 0.1;
/** Protein counts as "đủ" from this share of the target up; more is never flagged. */
export const PROTEIN_OK = 0.9;
/** Days logged out of 7 before a week's eating is judged from the logs. */
export const INTAKE_MIN_DAYS = 4;
/** AASM/SRS 2015: adults need 7 hours or more a night. */
export const SLEEP_OK_MINUTES = 420;
/** Nights logged out of 7 before sleep is judged. */
export const SLEEP_MIN_NIGHTS = 3;

/** One night: bed and wake as typed (HH:MM), `day` is the morning it ended. */
export interface SleepLog {
  day: string;
  bedTime: string;
  wakeTime: string;
  minutes: number;
}

/** Minutes from bed to wake, across midnight when wake is earlier on the clock. */
export function sleepMinutes(bedTime: string, wakeTime: string): number {
  const at = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return (at(wakeTime) - at(bedTime) + 1440) % 1440;
}

export type IntakeMark = "less" | "about" | "more";
export const intakeMark = (kcal: number, target: number): IntakeMark =>
  kcal < target * (1 - INTAKE_BAND) ? "less" : kcal > target * (1 + INTAKE_BAND) ? "more" : "about";

/**
 * A week's eating from its food logs, or null with fewer than INTAKE_MIN_DAYS logged days.
 * Compares the average logged kcal with the average target of those same days.
 */
export function intakeFromLogs(
  days: ReadonlyArray<{ kcal: number | null; targetKcal: number }>,
): { answer: IntakeMark; days: number; avgKcal: number; avgTargetKcal: number } | null {
  const logged = days.filter((d): d is { kcal: number; targetKcal: number } => d.kcal !== null);
  if (logged.length < INTAKE_MIN_DAYS) return null;
  const mean = (pick: (d: (typeof logged)[number]) => number) =>
    Math.round(logged.reduce((sum, d) => sum + pick(d), 0) / logged.length);
  const avgKcal = mean((d) => d.kcal);
  const avgTargetKcal = mean((d) => d.targetKcal);
  return {
    answer: intakeMark(avgKcal, avgTargetKcal),
    days: logged.length,
    avgKcal,
    avgTargetKcal,
  };
}

/** ok: on target; low/high: off it; unknown: too few logs to say. */
export type CheckMark = "ok" | "low" | "high" | "unknown";
/** Net walking cost: ~0.5 kcal per kg per km (ACSM), at a 0.76 m step. */
export const STEP_KCAL_PER_KG_PER_1000 = 0.38;
/** A drop in daily steps from this size on is named as a likely reason. A Forge choice. */
export const STEPS_DROP = 2000;
export const stepsKcal = (steps: number, weightKg: number) =>
  Math.round(((steps / 1000) * STEP_KCAL_PER_KG_PER_1000 * weightKg) / 10) * 10;

export interface WeekCheck {
  /** Days marked ill or away in the 7: sessions are not judged short when there are any. */
  flaggedDays: number;
  /** Daily steps as last logged in the 7 days, and in the 7 before; diffKcal: now − before. */
  steps: { avg: number | null; prevAvg: number | null; diffKcal: number | null };
  foodDaysLogged: number;
  kcal: { mark: CheckMark; avg: number | null; target: number | null };
  protein: { mark: CheckMark; avg: number | null; target: number | null };
  /**
   * planned: the plan's sessions in the 7 days. daysInPlan: only in the plan's first week, the
   * days of the 7 since it started; planned is then the paced share (expectedOn), not the week's.
   */
  sessions: { mark: CheckMark; done: number; planned: number; daysInPlan?: number };
  sleep: { mark: CheckMark; nights: number; avgMinutes: number | null };
  /** This week's calorie check-in, as Tuần shows it: whether next Monday can adjust the target. */
  checkinStatus?: CheckinStatus;
  /** This Monday's target change, while it stands (not undone): what Tuần names "trước". */
  targetChange?: { fromKcal: number; toKcal: number };
}

/**
 * The 7 days before today, item by item: eating (from INTAKE_MIN_DAYS logged days), protein,
 * training days against the forgiving weekly target max(1, d − 1) (as weekStreak), sleep (from
 * SLEEP_MIN_NIGHTS nights). `days` and `nights` hold only those 7 days.
 * `daysInPlan`: days of the 7 since the user's first program started (its first day counts, as
 * in expectedOn). Days before it are never missed sessions: a younger plan needs only the even
 * pace of its own days, floor(d × n / 7), and none yet is "unknown".
 */
export function weekCheck(x: {
  days: readonly FoodDay[];
  nights: readonly SleepLog[];
  sessionsDone: number;
  daysPerWeek: number;
  daysInPlan?: number;
  flaggedDays?: number;
  steps?: { avg: number | null; prevAvg: number | null };
  weightKg?: number;
  checkinStatus?: CheckinStatus;
  targetChange?: { fromKcal: number; toKcal: number };
}): WeekCheck {
  const flaggedDays = x.flaggedDays ?? 0;
  const avg = x.steps?.avg ?? null;
  const prevAvg = x.steps?.prevAvg ?? null;
  const diffKcal =
    avg !== null && prevAvg !== null && x.weightKg !== undefined
      ? stepsKcal(avg - prevAvg, x.weightKg)
      : null;
  const logged = x.days.filter((d) => d.kcal !== null && d.proteinG !== null);
  const judged = logged.length >= INTAKE_MIN_DAYS;
  const mean = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);
  const kcal = judged ? mean(logged.map((d) => d.kcal ?? 0)) : null;
  const kcalTarget = judged ? mean(logged.map((d) => d.targetKcal)) : null;
  const protein = judged ? mean(logged.map((d) => d.proteinG ?? 0)) : null;
  const proteinTarget = judged ? mean(logged.map((d) => d.targetProteinG)) : null;
  const kcalMark: CheckMark =
    kcal === null || kcalTarget === null
      ? "unknown"
      : ({ less: "low", about: "ok", more: "high" } as const)[intakeMark(kcal, kcalTarget)];
  const sleepAvg =
    x.nights.length >= SLEEP_MIN_NIGHTS ? mean(x.nights.map((n) => n.minutes)) : null;
  const inPlan = Math.min(7, Math.max(0, x.daysInPlan ?? 7));
  const fullWeek = inPlan === 7;
  const required = Math.min(
    Math.max(1, x.daysPerWeek - 1),
    Math.floor((x.daysPerWeek * inPlan) / 7),
  );
  return {
    flaggedDays,
    steps: { avg, prevAvg, diffKcal },
    foodDaysLogged: logged.length,
    kcal: { mark: kcalMark, avg: kcal, target: kcalTarget },
    protein: {
      mark:
        protein === null || proteinTarget === null
          ? "unknown"
          : protein < proteinTarget * PROTEIN_OK
            ? "low"
            : "ok",
      avg: protein,
      target: proteinTarget,
    },
    sessions: {
      mark:
        required === 0
          ? "unknown"
          : x.sessionsDone >= required
            ? "ok"
            : flaggedDays > 0
              ? "unknown"
              : "low",
      done: x.sessionsDone,
      planned: fullWeek ? x.daysPerWeek : required,
      ...(!fullWeek && { daysInPlan: inPlan }),
    },
    sleep: {
      mark: sleepAvg === null ? "unknown" : sleepAvg >= SLEEP_OK_MINUTES ? "ok" : "low",
      nights: x.nights.length,
      avgMinutes: sleepAvg,
    },
    ...(x.checkinStatus && { checkinStatus: x.checkinStatus }),
    ...(x.targetChange && { targetChange: x.targetChange }),
  };
}
