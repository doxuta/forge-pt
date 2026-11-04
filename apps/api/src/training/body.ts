import { type Db, dayFlags, profiles, programs, sleepLogs, stepLogs, weighIns } from "@forge/db";
import {
  ANALYSIS,
  addDays,
  type BodyAnalysisInput,
  type FocusView,
  focusCandidates,
  followFinding,
  lagSignals,
  localDate,
  type Muscle,
  type Sex,
  weekStartLocal,
} from "@forge/engine";
import { and, asc, desc, eq, gte } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { loadTargets } from "../nutrition/targets.ts";
import { seriesOf } from "../routes/body.ts";
import { scansOf } from "../routes/inbody.ts";
import { foodDaysFor, liftsFor } from "../routes/progress.ts";
import { type AssembledSession, loadEngineInputs } from "./assemble.ts";

/** Tiến độ's strength window; the lifts reach further back when a scan does. */
const LIFT_DAYS = 84;
/** Complete Mon–Sun weeks the sessions count reads (§5.7). */
const TRAINING_WEEKS = 4;

/**
 * The week's priority muscles and the neutral week's sets per muscle (addendum §7.1, §11.1), both
 * from loadEngineInputs. Without a program: no muscle applied, the mode still read, Forge's
 * suggestions from the body alone.
 */
async function focusOf(
  db: Db,
  userId: string,
  at: Date,
  x: Pick<BodyAnalysisInput, "today" | "scans" | "girths"> & {
    profile: { sex: Sex; heightCm: number; focusMuscles: Muscle[] | null };
  },
): Promise<{
  focus: FocusView;
  basePlanned: Partial<Record<Muscle, number>>;
  sessions: AssembledSession[];
  loaded?: Awaited<ReturnType<typeof loadEngineInputs>>;
}> {
  try {
    const loaded = await loadEngineInputs(db, userId, at);
    const { focus, basePlanned, sessions } = loaded;
    return { focus, basePlanned, sessions, loaded };
  } catch (e) {
    if (!(e instanceof HTTPException && e.status === 409)) throw e;
  }
  const { focusMuscles, ...body } = x.profile;
  const lag = lagSignals({ ...x, ...body, basePlanned: {} });
  return {
    basePlanned: {},
    sessions: [],
    focus: {
      mode: focusMuscles === null ? "auto" : focusMuscles.length === 0 ? "off" : "owner",
      muscles: [],
      candidates: focusCandidates(lag, {}),
      pending: lag.pending,
      placements: [],
      excluded: [],
    },
  };
}

/**
 * Every body source analyzeBody reads (addendum §3, §11.1). 409 without a profile (loadTargets runs
 * first, and writes this week's check-in as Tiến độ does); without a program the training part is
 * empty and the analysis still reads the body.
 */
