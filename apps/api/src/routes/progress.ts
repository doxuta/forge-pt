import { exerciseById } from "@forge/content";
import {
  dayFlags,
  dayMarks,
  energyTargets,
  foodLogItems,
  profiles,
  programs,
  sessions,
  setLogs,
  sleepLogs,
  sportSessions,
  stepLogs,
  waistLogs,
  weighIns,
} from "@forge/db";
import {
  addDays,
  analyzeBody,
  bestsFrom,
  bmi,
  bmiBand,
  bmiShown,
  bodyVerdict,
  buildSession,
  currentWeight,
  daysBetween,
  E1RM_GAIN_PCT_4W,
  EASED_RULES,
  e1rmPoints,
  FOOD_DAYS_BACK,
  type FoodDay,
  foodTotals,
  formatNumberVi,
  type HabitStatus,
  latestWaist,
  localDate,
  localMidnight,
  MACROS,
  measureDue,
  type ProgramSpan,
  type ProgressLift,
  type ProgressView,
  plannedDays,
  projectionBand,
  type Reason,
  ratePctInForce,
  readGirths,
  type SetLog,
  type SportEntry,
  sessionMinutes,
  TEMPLATES,
  trendRate,
  type WeekStreak,
  weekCheck,
  weekStartLocal,
  weekStreak,
  weightTrend,
  whtrShown,
} from "@forge/engine";
import { and, asc, desc, eq, gte, inArray, isNull, lt, lte } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { requireNotBlocked } from "../auth/screening-guard.ts";
import { loadTargets, targetsOn } from "../nutrition/targets.ts";
import { loadEngineInputs } from "../training/assemble.ts";
import { loadBodyInputs } from "../training/body.ts";
import { loadHabit } from "../training/habit.ts";
import { lastMeasureDay, seriesOf } from "./body.ts";

const WINDOW_DAYS = 84;
/** "Ăn từng ngày": two weeks, today included. */
const FOOD_DAYS = 14;

/**
 * Each of `days` (by default the last FOOD_DAYS, newest first) that had a target or has meals, in
 * that order; today reads Hôm nay's own numbers.
 */
export async function foodDaysFor(
  db: AppDeps["db"],
  userId: string,
  at: Date,
  today: { day: string; kcal: number; proteinG: number },
  days: string[] = Array.from({ length: FOOD_DAYS }, (_, i) => addDays(today.day, -i)),
): Promise<FoodDay[]> {
  if (days.length === 0) return [];
  // ISO days sort as text.
  const sorted = [...days].sort();
  const oldest = sorted[0] as string;
  const newest = sorted.at(-1) as string;
  const [rows, targets, marks] = await Promise.all([
    db
      .select({
        day: foodLogItems.day,
        kcal: foodLogItems.kcal,
        proteinG: foodLogItems.proteinG,
        fatG: foodLogItems.fatG,
        carbG: foodLogItems.carbG,
        estimate: foodLogItems.estimate,
      })
      .from(foodLogItems)
      .where(
        and(
          eq(foodLogItems.userId, userId),
          isNull(foodLogItems.deletedAt),
          gte(foodLogItems.day, oldest),
          lte(foodLogItems.day, newest),
        ),
      ),
    targetsOn(db, userId, at, days),
    db
      .select({ day: dayMarks.day })
      .from(dayMarks)
      .where(
        and(
          eq(dayMarks.userId, userId),
          eq(dayMarks.food, true),
          gte(dayMarks.day, oldest),
          lte(dayMarks.day, newest),
        ),
      ),
  ]);
  const marked = new Set(marks.map((m) => m.day));
  targets.set(today.day, { kcal: today.kcal, proteinG: today.proteinG });
  // Meals logged for a day before the first target (Bữa ăn takes the week before onboarding) are
  // judged against the first target Forge set, so Tiến độ counts the days Bữa ăn lists.
  const first = targets.get([...targets.keys()].sort()[0] as string);
  return days.flatMap((day) => {
    const items = rows.filter((r) => r.day === day);
    const target = targets.get(day) ?? (items.length > 0 ? first : undefined);
    if (!target) return [];
    const totals = items.length > 0 ? foodTotals(items) : null;
    return [
      {
        day,
        kcal: totals?.kcal ?? null,
        proteinG: totals?.proteinG ?? null,
        approx: totals?.approx ?? false,
        targetKcal: target.kcal,
        targetProteinG: target.proteinG,
        ...(items.length === 0 && marked.has(day) && { marked: true as const }),
      },
    ];
  });
}

