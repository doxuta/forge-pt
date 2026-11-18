import { CHECKIN, ENERGY, WARNING } from "./constants.ts";
import type { Goal, Reason } from "./domain.ts";
import {
  balanceKcal,
  bmi,
  clampTarget,
  type EnergyContext,
  effectiveRate,
  initialTarget,
  loseAtLowBmi,
  type Macros,
  macroTargets,
  maintenancePrior,
  pal,
  rmr,
  round10,
} from "./energy.ts";
import { addDays, daysBetween, localMidnight, mondayOnOrAfter, weekStartLocal } from "./time.ts";
import { accepted, isJump, type WeighIn } from "./weight.ts";

export type TargetKind = "start" | "goal_change" | "weekly";
export type CheckinStatus =
  | "calibrating"
  | "few_weighins"
  | "too_little_data"
  | "adjusted"
  | "on_track"
  | "paused_screening"
  | "intake_off"
  | "recheck";
export type IntakeAnswer = "less" | "about" | "more"; // "Ít hơn" / "Gần đúng" / "Nhiều hơn"
export type TargetWarning = "fast_loss" | "at_floor" | "lean_cut";
export interface TargetRecord {
  kind: TargetKind;
  weekStart: string;
  effectiveFrom: string;
  targetKcal: number;
  maintenanceKcal: number;
  prevTargetKcal: number | null;
  status: CheckinStatus;
  largeChangeDay: string;
  goal: Goal;
  ratePctPerWeek: number; // snapshot for goal-change detection
  /**
   * Numbers the rule used, for "Vì sao?"; always has weightKg. intake "about" on a weekly row evaluated
   * after a "Gần đúng" answer (ruling P4); side "up" | "down" on a weekly row that computed Tc;
   * wantedKcal on a weekly row whose ±150 step the deficit cap or the floor held back, or whose
   * cut the BMI-under-20 hold refused;
   * gainHeldKcal on a weekly row that kept a stalled gainer's target above the Tc it computed.
   */
  inputs: Record<string, number | string>;
  undone: boolean;
}
export interface TargetsView {
  targetKcal: number;
  maintenanceKcal: number;
  status: CheckinStatus;
  macros: Macros;
  weekChange: { fromKcal: number; toKcal: number; undone: boolean } | null;
  /** The newest change of rate on the same goal: a goal_change row, so never in weekChange. */
  rateSwitch?: { day: string; fromRatePct: number; fromKcal: number; toKcal: number } | null;
  /** The day the current goal began: weeks before it were never meant to reach it. */
  goalSwitch?: string | null;
  undoable: boolean;
  hasEstimate: boolean;
  warnings: TargetWarning[];
  reasons: Reason[];
}
export type DayFlagKind = "sick" | "travel" | "other";

/** A day's food and sleep: marked (TodayTargets.dayMarks) or still missing (unlogged). */
export type DayMark = { day: string; food: boolean; sleep: boolean };

export interface TodayTargets extends TargetsView {
  day: string;
  /** Today's logged sports, in kcal beyond resting: Hôm nay's target is targetKcal + this. */
  sportKcal: number;
  /**
   * Only in the small hours (before FOOD_LATE.before, while foodDayAt is the day before `day`):
   * the day still being lived and its own targets as Hôm nay showed them then, `targetKcal` with
   * that day's sports. Hôm nay's food (rings, checklist rows, meals, suggestions) reads these
   * until 04:00, so a dinner logged at 02:00 moves what he sees; weigh-in, sleep and session stay
   * on `day`. Absent at any other hour, and when that day had no targets yet.
   */
  living?: { day: string; targetKcal: number; proteinG: number };
  /**
   * "Chỉ cần cân" (profiles.log_food off): Hôm nay asks for no food. Here, not only on the
   * profile, so the saved copy of the day carries it offline. Absent while food is asked for.
   */
  logFood?: false;
  /** Today marked ill, away or another break; null on a usual day. */
  dayFlag: DayFlagKind | null;
  /** Last night's sleep in minutes, from this morning's log; null when not logged. */
  sleepMinutes: number | null;
  /** Marks of today and the 6 days before, newest first: they can still be set or cleared. */
  recentDayFlags: Array<{ day: string; kind: DayFlagKind }>;
  /**
   * "Ăn đủ, ngủ đủ" of today and the 6 days before, newest first: his word for a day he did not
   * log (day_marks). Shown as done where the app asks him to log; never counted as a log. Optional:
   * an older saved copy lacks it.
   */
  dayMarks?: DayMark[];
  /**
   * The 6 days before today, newest first, with something neither logged nor marked: `food` no
   * dish at all, `sleep` no night ending that morning. Days before his profile are left out.
   */
  unlogged?: DayMark[];
  weighIn: WeighIn | null;
  /** The newest weigh-in whatever its status (an excluded one too): the number the user last typed. */
  lastWeighIn: WeighIn | null;
  /** The weigh-ins that count from the last 30 days, oldest first: Hôm nay's small weight line. */
  recentWeighIns: WeighIn[];
  trendKg: number | null;
  rateKgPerWeek: number | null;
  /**
   * BMI at the weight these targets used (the average, else the last counted weigh-in, else the
   * start weight): the one that holds a cut at maintenance under 20. Optional: an older saved copy
   * lacks it.
   */
  bmi?: number;
  /** Last week's self-report (week = its Monday); null while the question is not asked (Task 8). */
  /**
   * Last week's intake question: the typed answer, and what the food logs say (null with fewer
   * than INTAKE_MIN_DAYS logged days). Unanswered, the check-in uses the logs' answer only when it
   * is "more": logs run low, so a lower figure may be missed food.
   */
  intake: {
    week: string;
    answer: IntakeAnswer | null;
    fromLogs: { answer: IntakeAnswer; days: number; avgKcal: number; avgTargetKcal: number } | null;
  } | null;
}

