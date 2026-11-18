import {
  type Db,
  type DbOrTx,
  dayFlags,
  dayMarks,
  energyTargets,
  foodLogItems,
  intakeReports,
  profiles,
  screenings,
  sleepLogs,
  sportSessions,
  waistLogs,
  weighIns,
} from "@forge/db";
import {
  accepted,
  addDays,
  ageFrom,
  bmi,
  bodyChangeRecord,
  currentWeight,
  type EnergyContext,
  effectiveRate,
  evaluateWeek,
  foodDayAt,
  freshRestart,
  goalChangeRecord,
  type IntakeAnswer,
  intakeFromLogs,
  latestWaist,
  learnedMaintenance,
  localDate,
  localMidnight,
  type NutritionLimits,
  needsGoalChange,
  nutritionLimits,
  sportKcalByDay,
  startRecord,
  type TargetRecord,
  type TodayTargets,
  targetsView,
  trendRate,
  type WeighIn,
  weekStartLocal,
  weightTrend,
} from "@forge/engine";
import { and, asc, desc, eq, gte, isNull, lt, sql } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";

const round1 = (x: number) => Math.round(x * 10) / 10;
const round2 = (x: number) => Math.round(x * 100) / 100;
// Days of weigh-ins behind Hôm nay's small weight line.
const RECENT_DAYS = 30;

type TargetRow = typeof energyTargets.$inferSelect;

const toRecord = (r: TargetRow): TargetRecord => ({
  kind: r.kind,
  weekStart: r.weekStart,
  effectiveFrom: r.effectiveFrom,
  targetKcal: r.targetKcal,
  maintenanceKcal: r.maintenanceKcal,
  prevTargetKcal: r.prevTargetKcal,
  status: r.status,
  largeChangeDay: r.largeChangeDay,
  goal: r.goal,
  ratePctPerWeek: r.ratePctPerWeek,
  inputs: r.inputs,
  undone: r.undoneAt !== null,
});

// Columns a recomputed record writes; `undone` lives in undone_at and is never set from here.
const columns = (rec: TargetRecord) => ({
  targetKcal: rec.targetKcal,
  maintenanceKcal: rec.maintenanceKcal,
  prevTargetKcal: rec.prevTargetKcal,
  status: rec.status,
  largeChangeDay: rec.largeChangeDay,
  goal: rec.goal,
  ratePctPerWeek: rec.ratePctPerWeek,
  inputs: rec.inputs,
});

const insertValues = (userId: string, rec: TargetRecord) => ({
  userId,
  kind: rec.kind,
  weekStart: rec.weekStart,
  effectiveFrom: rec.effectiveFrom,
  ...columns(rec),
});

const readRows = (db: DbOrTx, userId: string) =>
  db
    .select()
    .from(energyTargets)
    .where(eq(energyTargets.userId, userId))
    .orderBy(asc(energyTargets.id));

/**
 * The targets Hôm nay showed on `day`: the rows that had taken effect by then, read with that day's
 * body (`ctx`, from readState's ctxOn) and that day's goal and rate, which the deficit cap and
 * protein depend on: a goal change, or today's weight crossing BMI 20, never rewrites past days.
 * Null before the first live row.
 */
function viewOn(records: readonly TargetRecord[], ctx: EnergyContext, day: string) {
  const upTo = records.filter((r) => r.effectiveFrom <= day);
  const row = upTo.findLast((r) => !r.undone);
  if (!row) return null;
  const { goal, ratePctPerWeek } = row;
  return targetsView({ records: upTo, ctx: { ...ctx, goal, ratePctPerWeek }, today: day });
}

/**
 * Today's and the 6 days before's "ăn đủ, ngủ đủ" marks, and the days before today with food or
 * sleep neither logged nor marked (TodayTargets.dayMarks, unlogged), newest first, from `since`.
 */