/** GET /api/stats. `habit` is null without an active program. */
export type Stats = WeekStreak & {
  /**
   * Sessions the plan has each week; weekTarget (one fewer) is what keeps the streak in a week with
   * no day marked ill or away.
   */
  planned: number;
  /** Done gym sessions in each of the last 6 weeks (Monday first), oldest first, this week last. */
  lastWeeks: Array<{ week: string; done: number }>;
  habit: HabitStatus | null;
  /** This week, Monday to Sunday: minutes of finished sessions and sports started that day. */
  days: Array<{ day: string; minutes: number }>;
  /** No tape measurement within the cadence chosen in the profile. */
  measureDue: boolean;
};
const round2 = (x: number) => Math.round(x * 100) / 100;

type Db = AppDeps["db"];

/** e1RM points of each main lift over the window, with the next session's first set; [] without a program. */
export async function liftsFor(
  db: Db,
  userId: string,
  now: Date,
  from: string,
  /** The caller's loadEngineInputs of the same `now`, to read the history once. */
  preloaded?: Awaited<ReturnType<typeof loadEngineInputs>>,
): Promise<ProgressLift[]> {
  let loaded: Awaited<ReturnType<typeof loadEngineInputs>>;
  try {
    loaded = preloaded ?? (await loadEngineInputs(db, userId, now));
  } catch (e) {
    if (e instanceof HTTPException && e.status === 409) return [];
    throw e;
  }
  // The full map: the builder's input.lastExerciseForItem keeps only the items it must not change.
  const { input, sessions: all, lastExerciseForItem } = loaded;
  const ids = new Set<string>();
  for (const slot of TEMPLATES[input.templateKey].slots)
    for (const [i, item] of slot.items.entries()) {
      const id = item.role === "main" && lastExerciseForItem.get(`${slot.key}:${i}`);
      if (id) ids.add(id);
    }
  const inWindow = all.filter((s) => s.status === "done" && localDate(s.startedAt) >= from);
  // A main lift swapped away mid-session (or by a stall) keeps the points it logged in the window.
  for (const s of inWindow)
    for (const pe of s.plan.exercises) if (pe.role === "main") ids.add(pe.exerciseId);
  // Each session's exercises it lightened on purpose: their points do not judge strength.
  const isEased = (r: Reason) => EASED_RULES.has(r.ruleId);
  const done = inWindow.map((s) => ({
    day: localDate(s.startedAt),
    sets: s.logs,
    // A lift swapped in is picked and loaded by the lifter, not eased: only the planned id counts.
    // A break's whole ramp is eased, though only its first session cuts the load: the session's own
    // reason says so for every exercise in it.
    eased: new Set(
      s.plan.exercises
        .filter((e) => s.plan.reasons.some(isEased) || e.reasons.some(isEased))
        .map((e) => e.exerciseId),
    ),
  }));
  const plan = buildSession(input);
  // What Tuần calls stalled and acts on: a cut's "keep" says no such thing.
  const stalled = new Set(
    [...input.stallActions]
      .filter(([, action]) => action !== "keep")
      .map(([itemKey]) => lastExerciseForItem.get(itemKey)),
  );
  return [...ids].flatMap((id): ProgressLift[] => {
    const ex = exerciseById(id);
    if (!ex?.e1rmEligible) return [];
    const points = e1rmPoints(ex, done);
    const last = points.at(-1);
    if (!last) return [];
    const pe = plan.exercises.find((e) => e.exerciseId === id);
    const first = pe?.sets[0];
    return [
      {
        exerciseId: id,
        nameVi: ex.nameVi,
        points,
        ...(stalled.has(id) && { stalled: true as const }),
        next:
          pe && first
            ? { loadKg: first.loadKg, reps: first.targetReps, reasons: pe.reasons }
            : null,
        reason: { ruleId: "progress.e1rm_trend", params: { exercise: ex.nameVi, e1rm: last.e1rm } },
      },
    ];
  });
}