export async function loadBodyInputs(
  db: Db,
  userId: string,
  at: Date,
): Promise<{ input: BodyAnalysisInput; focus: FocusView }> {
  const targets = await loadTargets(db, userId, at);
  const today = targets.day;
  const thisWeek = weekStartLocal(at);
  const weeksFrom = addDays(thisWeek, -7 * TRAINING_WEEKS);
  const [[profile], [program], scans, girths, weighs, sleep, steps, flags] = await Promise.all([
    db.select().from(profiles).where(eq(profiles.userId, userId)),
    db
      .select({ startedAt: programs.startedAt })
      .from(programs)
      .where(and(eq(programs.userId, userId), eq(programs.active, true)))
      .orderBy(desc(programs.startedAt))
      .limit(1),
    scansOf(db, userId),
    seriesOf(db, userId),
    db
      .select({ day: weighIns.day, kg: weighIns.kg, status: weighIns.status })
      .from(weighIns)
      .where(eq(weighIns.userId, userId))
      .orderBy(asc(weighIns.day)),
    db
      .select({
        day: sleepLogs.day,
        bedTime: sleepLogs.bedTime,
        wakeTime: sleepLogs.wakeTime,
        minutes: sleepLogs.minutes,
      })
      .from(sleepLogs)
      .where(and(eq(sleepLogs.userId, userId), gte(sleepLogs.day, addDays(today, -13))))
      .orderBy(desc(sleepLogs.day)),
    db
      .select({ day: stepLogs.day, steps: stepLogs.steps })
      .from(stepLogs)
      .where(and(eq(stepLogs.userId, userId), gte(stepLogs.day, addDays(today, -13))))
      .orderBy(desc(stepLogs.day)),
    // Any day marked ill, away or off takes its week out of the sessions count, as Tuần qua does.
    db
      .select({ day: dayFlags.day })
      .from(dayFlags)
      .where(and(eq(dayFlags.userId, userId), gte(dayFlags.day, weeksFrom))),
  ]);
  if (!profile) throw new HTTPException(409, { message: "Cần điền hồ sơ trước" });
  const { focus, basePlanned, sessions, loaded } = await focusOf(db, userId, at, {
    today,
    scans,
    girths,
    profile,
  });
  // A lift near the older scan can back a change between scans (compareScans).
  const oldestScan = scans.at(-1)?.measuredAt.slice(0, 10);
  const liftsFrom = [
    addDays(today, -(LIFT_DAYS - 1)),
    oldestScan && addDays(oldestScan, -ANALYSIS.nearDays),
  ]
    .filter((d): d is string => !!d)
    .sort()[0] as string;
  const [lifts, foodDays] = await Promise.all([
    liftsFor(db, userId, at, liftsFrom, loaded),
    foodDaysFor(
      db,
      userId,
      at,
      {
        day: today,
        kcal: targets.targetKcal + targets.sportKcal,
        proteinG: targets.macros.proteinG,
      },
      // The days before today: today is usually logged only in part (§5.7).
      Array.from({ length: ANALYSIS.logCheck.days }, (_, i) => addDays(today, -i - 1)),
    ),
  ]);
  const done = sessions.filter((s) => s.status === "done");
  const monthFrom = addDays(today, -(ANALYSIS.logCheck.days - 1));
  // Steps as Tiến độ's "Tuần qua" reads them: the newest log of each of the two weeks.
  const stepsIn = (from: string, to: string) =>
    steps.find((s) => s.day >= from && s.day <= to)?.steps ?? null;
  const input: BodyAnalysisInput = {
    today,
    profile: {
      sex: profile.sex,
      age: Number(today.slice(0, 4)) - profile.birthYear,
      heightCm: profile.heightCm,
      goal: profile.goal,
      level: profile.level,
      ratePctPerWeek: profile.ratePctPerWeek,
      daysPerWeek: profile.daysPerWeek,
      minutesPerSession: profile.minutesPerSession,
    },
    scans,
    girths,
    weighIns: weighs,
    foodDays,
    sleep,
    steps: {
      avg: stepsIn(addDays(today, -6), today),
      prevAvg: stepsIn(addDays(today, -13), addDays(today, -7)),
    },
    targets,
    training: {
      programStart: program ? localDate(program.startedAt) : today,
      weeks: Array.from({ length: TRAINING_WEEKS }, (_, i) => {
        const weekStart = addDays(weeksFrom, 7 * i);
        const inWeek = (day: string) => day >= weekStart && day < addDays(weekStart, 7);
        return {
          weekStart,
          // Training days, as Tuần qua counts them: two sessions on one day are one.
          done: new Set(done.map((s) => localDate(s.startedAt)).filter(inWeek)).size,
          target: profile.daysPerWeek,
          flaggedDays: flags.filter((f) => inWeek(f.day)).length,
        };
      }),
      // Sets the plan itself left 4+ reps short of (deload, calibration) say nothing of effort.
      rir: done
        .filter((s) => !s.plan.deload)
        .flatMap((s) =>
          s.logs.filter((l) => {
            const planned = s.plan.exercises.find((e) => e.exerciseId === l.exerciseId)?.sets;
            const rir = (planned?.[l.setIndex] ?? planned?.[0])?.targetRir ?? null;
            return rir === null || rir < ANALYSIS.effort.rir;
          }),
        )
        .filter((l) => !l.isWarmup && localDate(new Date(l.completedAt)) >= monthFrom)
        .map((l) => l.rir),
      basePlanned,
      lifts,
      follow: focus.muscles.flatMap((m) => {
        const f = m.follow && followFinding({ muscle: m.muscle, ...m.follow });
        return f ? [f] : [];
      }),
    },
  };
  return { input, focus };
}