const round1 = (x: number) => Math.round(x * 10) / 10;
const round2 = (x: number) => Math.round(x * 100) / 100;
const round3 = (x: number) => Math.round(x * 1000) / 1000;
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? (s[mid] ?? 0) : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2;
};
const live = (records: readonly TargetRecord[]) => records.filter((r) => !r.undone);
const lastLive = (records: readonly TargetRecord[]) => live(records).at(-1);
const weekOf = (day: string) => weekStartLocal(localMidnight(day));
const offTarget = (a: IntakeAnswer | undefined): a is "less" | "more" =>
  a === "less" || a === "more";

/** Robust slope (per unit t) by iteratively reweighted least squares with Huber weights. */
export function huberSlope(points: Array<{ t: number; y: number }>): number {
  const pts = points.map((p) => ({ ...p, w: 1 }));
  const fit = () => {
    let sw = 0;
    let st = 0;
    let sy = 0;
    for (const p of pts) {
      sw += p.w;
      st += p.w * p.t;
      sy += p.w * p.y;
    }
    const tm = st / sw;
    const ym = sy / sw;
    let num = 0;
    let den = 0;
    for (const p of pts) {
      num += p.w * (p.t - tm) * (p.y - ym);
      den += p.w * (p.t - tm) ** 2;
    }
    const b = den === 0 ? 0 : num / den;
    return { a: ym - b * tm, b };
  };
  let { a, b } = fit();
  for (let k = 0; k < 50; k++) {
    const r = pts.map((p) => Math.abs(p.y - (a + b * p.t)));
    const c = 1.345 * Math.max(0.3, 1.4826 * median(r));
    for (const [i, p] of pts.entries()) {
      const ri = r[i] ?? 0;
      p.w = ri <= c ? 1 : c / ri;
    }
    const next = fit();
    const done = Math.abs(next.b - b) < 1e-9;
    ({ a, b } = next);
    if (done) break;
  }
  return b;
}

/**
 * The weigh-ins a weight slope reads: the accepted ones from `from` to before `to`, from the last
 * gap over CHECKIN.gapDays or confirmed jump on, so the slope never reads either as weeks of loss
 * or gain. The check-in and the verdict both read through it, so they count the same weigh-ins.
 */
export function slopePoints(weighIns: readonly WeighIn[], from: string, to: string): WeighIn[] {
  const all = accepted(weighIns);
  const pts = all.filter((p) => p.day >= from && p.day < to);
  let start = from;
  let p: WeighIn | undefined;
  for (const q of pts) {
    // A small confirmed edit (Hồ sơ) restarts only the average: the slope reads a jump as a restart.
    if (
      (p && daysBetween(p.day, q.day) > CHECKIN.gapDays) ||
      (q.status === "confirmed" && isJump(all, q))
    )
      start = q.day;
    p = q;
  }
  return pts.filter((x) => x.day >= start);
}

/** Huber slope of slopePoints, kg/day. */
const slopeKgPerDay = (pts: readonly WeighIn[]): number =>
  huberSlope(pts.map((p) => ({ t: daysBetween(pts[0]?.day ?? p.day, p.day), y: p.kg })));