/** GET /api/progress; also the assistant's context. 409 without a profile. */
export async function progressView(db: Db, userId: string, at: Date): Promise<ProgressView> {
  // Runs first: 409 without a profile, and writes this week's check-in like Today does (and a
  // goal change, which the goal switch below reads).
  const targets = await loadTargets(db, userId, at);
  // Phân tích cơ thể in brief for Hỏi Forge (addendum §11.3), read alongside the rest. Its failure
  // never takes Tiến độ down.
  const analysis = loadBodyInputs(db, userId, at)
    .then(({ input, focus }) => {
      const { headline } = analyzeBody(input);
      return {
        headlineVi: headline.vi,
        headlineEn: headline.en,
        focus: focus.muscles.map((m) => ({
          muscle: m.muscle,
          source: m.source,
          points: m.points,
          signals: m.signals.map(({ source, level }) => ({ source, level })),
          verdict: m.follow?.judged.verdict ?? null,
          extraSets: m.follow?.ladder.extra ?? 0,
        })),
      };
    })
    .catch(() => null);
  const [[profile], weighs, waist, goals] = await Promise.all([
    db.select().from(profiles).where(eq(profiles.userId, userId)),
    db
      .select({ day: weighIns.day, kg: weighIns.kg, status: weighIns.status })
      .from(weighIns)
      .where(eq(weighIns.userId, userId))
      .orderBy(asc(weighIns.day)),
    db
      .select({ day: waistLogs.day, cm: waistLogs.cm })
      .from(waistLogs)
      .where(eq(waistLogs.userId, userId))
      .orderBy(asc(waistLogs.day)),
    db
      .select({
        goal: energyTargets.goal,
        ratePctPerWeek: energyTargets.ratePctPerWeek,
        effectiveFrom: energyTargets.effectiveFrom,
      })
      .from(energyTargets)
      .where(and(eq(energyTargets.userId, userId), isNull(energyTargets.undoneAt)))
      .orderBy(asc(energyTargets.id)),
  ]);
  if (!profile) throw new HTTPException(409, { message: "Cần điền hồ sơ trước" });
  const from = addDays(localDate(at), -(WINDOW_DAYS - 1));
  // The last real switch of goal or rate: a body edit or a confirmed jump is filed as a goal change
  // too, but keeps both. The verdict reads only what came after it, so a cut is never judged as a
  // bulk, nor weeks at 0.25 %/week by a 0.5 % chosen today.
  const switchedOn =
    goals.findLast((g, i) => {
      const before = goals[i - 1];
      return !!before && (g.goal !== before.goal || g.ratePctPerWeek !== before.ratePctPerWeek);
    })?.effectiveFrom ?? null;

  // The trend runs over every weigh-in so the window's first point is already settled.
  const series = weightTrend(weighs);
  const rate = trendRate(series, targets.day);
  const lastTrend = series.at(-1);
  // A maintenance clamped at its edge (recheck) is not trusted for a forecast.
  const projection =
    targets.hasEstimate &&
    targets.status !== "paused_screening" &&
    targets.status !== "recheck" &&
    lastTrend
      ? projectionBand({
          trendKg: lastTrend.kg,
          targetKcal: targets.targetKcal,
          maintenanceKcal: targets.maintenanceKcal,
          heightCm: profile.heightCm,
          goal: profile.goal,
        })
      : null;

  const weightKg = currentWeight(weighs, profile.weightKg);
  const rawBmi = bmi(weightKg, profile.heightCm);
  const bmiValue = bmiShown(rawBmi);
  const waistCm = latestWaist(waist, profile.waistCm);
  const whtr = waistCm !== null ? whtrShown(waistCm, profile.heightCm) : null;
  const lifts = await liftsFor(db, userId, at, from);
  const foodDays = await foodDaysFor(db, userId, at, {
    day: targets.day,
    kcal: targets.targetKcal + targets.sportKcal,
    proteinG: targets.macros.proteinG,
  });
  // "Tuần qua": the 7 days before today.
  const weekFrom = addDays(targets.day, -7);
  const [sleep, done, steps, flags, spans] = await Promise.all([
    db
      .select({
        day: sleepLogs.day,
        bedTime: sleepLogs.bedTime,
        wakeTime: sleepLogs.wakeTime,
        minutes: sleepLogs.minutes,
      })
      .from(sleepLogs)
      .where(and(eq(sleepLogs.userId, userId), gte(sleepLogs.day, addDays(targets.day, -13))))
      .orderBy(desc(sleepLogs.day)),
    // By the day a session started, as the streak and the week count it: one past midnight is
    // still the evening's.
    db
      .select({ startedAt: sessions.startedAt })
      .from(sessions)
      .where(
        and(
          eq(sessions.userId, userId),
          eq(sessions.status, "done"),
          gte(sessions.startedAt, localMidnight(weekFrom)),
          lt(sessions.startedAt, localMidnight(targets.day)),
        ),
      ),
    db
      .select({ day: stepLogs.day, steps: stepLogs.steps })
      .from(stepLogs)
      .where(and(eq(stepLogs.userId, userId), gte(stepLogs.day, addDays(targets.day, -13))))
      .orderBy(desc(stepLogs.day)),
    db
      .select({ day: dayFlags.day })
      .from(dayFlags)
      .where(and(eq(dayFlags.userId, userId), gte(dayFlags.day, weekFrom))),
    // Every program, active or not: the first one starts the habit, a later one starts nothing over.
    programSpans(db, userId),
  ]);
  // Steps: the newest log of the last 7 days (today included: it describes the days before),
  // and the newest of the 7 before that.
  const stepsIn = (from: string, to: string) =>
    steps.find((s) => s.day >= from && s.day <= to)?.steps ?? null;
  const inWeek = (day: string) => day >= weekFrom && day < targets.day;
  const flagged = new Set(flags.map((f) => f.day).filter(inWeek));
  // No program: nothing is planned at all. Days before the first one are never missed sessions, and
  // a change of program later on starts nothing over.
  const firstDay = spans[0]?.from;
  const check = weekCheck({
    days: foodDays.filter((d) => inWeek(d.day)),
    nights: sleep.filter((n) => inWeek(n.day)),
    // Done sessions, as the streak counts them, so a week it calls met never reads short here.
    sessionsDone: done.length,
    flaggedDays: flagged.size,
    beforeProgram: firstDay === undefined ? 7 - flagged.size : 0,
    proteinCeiling: targets.macros.proteinGPerKg === MACROS.proteinGPerKg.kidney,
    steps: {
      avg: stepsIn(addDays(targets.day, -6), targets.day),
      prevAvg: stepsIn(addDays(targets.day, -13), addDays(targets.day, -7)),
    },
    weightKg,
    daysPerWeek: plannedDays(spans, weekFrom, targets.day) ?? profile.daysPerWeek,
    ...(firstDay !== undefined && { daysInPlan: daysBetween(firstDay, targets.day) }),
    checkinStatus: targets.status,
    ...(targets.weekChange &&
      !targets.weekChange.undone && {
        targetChange: { fromKcal: targets.weekChange.fromKcal, toKcal: targets.weekChange.toKcal },
      }),
  });

  const reasons: Reason[] = [];
  const trendReason = targets.reasons.find((r) => r.ruleId === "weight.trend");
  if (trendReason) reasons.push(trendReason);
  const band8 = projection?.find((p) => p.weeks === 8);
  if (band8)
    reasons.push({
      ruleId: "progress.weight_band",
      params: { weeks: 8, low: band8.low, high: band8.high },
    });
  reasons.push({
    ruleId: "body.measures",
    params: { bmi: bmiValue, ...(whtr !== null ? { whtr } : {}) },
  });
  reasons.push(
    waistCm !== null ? { ruleId: "body.waist", params: { cm: waistCm } } : { ruleId: "body.waist" },
  );
  const [lo, hi] = E1RM_GAIN_PCT_4W[profile.level];
  reasons.push({
    ruleId: "progress.strength_range",
    params: { level: profile.level, range: `${formatNumberVi(lo)}–${formatNumberVi(hi)}%` },
  });
  // The effective rate after the caps, the same number Today shows: the plan the user is really on.
  const ratePct = ratePctInForce(targets.reasons);
  if (ratePct !== 0) {
    if (profile.goal === "gain")
      reasons.push({ ruleId: "progress.lean_gain_range", params: { rate: ratePct } });
    if (profile.goal === "lose")
      reasons.push({ ruleId: "progress.cut_expectation", params: { rate: ratePct } });
  }

  const view: ProgressView = {
    weighIns: weighs.filter((w) => w.day >= from),
    // `restart` rides along: the chart starts a new line at a confirmed jump.
    trend: series.filter((p) => p.day >= from).map((p) => ({ ...p, kg: round2(p.kg) })),
    rateKgPerWeek: rate ? round2(rate.kgPerWeek) : null,
    projection,
    // The held target's own reason wins: more weigh-ins would not bring a projection back.
    projectionHeld:
      targets.status === "paused_screening"
        ? "screening"
        : targets.status === "recheck"
          ? "recheck"
          : targets.status === "intake_off" ||
              targets.reasons.some((r) => r.ruleId === "checkin.calibrating" && r.params?.offWeek)
            ? "intake"
            : null,
    body: {
      bmi: bmiValue,
      bmiBand: bmiBand(rawBmi),
      heightCm: profile.heightCm,
      whtr,
      waistCm,
      waistDay: waist.at(-1)?.day ?? null,
    },
    waist,
    lifts,
    foodDays,
    sleep,
    weekCheck: check,
    verdict: bodyVerdict({
      goal: profile.goal,
      ratePctPerWeek: ratePct,
      weightKg,
      heightCm: profile.heightCm,
      today: targets.day,
      weighIns: weighs,
      girths: readGirths(await seriesOf(db, userId), targets.day),
      lifts,
      since: switchedOn,
    }),
    analysis: await analysis,
    level: profile.level,
    goal: profile.goal,
    ratePctPerWeek: ratePct,
    reasons,
  };
  return view;
}