async function logGaps(db: DbOrTx, userId: string, now: Date, since: string) {
  const today = localDate(now);
  const from = addDays(today, -6);
  const [marks, foods, nights] = await Promise.all([
    db
      .select({ day: dayMarks.day, food: dayMarks.food, sleep: dayMarks.sleep })
      .from(dayMarks)
      .where(and(eq(dayMarks.userId, userId), gte(dayMarks.day, from))),
    db
      .selectDistinct({ day: foodLogItems.day })
      .from(foodLogItems)
      .where(
        and(
          eq(foodLogItems.userId, userId),
          isNull(foodLogItems.deletedAt),
          gte(foodLogItems.day, from),
        ),
      ),
    db
      .select({ day: sleepLogs.day })
      .from(sleepLogs)
      .where(and(eq(sleepLogs.userId, userId), gte(sleepLogs.day, from))),
  ]);
  const ate = new Set(foods.map((f) => f.day));
  const slept = new Set(nights.map((n) => n.day));
  const marked = new Map(marks.map((m) => [m.day, m]));
  // Days that are over: before 04:00 the evening before is still being lived (foodDayAt), and its
  // late dinner may be logged yet.
  const living = foodDayAt(now);
  const days = Array.from({ length: 6 }, (_, i) => addDays(today, -(i + 1))).filter(
    (day) => day >= since && day < living,
  );
  return {
    dayMarks: marks
      .filter((m) => m.day <= today && (m.food || m.sleep))
      .sort((a, b) => b.day.localeCompare(a.day)),
    unlogged: days.flatMap((day) => {
      const food = !ate.has(day) && !marked.get(day)?.food;
      const sleep = !slept.has(day) && !marked.get(day)?.sleep;
      return food || sleep ? [{ day, food, sleep }] : [];
    }),
  };
}