/** Target of the newest live row in force on `day`. */
export function targetAt(records: readonly TargetRecord[], day: string): number | null {
  return live(records).findLast((r) => r.effectiveFrom <= day)?.targetKcal ?? null;
}

/**
 * The target Hôm nay shows for `row`: the stored number with the safety caps re-applied on this
 * body. The formula estimate uses the row's own weight, so a moving trend never shifts it. The
 * check-in starts from this number too, so a change is always measured from what the user saw.
 */
function shownTarget(row: TargetRecord, ctx: EnergyContext): number {
  const prior = maintenancePrior({ ...ctx, weightKg: Number(row.inputs.weightKg) }).kcal;
  return round10(
    clampTarget(row.targetKcal, {
      maintenanceKcal: row.maintenanceKcal,
      prevKcal: null,
      exemptStep: true,
      ctx,
      priorKcal: prior,
    }).kcal,
  );
}

/**
 * Maintenance the user vouched for: E of the newest live weekly row answered "Gần đúng", else 0.
 * ponytail: never expires, even across a goal change; upgrade path: expire it on a goal change or
 * after N weeks without an "about" answer.
 */
export function confirmedKcal(records: readonly TargetRecord[]): number {
  return (
    live(records).findLast((r) => r.kind === "weekly" && r.inputs.intake === "about")
      ?.maintenanceKcal ?? 0
  );
}

/**
 * Gain goal: the formula estimate at the epoch's start weight (start or goal-change row), else 0.
 * The upper band edge never sinks below it, so a gainer who loses weight is not
 * squeezed down week after week by a formula recomputed at the falling weight.
 */
export function gainAnchorKcal(records: readonly TargetRecord[], ctx: EnergyContext): number {
  if (ctx.goal !== "gain") return 0;
  const epoch = live(records).findLast((r) => r.kind !== "weekly");
  return epoch ? maintenancePrior({ ...ctx, weightKg: Number(epoch.inputs.weightKg) }).kcal : 0;
}

// Pregnancy or breastfeeding: no deficit, and never below the learned maintenance.
const frozenTarget = (ctx: EnergyContext, e: number) =>
  Math.max(ENERGY.floorKcal[ctx.sex], round10(e));

export function startRecord(ctx: EnergyContext, today: string): TargetRecord {
  const e = maintenancePrior(ctx).kcal;
  const frozen = ctx.limits.noCalorieDeficit;
  return {
    kind: "start",
    weekStart: weekOf(today),
    effectiveFrom: today,
    targetKcal: frozen ? frozenTarget(ctx, e) : initialTarget(ctx).kcal,
    maintenanceKcal: e,
    prevTargetKcal: null,
    status: frozen ? "paused_screening" : "calibrating",
    largeChangeDay: today,
    goal: ctx.goal,
    ratePctPerWeek: ctx.ratePctPerWeek,
    inputs: { readyFrom: mondayOnOrAfter(addDays(today, 21)), weightKg: ctx.weightKg },
    undone: false,
  };
}

/**
 * A new goal, or a new rate that changes the rate after the safety caps: two picks the cap turns
 * into the same rate (gain 0.25 and 0.5 for an advanced lifter) change nothing to recalibrate for.
 */
export function needsGoalChange(records: readonly TargetRecord[], ctx: EnergyContext): boolean {
  const last = lastLive(records);
  return (
    !!last &&
    (last.goal !== ctx.goal ||
      (last.ratePctPerWeek !== ctx.ratePctPerWeek &&
        effectiveRate({ ...ctx, ratePctPerWeek: last.ratePctPerWeek }) !== effectiveRate(ctx)))
  );
}

/** The row in force before today's changes: two changes on one day merge into one row. */
function beforeToday(records: readonly TargetRecord[], today: string): TargetRecord | undefined {
  const rows = live(records);
  const last = rows.at(-1);
  return last?.kind === "goal_change" && last.effectiveFrom === today ? rows.at(-2) : last;
}