/** Every program of the user, oldest first: each was in force until the next one started. */
async function programSpans(db: Db, userId: string): Promise<ProgramSpan[]> {
  const rows = await db
    .select({ templateKey: programs.templateKey, startedAt: programs.startedAt })
    .from(programs)
    .where(eq(programs.userId, userId))
    .orderBy(asc(programs.startedAt));
  return rows.map((p) => ({
    from: localDate(p.startedAt),
    // A program has no days column: its template has one slot per training day.
    daysPerWeek: TEMPLATES[p.templateKey].slots.length,
  }));
}

/** GET /api/stats; also the assistant's context. 409 without a profile. */
export async function statsView(db: Db, userId: string, at: Date): Promise<Stats> {
  const monday = weekStartLocal(at);
  const weekFrom = localMidnight(monday);
  const weekTo = localMidnight(addDays(monday, 7));
  const [[profile], [program], spans, done, habit, sports, lastMeasured, flags] = await Promise.all(
    [
      db
        .select({
          daysPerWeek: profiles.daysPerWeek,
          cadenceDays: profiles.measureCadenceDays,
        })
        .from(profiles)
        .where(eq(profiles.userId, userId)),
      db
        .select({ templateKey: programs.templateKey })
        .from(programs)
        .where(and(eq(programs.userId, userId), eq(programs.active, true)))
        .orderBy(desc(programs.startedAt))
        .limit(1),
      programSpans(db, userId),
      db
        .select({
          startedAt: sessions.startedAt,
          finishedAt: sessions.finishedAt,
          pausedMs: sessions.pausedMs,
        })
        .from(sessions)
        .where(and(eq(sessions.userId, userId), eq(sessions.status, "done"))),
      // Reads programs.startedAt and today's in-progress session; the streak counts done ones only.
      loadHabit(db, userId, at),
      db
        .select({ startedAt: sportSessions.startedAt, minutes: sportSessions.durationMin })
        .from(sportSessions)
        .where(
          and(
            eq(sportSessions.userId, userId),
            gte(sportSessions.startedAt, weekFrom),
            lt(sportSessions.startedAt, weekTo),
          ),
        ),
      lastMeasureDay(db, userId),
      // Days marked ill or away: the streak does not count them as missed sessions.
      db.select({ day: dayFlags.day }).from(dayFlags).where(eq(dayFlags.userId, userId)),
    ],
  );
  if (!profile) throw new HTTPException(409, { message: "Cần điền hồ sơ trước" });
  // A program has no days column: its template has one slot per training day.
  const daysPerWeek = program ? TEMPLATES[program.templateKey].slots.length : profile.daysPerWeek;
  // Minutes moved on each day of this week, Monday first: finished sessions and sports.
  const minutes = new Map<string, number>();
  const add = (startedAt: Date, n: number) => {
    if (startedAt < weekFrom || startedAt >= weekTo) return;
    const day = localDate(startedAt);
    minutes.set(day, (minutes.get(day) ?? 0) + n);
  };
  for (const s of done) if (s.finishedAt) add(s.startedAt, sessionMinutes(s, s.finishedAt));
  for (const s of sports) add(s.startedAt, s.minutes);
  const doneDays = done.map((s) => localDate(s.startedAt));
  const stats: Stats = {
    ...weekStreak(
      done.map((s) => s.startedAt),
      daysPerWeek,
      at,
      flags.map((f) => f.day),
      (week) => plannedDays(spans, week, addDays(week, 7)) ?? daysPerWeek,
    ),
    planned: daysPerWeek,
    lastWeeks: Array.from({ length: 6 }, (_, i) => {
      const week = addDays(monday, -7 * (5 - i));
      const next = addDays(week, 7);
      const done = doneDays.filter((d) => d >= week && d < next).length;
      return { week, done };
    }),
    habit,
    days: Array.from({ length: 7 }, (_, i) => {
      const day = addDays(monday, i);
      return { day, minutes: minutes.get(day) ?? 0 };
    }),
    measureDue: measureDue(lastMeasured, localDate(at), profile.cadenceDays),
  };
  return stats;
}