/** Everything the targets rules read for one user at `now`; 409 without a profile. */
async function readState(db: DbOrTx, userId: string, now: Date) {
  const [[profile], [screening], weighs, waists, answers, rows] = await Promise.all([
    db.select().from(profiles).where(eq(profiles.userId, userId)),
    db
      .select({ limits: screenings.limits, answers: screenings.answers })
      .from(screenings)
      .where(eq(screenings.userId, userId))
      .orderBy(desc(screenings.createdAt))
      .limit(1),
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
      .select({ weekStart: intakeReports.weekStart, answer: intakeReports.answer })
      .from(intakeReports)
      .where(eq(intakeReports.userId, userId)),
    readRows(db, userId),
  ]);
  if (!profile) throw new HTTPException(409, { message: "Cần điền hồ sơ trước" });
  const today = localDate(now);
  const m = weekStartLocal(now);
  const lastWeek = addDays(m, -7);
  const sports = await db
    .select({
      kind: sportSessions.kind,
      startedAt: sportSessions.startedAt,
      durationMin: sportSessions.durationMin,
      srpe: sportSessions.srpe,
    })
    .from(sportSessions)
    .where(
      and(
        eq(sportSessions.userId, userId),
        gte(sportSessions.startedAt, localMidnight(addDays(lastWeek, -7))),
      ),
    );
  const flags = await db
    .select({ day: dayFlags.day, kind: dayFlags.kind })
    .from(dayFlags)
    .where(eq(dayFlags.userId, userId));
  const [sleep] = await db
    .select({ minutes: sleepLogs.minutes })
    .from(sleepLogs)
    .where(and(eq(sleepLogs.userId, userId), eq(sleepLogs.day, today)));
  const food = await db
    .select({ day: foodLogItems.day, kcal: foodLogItems.kcal })
    .from(foodLogItems)
    .where(
      and(
        eq(foodLogItems.userId, userId),
        isNull(foodLogItems.deletedAt),
        gte(foodLogItems.day, lastWeek),
        lt(foodLogItems.day, m),
      ),
    );
  const weighInList: WeighIn[] = weighs;
  const ctxNow: EnergyContext = {
    sex: profile.sex,
    age: ageFrom(profile.birthYear, now),
    heightCm: profile.heightCm,
    weightKg: currentWeight(weighInList, profile.weightKg),
    waistCm: latestWaist(waists, profile.waistCm),
    jobActivity: profile.jobActivity,
    daysPerWeek: profile.daysPerWeek,
    minutesPerSession: profile.minutesPerSession,
    goal: profile.goal,
    ratePctPerWeek: profile.ratePctPerWeek,
    level: profile.level,
    limits: nutritionLimits(screening),
  };
  // The body as of `day`: the average and waist from what was logged by then (today: ctxNow).
  const ctxOn = (day: string): EnergyContext =>
    day >= today
      ? ctxNow
      : {
          ...ctxNow,
          weightKg: currentWeight(
            weighInList.filter((w) => w.day <= day),
            profile.weightKg,
          ),
          waistCm: latestWaist(
            waists.filter((w) => w.day <= day),
            profile.waistCm,
          ),
        };
  // The weekly rule weighs the user as of the last weigh-in before this Monday.
  const weekCtx: EnergyContext = {
    ...ctxNow,
    weightKg: round2(
      currentWeight(
        weighInList.filter((w) => w.day < m),
        profile.weightKg,
      ),
    ),
  };
  // Sports go on top of their own day's target; the check-in's rows never hold them, so a
  // regular match is not learned into maintenance and then added again.
  const sportByDay = sportKcalByDay(sports, ctxNow.weightKg);
  const answered: Record<string, IntakeAnswer> = Object.fromEntries(
    answers.map((a) => [a.weekStart, a.answer]),
  );
  // Last week's eating from its food logs, against the target in force each day. Logs run low
  // (Burrows 2019), so only "more" stands in for an unanswered question: real intake is higher
  // still. "less" or "about" from logs may be missed food, so they are shown, never applied. A typed
  // answer always wins.
  const records = rows.map(toRecord);
  const fromLogs = intakeFromLogs(
    Array.from({ length: 7 }, (_, i) => addDays(lastWeek, i)).flatMap((day) => {
      const shown = viewOn(records, ctxOn(day), day);
      if (!shown) return [];
      const items = food.filter((f) => f.day === day);
      return [
        {
          kcal: items.length > 0 ? items.reduce((sum, f) => sum + f.kcal, 0) : null,
          targetKcal: shown.targetKcal + (sportByDay.get(day) ?? 0),
        },
      ];
    }),
  );
  const intake =
    fromLogs?.answer === "more" && answered[lastWeek] === undefined
      ? { ...answered, [lastWeek]: fromLogs.answer }
      : answered;
  // Weigh-ins of a day marked ill or away say little about energy balance (water, food away from
  // home): the weekly check-in leaves them out. The average on screen still shows them.
  const flagged = new Set(flags.map((f) => f.day));
  return {
    logFood: profile.logFood,
    checkinWeighIns: weighInList.filter((w) => !flagged.has(w.day)),
    todayFlag: flags.find((f) => f.day === today)?.kind ?? null,
    sleepMinutes: sleep?.minutes ?? null,
    recentFlags: flags
      .filter((f) => f.day >= addDays(today, -6) && f.day <= today)
      .sort((a, b) => b.day.localeCompare(a.day)),
    today,
    m,
    weighIns: weighInList,
    ctxNow,
    ctxOn,
    weekCtx,
    intake,
    answered,
    fromLogs,
    sportByDay,
    rows,
  };
}

type State = Awaited<ReturnType<typeof readState>>;

/** One goal_change row per day: a second change that day (goal or body) rewrites it in place. */
const upsertGoalChange = (db: DbOrTx, userId: string, rec: TargetRecord) => {
  const { targetKcal, maintenanceKcal, status, largeChangeDay, goal, ratePctPerWeek, inputs } = rec;
  return db
    .insert(energyTargets)
    .values(insertValues(userId, rec))
    .onConflictDoUpdate({
      target: [energyTargets.userId, energyTargets.effectiveFrom],
      targetWhere: sql`kind = 'goal_change'`,
      set: { targetKcal, maintenanceKcal, status, largeChangeDay, goal, ratePctPerWeek, inputs },
    });
};