/** New goal or rate: keeps E, jumps without the ±150 step, recalibrates from today. */
export function goalChangeRecord(
  records: readonly TargetRecord[],
  ctx: EnergyContext,
  today: string,
): TargetRecord {
  const prev = beforeToday(records, today) ?? startRecord(ctx, today);
  // E of the newest row: a goal change copies E, so it is prev's, unless a body edit earlier
  // today restarted E from the formula (bodyChangeRecord).
  const e = (lastLive(records) ?? prev).maintenanceKcal;
  const b = balanceKcal(effectiveRate(ctx), ctx.weightKg);
  const c = clampTarget(e + b, {
    maintenanceKcal: e,
    prevKcal: prev.targetKcal,
    exemptStep: true,
    ctx,
  });
  return {
    kind: "goal_change",
    weekStart: weekOf(today),
    effectiveFrom: today,
    targetKcal: round10(c.kcal),
    maintenanceKcal: e,
    prevTargetKcal: prev.targetKcal,
    status: "calibrating",
    largeChangeDay: today,
    goal: ctx.goal,
    ratePctPerWeek: ctx.ratePctPerWeek,
    inputs: { readyFrom: mondayOnOrAfter(addDays(today, 21)), weightKg: ctx.weightKg },
    undone: false,
  };
}

/** E came from the weight trend at least once: a live weekly row ran the full evaluation. */
export function learnedMaintenance(records: readonly TargetRecord[]): boolean {
  return live(records).some(
    (r) =>
      r.kind === "weekly" &&
      (r.status === "adjusted" || r.status === "on_track" || r.status === "recheck"),
  );
}

/**
 * A corrected sex, age, height or job while E is still the formula's (no learnedMaintenance): the
 * start rule again from today, filed as a goal change (no ±150 step, a new calibration).
 */
export function bodyChangeRecord(
  records: readonly TargetRecord[],
  ctx: EnergyContext,
  today: string,
): TargetRecord {
  return {
    ...startRecord(ctx, today),
    kind: "goal_change",
    prevTargetKcal: beforeToday(records, today)?.targetKcal ?? null,
  };
}

/**
 * A body edit in Hồ sơ. A correction that barely moves the target (spec §8.1's large change is over
 * 300 kcal) keeps the weigh-ins already collected: the calibration and its status carry on. A new
 * goal or rate the same day always recalibrates.
 */
export function bodyEditRecord(
  records: readonly TargetRecord[],
  ctx: EnergyContext,
  today: string,
): TargetRecord {
  const full = bodyChangeRecord(records, ctx, today);
  const before = beforeToday(records, today);
  if (
    !before ||
    needsGoalChange([before], ctx) ||
    Math.abs(full.targetKcal - before.targetKcal) > CHECKIN.largeChangeKcal
  )
    return full;
  return {
    ...full,
    status: before.status,
    largeChangeDay: before.largeChangeDay,
    inputs: { ...before.inputs, weightKg: ctx.weightKg },
  };
}

/**
 * The rate the targets in force use, as "Cách Forge tính" names it: 0 when the target is held at
 * maintenance (the energy.rate reason then carries no numbers).
 */
export const ratePctInForce = (reasons: readonly Reason[]): number =>
  Number(reasons.find((r) => r.ruleId === "energy.rate")?.params?.ratePct ?? 0);