export function progressRoutes(deps: AppDeps) {
  const { db, now } = deps;
  return (
    new Hono<AuthVars>()
      .get("/progress", requireUser(deps), requireNotBlocked(deps), async (c) =>
        c.json(await progressView(db, c.var.user.id, now())),
      )
      // "Ăn uống từng ngày" as a calendar: every day of one month up to today that had a target or
      // has meals, oldest first. A month is "YYYY-MM"; a month after today's is empty.
      .get("/progress/food-month", requireUser(deps), requireNotBlocked(deps), async (c) => {
        const month = c.req.query("month") ?? "";
        // Not year 0000: Postgres has none.
        if (!/^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(month))
          return c.json({ error: "invalid", message: "Tháng phải có dạng YYYY-MM" }, 422);
        const at = now();
        const targets = await loadTargets(db, c.var.user.id, at);
        const days: string[] = [];
        for (let d = `${month}-01`; d.startsWith(month) && d <= targets.day; d = addDays(d, 1))
          days.push(d);
        const foodDays = await foodDaysFor(
          db,
          c.var.user.id,
          at,
          {
            day: targets.day,
            kcal: targets.targetKcal + targets.sportKcal,
            proteinG: targets.macros.proteinG,
          },
          days,
        );
        return c.json({ days: foodDays });
      })
      // The sports the log sheet lists, newest first: as far back as one can still be logged.
      .get("/sports", requireUser(deps), async (c) => {
        const rows = await db
          .select({
            id: sportSessions.id,
            kind: sportSessions.kind,
            startedAt: sportSessions.startedAt,
            durationMin: sportSessions.durationMin,
          })
          .from(sportSessions)
          .where(
            and(
              eq(sportSessions.userId, c.var.user.id),
              gte(
                sportSessions.startedAt,
                localMidnight(addDays(localDate(now()), -FOOD_DAYS_BACK)),
              ),
            ),
          )
          .orderBy(desc(sportSessions.startedAt));
        const sports: SportEntry[] = rows.map((s) => ({
          ...s,
          startedAt: s.startedAt.toISOString(),
        }));
        return c.json({ sports });
      })
      .get("/records", requireUser(deps), async (c) => {
        const userId = c.var.user.id;
        // Sets of an abandoned session are real sets; an in-progress session is not final yet.
        const rows = await db
          .select({ log: setLogs })
          .from(setLogs)
          .innerJoin(sessions, eq(sessions.id, setLogs.sessionId))
          .where(
            and(
              eq(setLogs.userId, userId),
              eq(sessions.userId, userId),
              inArray(sessions.status, ["done", "abandoned"]),
              eq(setLogs.isWarmup, false),
            ),
          );
        const sets: SetLog[] = rows.map(({ log }) => ({
          id: log.id,
          sessionId: log.sessionId,
          exerciseId: log.exerciseId,
          setIndex: log.setIndex,
          loadKg: log.loadKg,
          reps: log.reps,
          rir: log.rir,
          pain: log.pain,
          isWarmup: log.isWarmup,
          completedAt: log.completedAt.toISOString(),
        }));
        return c.json({ records: bestsFrom(exerciseById, sets) });
      })
      .get("/stats", requireUser(deps), async (c) =>
        c.json(await statsView(db, c.var.user.id, now())),
      )
  );
}