const weekly = (s: State) =>
  evaluateWeek({
    monday: s.m,
    records: s.rows.map(toRecord),
    weighIns: s.checkinWeighIns,
    ctx: s.weekCtx,
    intake: s.intake,
  });

/**
 * Today's targets. Writes the start row, a goal change and this week's check-in as needed; the
 * inserts are idempotent so parallel requests make one row each.
 */
export async function loadTargets(db: Db, userId: string, now: Date): Promise<TodayTargets> {
  const s = await readState(db, userId, now);
  let rows = s.rows;
  if (rows.length === 0) {
    await db
      .insert(energyTargets)
      .values(insertValues(userId, startRecord(s.ctxNow, s.today)))
      .onConflictDoNothing();
    rows = await readRows(db, userId);
  } else if (needsGoalChange(rows.map(toRecord), s.ctxNow)) {
    await upsertGoalChange(db, userId, goalChangeRecord(rows.map(toRecord), s.ctxNow, s.today));
    rows = await readRows(db, userId);
  }
  // One evaluation per week: any row of this week, undone or not, means it already ran.
  if (!rows.some((r) => r.weekStart === s.m)) {
    await db
      .insert(energyTargets)
      .values(insertValues(userId, weekly({ ...s, rows })))
      .onConflictDoNothing();
    rows = await readRows(db, userId);
  }
  // The check-in read last week's food logs as they were then. A day logged late, or a wrong line
  // deleted, can since have turned the logs' "more" (the stand-in for an unanswered question) on or
  // off: read the week again in place, as a typed answer does, so the target and the card always
  // rest on the same logs. Without "more" an unanswered week is only held by it (intake_off), so
  // the row's status says which it used. A typed answer, an undo or a screening pause stay as they
  // are.
  const tail = rows.at(-1);
  const lastWeek = addDays(s.m, -7);
  if (
    tail?.kind === "weekly" &&
    tail.weekStart === s.m &&
    tail.undoneAt === null &&
    tail.status !== "paused_screening" &&
    s.answered[lastWeek] === undefined &&
    (tail.status === "intake_off") !== (s.intake[lastWeek] === "more")
  ) {
    await db
      .update(energyTargets)
      .set(columns(weekly({ ...s, rows: rows.slice(0, -1) })))
      .where(and(eq(energyTargets.id, tail.id), isNull(energyTargets.undoneAt)));
    rows = await readRows(db, userId);
  }

  const records = rows.map(toRecord);
  const view = targetsView({ records, ctx: s.ctxNow, today: s.today });
  const series = weightTrend(s.weighIns);
  const trend = series.at(-1);
  const trendKg = trend ? round1(trend.kg) : null;
  const rate = trendRate(series, s.today);
  const rateKgPerWeek = rate ? round2(rate.kgPerWeek) : null;
  // The weekly change reads its direction from a straight line through the raw weigh-ins, the
  // average from the smoothed series; over the same weeks they can disagree. "Cách Forge tính"
  // never names both ways: without an average going the same way, the weekly line names none.
  // Display only: the check-in rule is unchanged.
  const adjust = view.reasons.find((r) => r.ruleId === "checkin.weekly_adjust");
  if (
    adjust?.params?.direction !== undefined &&
    Math.sign(rate?.kgPerWeek ?? 0) !== (adjust.params.direction === "giảm" ? -1 : 1)
  ) {
    const { direction: _direction, observedKg: _observedKg, ...rest } = adjust.params;
    adjust.params = rest;
  }
  const asked =
    view.status !== "paused_screening" &&
    records.some((r) => r.kind === "weekly" && r.weekStart === s.m);
  const week = addDays(s.m, -7);
  // The number last typed, beside the average: as lastKg when it counts but reads differently
  // (the day-to-day swing), as excludedKg when it was left out (a far-off number, never water).
  const last = s.weighIns.at(-1); // read ordered by day
  const lastParam: Record<string, number> =
    !last || trendKg === null
      ? {}
      : last.status === "excluded"
        ? { excludedKg: last.kg }
        : round1(last.kg) !== trendKg
          ? { lastKg: last.kg }
          : {};
  // A confirmed jump the average restarted from, while that stretch is short (as WeightCard says).
  const jump = freshRestart(s.weighIns);
  if (trendKg !== null)
    view.reasons.push({
      ruleId: "weight.trend",
      params: {
        trendKg,
        ...(jump ? { restartKg: jump.kg, restartDay: jump.day } : {}),
        ...lastParam,
        ...(rateKgPerWeek !== null && Math.abs(rateKgPerWeek) >= 0.01
          ? { direction: rateKgPerWeek < 0 ? "giảm" : "tăng", rateKg: Math.abs(rateKgPerWeek) }
          : {}),
      },
    });
  const monthAgo = addDays(s.today, -(RECENT_DAYS - 1));
  // From his first targets: before them the app was not his to log in.
  const first = rows
    .map(toRecord)
    .reduce((d, r) => (r.effectiveFrom < d ? r.effectiveFrom : d), s.today);
  const found = await logGaps(db, userId, now, first);
  // "Chỉ cần cân": a day without dishes is not missing anything, only a night without its sleep.
  const gaps = s.logFood
    ? found
    : {
        ...found,
        unlogged: found.unlogged.flatMap((d) => (d.sleep ? [{ ...d, food: false }] : [])),
      };
  // Before 04:00 the evening before is still being lived (foodDayAt): its own targets, as targetsOn
  // reads a past day, for Hôm nay's food. No extra read: the rows, the body and the sports of that
  // day are already here. This week's row, written above on a Monday, takes effect today and is
  // left out by viewOn.
  const livingDay = foodDayAt(now);
  const lived = livingDay === s.today ? null : viewOn(records, s.ctxOn(livingDay), livingDay);
  return {
    ...view,
    ...gaps,
    ...(lived && {
      living: {
        day: livingDay,
        targetKcal: lived.targetKcal + (s.sportByDay.get(livingDay) ?? 0),
        proteinG: lived.macros.proteinG,
      },
    }),
    ...(!s.logFood && { logFood: false as const }),
    day: s.today,
    sportKcal: s.sportByDay.get(s.today) ?? 0,
    dayFlag: s.todayFlag,
    sleepMinutes: s.sleepMinutes,
    recentDayFlags: s.recentFlags,
    weighIn: s.weighIns.find((w) => w.day === s.today) ?? null,
    lastWeighIn: last ?? null,
    recentWeighIns: accepted(s.weighIns).filter((w) => w.day >= monthAgo),
    trendKg,
    rateKgPerWeek,
    bmi: bmi(s.ctxNow.weightKg, s.ctxNow.heightCm),
    intake: asked ? { week, answer: s.answered[week] ?? null, fromLogs: s.fromLogs } : null,
  };
}