/** The weekly check-in for Monday `monday`, driven by the weight trend only (see the plan's pseudocode). */
export function evaluateWeek(x: {
  monday: string;
  records: readonly TargetRecord[];
  weighIns: readonly WeighIn[];
  ctx: EnergyContext;
  intake?: Readonly<Record<string, IntakeAnswer>>;
}): TargetRecord {
  const { monday: m, records, ctx } = x;
  const intake = x.intake ?? {};
  const prev = lastLive(records);
  if (!prev) throw new Error("evaluateWeek needs a start row");
  // What Hôm nay showed last week (re-clamped on read, with that row's goal and rate): holds store
  // it, and the dead band, the step and Monday's "from" start from it, so no change is measured from
  // a number the user did not see.
  const prevT = shownTarget(prev, { ...ctx, goal: prev.goal, ratePctPerWeek: prev.ratePctPerWeek });
  const lcd = prev.largeChangeDay;
  const row = (
    status: CheckinStatus,
    targetKcal: number,
    maintenanceKcal: number,
    inputs: Record<string, number | string>,
    largeChangeDay = lcd,
  ): TargetRecord => ({
    kind: "weekly",
    weekStart: m,
    effectiveFrom: m,
    targetKcal,
    maintenanceKcal,
    prevTargetKcal: prevT,
    status,
    largeChangeDay,
    goal: ctx.goal,
    ratePctPerWeek: ctx.ratePctPerWeek,
    inputs: { ...inputs, weightKg: ctx.weightKg },
    undone: false,
  });
  const hold = (status: CheckinStatus, inputs: Record<string, number | string>) =>
    row(status, prevT, prev.maintenanceKcal, inputs);

  if (ctx.limits.noCalorieDeficit) {
    // Freeze (research A9); leaving it recalibrates, since pregnancy weigh-ins say nothing about E.
    const e = Math.max(maintenancePrior(ctx).kcal, prev.maintenanceKcal);
    return row("paused_screening", frozenTarget(ctx, e), e, {}, m);
  }
  const lastWeek = addDays(m, -7);
  const lastAnswer = intake[lastWeek];
  if (offTarget(lastAnswer)) return hold("intake_off", { intake: lastAnswer });

  // Window: the last 28 days, minus the days after a large change and every off-target week.
  const base = [addDays(m, -CHECKIN.windowDays), addDays(lcd, CHECKIN.transitionDays)]
    .sort()
    .at(-1) as string; // ISO days sort as strings
  const offWeek = Object.entries(intake)
    .filter(([w, a]) => offTarget(a) && addDays(w, 7) <= m)
    .map(([w]) => w)
    .sort()
    .at(-1);
  // An off-target week leaves water, salt and glycogen that drain over the next days (cutter-steady:
  // a trip week's +1.2 kg read as fat loss raised the target), so the window also skips the
  // settling days after it. The user's own answer, not the calendar, set the start: the hold line
  // says so.
  const offEnd = offWeek && addDays(offWeek, 7 + CHECKIN.settleDays);
  const offStart = offEnd && offEnd > base ? offEnd : undefined;
  const bound = offStart ?? base;
  const all = accepted(x.weighIns);
  const pts = slopePoints(all, bound, m);
  // The window starts at its first weigh-in that counts: a morning missed at the boundary (a trip,
  // Tết) moves the earliest Monday the 14-day span can be reached, and the hold says that Monday.
  const start = pts[0]?.day ?? bound;
  const restarted = all.some((p) => p.day >= bound && p.day < start);

  if (start > addDays(m, -CHECKIN.minSpanDays))
    return hold("calibrating", {
      // No weigh-in yet: the first can come today at the earliest.
      readyFrom: mondayOnOrAfter(
        addDays(pts[0]?.day ?? ([bound, m].sort().at(-1) as string), CHECKIN.minSpanDays),
      ),
      ...(offWeek && bound === offStart && !restarted ? { offWeek } : {}),
    });
  const last7 = all.filter((p) => p.day >= lastWeek && p.day < m).length;
  if (last7 < CHECKIN.minLast7) return hold("few_weighins", { last7 });
  const first = pts[0];
  const lastPt = pts.at(-1);
  const spanDays = first && lastPt ? daysBetween(first.day, lastPt.day) + 1 : 0;
  if (!first || !lastPt || pts.length < CHECKIN.minPoints || spanDays < CHECKIN.minSpanDays)
    return hold("too_little_data", { points: pts.length, spanDays });

  const s = slopeKgPerDay(pts);
  // Intake on day d moves the weight from d to d + 1.
  // ponytail: reads the stored rows, which equal the screen from the first Monday after a safety
  // cap moved it. Up to 6 days before that Monday read low, at most 6/28 of the jump in tBar; exact
  // needs the body of each past day, which this rule does not get.
  let sum = 0;
  const days = daysBetween(first.day, lastPt.day);
  for (let i = 0; i < days; i++) sum += targetAt(records, addDays(first.day, i)) ?? prevT;
  const tBar = sum / days;
  const eHat = tBar - ENERGY.rho * s;
  const e = Math.round(prev.maintenanceKcal + CHECKIN.gain * (eHat - prev.maintenanceKcal));
  const prior = maintenancePrior(ctx).kcal;
  const anchor = gainAnchorKcal(records, ctx);
  const bandLow = Math.round((1 - CHECKIN.maintenanceBand) * prior);
  // The upper edge opens only in a week answered "Gần đúng" (ruling P4); the lower edge always holds.
  const confirmed = lastAnswer === "about";
  let vouched = confirmedKcal(records);
  const bandHigh = Math.max(
    Math.round((1 + CHECKIN.maintenanceBand) * Math.max(prior, anchor)),
    vouched,
  );
  const ec = Math.min(confirmed ? Number.POSITIVE_INFINITY : bandHigh, Math.max(bandLow, e));
  if (confirmed) vouched = ec;
  const b = balanceKcal(effectiveRate(ctx), ctx.weightKg);
  const tc = clampTarget(ec + b, {
    maintenanceKcal: ec,
    prevKcal: prevT,
    exemptStep: false,
    ctx,
  });
  const side = tc.kcal > prevT ? "up" : tc.kcal < prevT ? "down" : null;
  // The target after the ±150 step alone (clampTarget's first link), before the deficit cap and
  // the floor: when those safety caps, not the data, held the target, "Calo tuần này" says so.
  const stepped = Math.min(prevT + CHECKIN.stepKcal, Math.max(prevT - CHECKIN.stepKcal, ec + b));
  const capHeld =
    (tc.bound.includes("deficit") || tc.bound.includes("floor")) &&
    Math.abs(stepped - prevT) >= CHECKIN.deadBandKcal;
  // Two evaluations running on the same side of the target skip the dead band.
  const persistent = side !== null && prev.kind === "weekly" && prev.inputs.side === side;
  // A gain goal never loses calories while the trend stores at most half the planned surplus.
  const gainStalled = ctx.goal === "gain" && ENERGY.rho * s <= CHECKIN.gainStallShare * b;
  let gainHeld = false;
  // Under BMI 20 (Forge's "low" band and below) the target never goes down, whatever the goal: a
  // lose goal already gets no deficit there, and a rising scale must not cut a recomp or a gain
  // below the formula's maintenance either (audit 2026-11-11, finding 2). It may still go up.
  const leanHeld = side === "down" && bmi(ctx.weightKg, ctx.heightCm) < ENERGY.lowBmi;
  let status: CheckinStatus;
  let t: number;
  if (ec !== e) {
    status = "recheck"; // at the band edge the target never goes down
    t = Math.max(prevT, round10(tc.kcal));
  } else if (
    round10(tc.kcal) === prevT ||
    (!persistent && Math.abs(tc.kcal - prevT) < CHECKIN.deadBandKcal && tc.lo <= prevT)
  ) {
    status = "on_track";
    t = prevT;
  } else if (gainStalled && side === "down") {
    gainHeld = true;
    status = "on_track";
    t = prevT;
  } else if (leanHeld) {
    status = "on_track";
    t = prevT;
  } else {
    status = "adjusted";
    t = round10(tc.kcal);
  }
  return row(
    status,
    t,
    ec,
    {
      windowStart: start,
      points: pts.length,
      spanDays,
      slopeKgPerWeek: round3(7 * s),
      ratePct: round2((700 * s) / ctx.weightKg),
      meanTargetKcal: round1(tBar),
      estimateKcal: Math.round(eHat),
      bound: tc.bound.join(","),
      // A hold under BMI 20 is a safety limit's too: the card names the number it kept away from.
      ...(capHeld
        ? { wantedKcal: round10(stepped) }
        : leanHeld && !gainHeld && status === "on_track" && round10(tc.kcal) < prevT
          ? { wantedKcal: round10(tc.kcal) }
          : {}),
      ...(gainHeld ? { gainHeldKcal: round10(tc.kcal) } : {}),
      ...(side ? { side } : {}),
      ...(status === "recheck" ? { priorKcal: prior, bandLow, bandHigh } : {}),
      ...(confirmed ? { intake: "about" } : {}),
    },
    Math.abs(t - prevT) > CHECKIN.largeChangeKcal ? m : lcd,
  );
}

/** Display-only warnings: fast loss two evaluations running, three at the floor, a cut held at BMI < 20. */
export function targetWarnings(
  records: readonly TargetRecord[],
  ctx: EnergyContext,
): TargetWarning[] {
  const weekly = live(records).filter((r) => r.kind === "weekly");
  const lowBmi = bmi(ctx.weightKg, ctx.heightCm) < ENERGY.lowBmi;
  const fastPct = lowBmi ? WARNING.fastLossLowBmiPct : WARNING.fastLossPct;
  const rates = weekly
    .filter((r) => typeof r.inputs.ratePct === "number")
    .slice(-WARNING.fastLossEvaluations);
  const lastThree = weekly.slice(-WARNING.atFloorEvaluations);
  const out: TargetWarning[] = [];
  if (
    rates.length === WARNING.fastLossEvaluations &&
    rates.every((r) => Number(r.inputs.ratePct) < -fastPct)
  )
    out.push("fast_loss");
  if (
    lastThree.length === WARNING.atFloorEvaluations &&
    lastThree.every((r) => r.targetKcal === ENERGY.floorKcal[ctx.sex])
  )
    out.push("at_floor");
  if (ctx.goal === "lose" && lowBmi) out.push("lean_cut");
  return out;
}

/** Check-ins held for want of weigh-ins: the target stays, and no new calories are announced. */
export const DATA_HOLDS: readonly CheckinStatus[] = [
  "calibrating",
  "few_weighins",
  "too_little_data",
];