/**
 * The kcal and protein targets in force on each of `days`, as Hôm nay showed them on that day
 * (see viewOn). Days before the first row are left out. Read-only: call loadTargets first so this
 * week's row exists.
 */
export async function targetsOn(
  db: DbOrTx,
  userId: string,
  now: Date,
  days: readonly string[],
): Promise<Map<string, { kcal: number; proteinG: number }>> {
  const s = await readState(db, userId, now);
  const records = s.rows.map(toRecord);
  const out = new Map<string, { kcal: number; proteinG: number }>();
  for (const day of days) {
    const v = viewOn(records, s.ctxOn(day), day);
    if (!v) continue;
    out.set(day, {
      kcal: v.targetKcal + (s.sportByDay.get(day) ?? 0),
      proteinG: v.macros.proteinG,
    });
  }
  return out;
}

/**
 * Called by PUT /api/profile when sex, birth year, height or job changed, or the start weight while
 * no weigh-in counts yet (it is the formula's weight only until then), and by POST
 * /api/weigh-ins when a weigh-in is confirmed as a real jump (or such a day is edited). Until
 * weigh-ins have taught Forge a maintenance, today's target restarts from the new body, as a goal
 * change does; a learned one is kept (the caps and the ±15 % band read the new body on every
 * request anyway, and the check-in window restarts at the jump). No rows yet: nothing to do, the
 * first request starts from the saved body. A Hồ sơ edit passes bodyEditRecord: a small one keeps
 * the calibration so far.
 */