/** Today's targets, with the safety caps re-applied on read and the reasons in display order. */
export function targetsView(x: {
  records: readonly TargetRecord[];
  ctx: EnergyContext;
  today: string;
}): TargetsView {
  const { records, ctx, today } = x;
  const latest = lastLive(records);
  if (!latest) throw new Error("targetsView needs a start row");
  const e = latest.maintenanceKcal;
  // The formula estimate and macros use the weight stored on the row, so a moving trend never shifts them.
  const rowCtx: EnergyContext = { ...ctx, weightKg: Number(latest.inputs.weightKg) };
  const priorFull = maintenancePrior(rowCtx);
  const prior = priorFull.kcal;
  const targetKcal = shownTarget(latest, ctx);
  const reclamped = targetKcal !== latest.targetKcal;
  const thisWeek = weekOf(today);
  const tail = records.at(-1);
  // This week's change was undone: last week's row is in force again, but its hold or recheck
  // status (and readyFrom) describes last week, so the view keeps the undone row's own status.
  const undoneTail = tail?.kind === "weekly" && tail.weekStart === thisWeek && tail.undone;
  const status = ctx.limits.noCalorieDeficit
    ? "paused_screening"
    : undoneTail
      ? tail.status
      : latest.status;
  // The row's weight drives the estimate; but a lose goal under BMI 20 on the current weight is
  // held at maintenance (the clamp above), so its rate and protein read the current weight too
  // and never describe a deficit the target no longer has.
  const heldCtx = loseAtLowBmi(ctx) ? ctx : rowCtx;
  const macros = macroTargets(targetKcal, heldCtx);

  const changeRow =
    !reclamped &&
    tail?.kind === "weekly" &&
    tail.weekStart === thisWeek &&
    tail.prevTargetKcal !== null &&
    // A change the user already saw (a re-clamp during the week) is no change on Monday.
    tail.targetKcal !== tail.prevTargetKcal &&
    (tail.status === "adjusted" || tail.status === "recheck")
      ? tail
      : null;
  const weekChange = changeRow
    ? {
        fromKcal: changeRow.prevTargetKcal ?? changeRow.targetKcal,
        toKcal: changeRow.targetKcal,
        undone: changeRow.undone,
      }
    : null;
  const undoable = !!changeRow && !changeRow.undone && changeRow.status === "adjusted";
  const rows = live(records);
  const switchAt = rows.findLastIndex((row, i) => {
    const before = rows[i - 1];
    return (
      row.kind === "goal_change" &&
      before?.goal === row.goal &&
      before.ratePctPerWeek !== row.ratePctPerWeek
    );
  });
  const switchRow = rows[switchAt];
  const rateSwitch = switchRow
    ? {
        day: switchRow.effectiveFrom,
        fromRatePct: (rows[switchAt - 1] as TargetRecord).ratePctPerWeek,
        fromKcal: switchRow.prevTargetKcal ?? switchRow.targetKcal,
        toKcal: switchRow.targetKcal,
      }
    : null;
  const goalSwitch =
    rows.findLast((row, i) => {
      const before = rows[i - 1];
      return !!before && before.goal !== row.goal;
    })?.effectiveFrom ?? null;

  const epoch = live(records).findLastIndex((r) => r.kind !== "weekly");
  const hasEstimate = live(records)
    .slice(epoch + 1)
    .some((r) => r.status === "adjusted" || r.status === "on_track");
  const warnings = targetWarnings(records, ctx);

  const r = effectiveRate(heldCtx);
  const b = balanceKcal(r, heldCtx.weightKg);
  const direction = (v: number) => (v < 0 ? "giảm" : "tăng");
  const reasons: Reason[] = [
    {
      ruleId: "energy.maintenance",
      params: {
        kcal: e,
        prior,
        rmr: Math.round(rmr(rowCtx).mifflin),
        pal: round2(pal(ctx.jobActivity, ctx.daysPerWeek, ctx.minutesPerSession)),
        low: priorFull.low,
        high: priorFull.high,
      },
    },
    r === 0
      ? { ruleId: "energy.rate" }
      : {
          ruleId: "energy.rate",
          params: {
            direction: direction(r),
            ratePct: round2(Math.abs(r)),
            kgPerWeek: round2((Math.abs(r) * heldCtx.weightKg) / 100),
            eat: r < 0 ? "ít hơn" : "nhiều hơn",
            balance: Math.round(Math.abs(b)),
          },
        },
  ];
  const capped = clampTarget(e + b, {
    maintenanceKcal: e,
    prevKcal: null,
    exemptStep: true,
    ctx,
    priorKcal: prior,
  });
  // Pregnant or breastfeeding: no kcal figure as a target or a limit (NASEM 2023), so no floor.
  if (!ctx.limits.noCalorieDeficit && (capped.bound.length > 0 || warnings.length > 0))
    reasons.push({
      ruleId: "energy.caps",
      params: { floor: ENERGY.floorKcal[ctx.sex], gap: Math.abs(targetKcal - e) },
    });
  reasons.push({
    ruleId: "protein.target",
    // A kidney user is never told to eat more protein (owner ruling): the grams go as a ceiling,
    // and 0.4 g/kg × 3–4 meals would exceed the 0.8 g/kg cap, so the per-meal sentence goes.
    params: ctx.limits.noHighProtein
      ? { gPerKg: macros.proteinGPerKg, ceiling: macros.proteinG }
      : {
          gPerKg: macros.proteinGPerKg,
          grams: macros.proteinG,
          perMeal: macros.proteinPerMealG,
        },
  });
  reasons.push({
    ruleId: "macros.split",
    // Fat and carbs are shares of the kcal target, which a pregnant or breastfeeding user has not.
    params: ctx.limits.noCalorieDeficit
      ? { fiber: macros.fiberG, fiberMin: macros.fiberMinG }
      : { fat: macros.fatG, carb: macros.carbG, fiber: macros.fiberG, fiberMin: macros.fiberMinG },
  });
  if (Object.values(ctx.limits).some(Boolean)) reasons.push({ ruleId: "safety.limits" });

  const inp = latest.inputs;
  if (DATA_HOLDS.includes(status)) {
    const params: Record<string, string | number> = {};
    if (status === "calibrating") {
      params.readyFrom = String(inp.readyFrom);
      if (typeof inp.offWeek === "string") params.offWeek = inp.offWeek;
    }
    if (status === "few_weighins") params.last7 = Number(inp.last7);
    if (status === "too_little_data") {
      if (Number(inp.points) < CHECKIN.minPoints) params.points = Number(inp.points);
      if (Number(inp.spanDays) < CHECKIN.minSpanDays) params.spanDays = Number(inp.spanDays);
    }
    reasons.push({ ruleId: "checkin.calibrating", params });
  } else if (status === "intake_off") {
    reasons.push({
      ruleId: "checkin.intake",
      params: { intake: inp.intake === "less" ? "ít hơn" : "nhiều hơn" },
    });
  } else if (status === "recheck") {
    reasons.push({
      ruleId: "checkin.recheck",
      params: {
        prior: Number(inp.priorKcal),
        low: Number(inp.bandLow),
        high: Number(inp.bandHigh),
        edge: e <= Number(inp.bandLow) ? "dưới" : "trên",
      },
    });
  }

  const keptRow =
    !reclamped &&
    latest.kind === "weekly" &&
    latest.status === "on_track" &&
    latest.weekStart === thisWeek
      ? latest
      : null;
  const adjustRow = weekChange && !weekChange.undone ? changeRow : keptRow;
  if (adjustRow) {
    const slope = Number(adjustRow.inputs.slopeKgPerWeek);
    const observedKg = round2(Math.abs(slope));
    const from = adjustRow.prevTargetKcal ?? adjustRow.targetKcal;
    // A target the safety caps held carries the number Forge wanted, never "under 50 kcal", and
    // so does a week the cap itself drifted the target: one situation, one explanation. A recheck
    // has its own line, and a cap that lifted a raise wanted nothing lower.
    const wantedKcal = adjustRow.inputs.wantedKcal;
    const wanted =
      adjustRow.status !== "recheck" &&
      adjustRow.inputs.gainHeldKcal === undefined &&
      typeof wantedKcal === "number" &&
      wantedKcal < from
        ? wantedKcal
        : null;
    reasons.push({
      ruleId: "checkin.weekly_adjust",
      params: {
        ...(adjustRow !== keptRow
          ? { from, to: adjustRow.targetKcal }
          : adjustRow.inputs.gainHeldKcal !== undefined
            ? { gainHeld: targetKcal }
            : wanted === null
              ? { kept: targetKcal }
              : {}),
        ...(wanted === null ? {} : { wanted }),
        ...(observedKg === 0 ? {} : { direction: direction(slope), observedKg }),
        points: Number(adjustRow.inputs.points),
        maintenance: adjustRow.maintenanceKcal,
      },
    });
  }
  return {
    targetKcal,
    maintenanceKcal: e,
    status,
    macros,
    weekChange,
    rateSwitch,
    goalSwitch,
    undoable,
    hasEstimate,
    warnings,
    reasons,
  };
}