export async function rebaseTargets(
  db: DbOrTx,
  userId: string,
  now: Date,
  record = bodyChangeRecord,
): Promise<void> {
  const s = await readState(db, userId, now);
  const records = s.rows.map(toRecord);
  if (records.length === 0 || learnedMaintenance(records)) return;
  await upsertGoalChange(db, userId, record(records, s.ctxNow, s.today));
}

/**
 * Called by POST /api/screening after a new answer. A limit that moves the target, or lifts the
 * pregnancy freeze, starts it again from today as a goal change does; the rest (the protein cap)
 * is read on every request. No rows yet (onboarding): the first request reads the new answers.
 */
export async function rescreenTargets(
  db: DbOrTx,
  userId: string,
  now: Date,
  before: NutritionLimits,
  limits: NutritionLimits,
): Promise<void> {
  if ((await readRows(db, userId)).length === 0) return;
  const s = await readState(db, userId, now);
  const ctx = { ...s.ctxNow, limits };
  if (
    before.noCalorieDeficit === limits.noCalorieDeficit &&
    effectiveRate({ ...ctx, limits: before }) === effectiveRate(ctx)
  )
    return;
  await upsertGoalChange(db, userId, goalChangeRecord(s.rows.map(toRecord), ctx, s.today));
}

const nothingToUndo = () =>
  new HTTPException(409, { message: "Không có thay đổi nào để hoàn tác" });

/** Marks this week's adjustment undone; a second undo is a no-op. */
export async function undoThisWeek(db: Db, userId: string, now: Date): Promise<TodayTargets> {
  // Loading first makes sure this week's row exists and gives the clamped-on-read undoable flag.
  const view = await loadTargets(db, userId, now);
  const tail = (await readRows(db, userId)).at(-1);
  if (
    tail?.kind !== "weekly" ||
    tail.weekStart !== weekStartLocal(now) ||
    tail.status !== "adjusted"
  )
    throw nothingToUndo();
  if (tail.undoneAt === null) {
    if (!view.undoable) throw nothingToUndo();
    await db
      .update(energyTargets)
      .set({ undoneAt: now })
      // Guarded on status too: a parallel intake answer may have turned the row into a hold.
      .where(
        and(
          eq(energyTargets.id, tail.id),
          isNull(energyTargets.undoneAt),
          eq(energyTargets.status, "adjusted"),
        ),
      );
  }
  return loadTargets(db, userId, now);
}

/** Stores last week's self-report and re-evaluates this week's live check-in in place. */
export async function answerIntake(
  db: Db,
  userId: string,
  now: Date,
  answer: IntakeAnswer,
): Promise<TodayTargets> {
  const before = await loadTargets(db, userId, now);
  if (!before.intake) throw new HTTPException(409, { message: "Chưa có tuần nào để hỏi" });
  await db
    .insert(intakeReports)
    .values({ userId, weekStart: before.intake.week, answer })
    .onConflictDoUpdate({
      target: [intakeReports.userId, intakeReports.weekStart],
      set: { answer },
    });
  const s = await readState(db, userId, now);
  const tail = s.rows.at(-1);
  if (tail?.kind === "weekly" && tail.weekStart === s.m && tail.undoneAt === null) {
    // Recomputing without the row itself makes switching answers back and forth converge.
    const rec = weekly({ ...s, rows: s.rows.slice(0, -1) });
    // A parallel Hoàn tác wins: an undone row is never rewritten (only the answer is stored).
    await db
      .update(energyTargets)
      .set(columns(rec))
      .where(and(eq(energyTargets.id, tail.id), isNull(energyTargets.undoneAt)));
  }
  return loadTargets(db, userId, now);
}
