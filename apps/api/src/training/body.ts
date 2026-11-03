import { exerciseById } from "@forge/content";
import { type Db, profiles, sleepLogs, stepLogs, weighIns } from "@forge/db";
import {
  ANALYSIS,
  addDays,
  type BodyAnalysisInput,
  fractionalSetsFromPlans,
  type Muscle,
  projectWeek,
  TEMPLATES,
} from "@forge/engine";
import { and, asc, desc, eq, gte } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { loadTargets } from "../nutrition/targets.ts";
import { seriesOf } from "../routes/body.ts";
import { scansOf } from "../routes/inbody.ts";
import { foodDaysFor, liftsFor } from "../routes/progress.ts";
import { loadEngineInputs } from "./assemble.ts";

/** Tiến độ's strength window; the lifts reach further back when a scan does. */
const LIFT_DAYS = 84;

/**
 * Fractional sets per muscle of the whole template week at the profile's minutes, built from the
 * neutral input of addendum §7.1: no deload, break, illness, easy day, stall, pain, plyo count or
 * sport gap. The user's equipment and exercises stay, so the minutes are their real ones. {}
 * without a program.
 */
async function basePlannedFor(db: Db, userId: string, at: Date) {
  let loaded: Awaited<ReturnType<typeof loadEngineInputs>>;
  try {
    loaded = await loadEngineInputs(db, userId, at);
  } catch (e) {
    if (e instanceof HTTPException && e.status === 409) return {};
    throw e;
  }
  const { input } = loaded;
  const neutral = {
    ...input,
    deloadReason: null,
    breakDays: null,
    afterIllness: false,
    easy: false,
    stallActions: new Map(),
    painFlags: new Set<Muscle>(),
    plyoSessionsThisWeek: 0,
    hoursSinceLastSport: null,
  };
  const keys = TEMPLATES[input.templateKey].slots.map((s) => s.key);
  return fractionalSetsFromPlans(projectWeek(neutral, keys), exerciseById);
}

/**
 * Every body source analyzeBody reads (addendum §3, §11.1). 409 without a profile (loadTargets runs
 * first, and writes this week's check-in as Tiến độ does); without a program the training part is
 * empty and the analysis still reads the body.
 */
export async function loadBodyInputs(db: Db, userId: string, at: Date): Promise<BodyAnalysisInput> {
  const targets = await loadTargets(db, userId, at);
  const today = targets.day;
  const [[profile], scans, girths, weighs, sleep, steps, basePlanned] = await Promise.all([
    db.select().from(profiles).where(eq(profiles.userId, userId)),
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
    basePlannedFor(db, userId, at),
  ]);
  if (!profile) throw new HTTPException(409, { message: "Cần điền hồ sơ trước" });
  // A lift near the older scan can back a change between scans (compareScans).
  const oldestScan = scans.at(-1)?.measuredAt.slice(0, 10);
  const liftsFrom = [
    addDays(today, -(LIFT_DAYS - 1)),
    oldestScan && addDays(oldestScan, -ANALYSIS.nearDays),
  ]
    .filter((d): d is string => !!d)
    .sort()[0] as string;
  const [lifts, foodDays] = await Promise.all([
    liftsFor(db, userId, at, liftsFrom),
    foodDaysFor(db, userId, at, {
      day: today,
      kcal: targets.targetKcal + targets.sportKcal,
      proteinG: targets.macros.proteinG,
    }),
  ]);
  // Steps as Tiến độ's "Tuần qua" reads them: the newest log of each of the two weeks.
  const stepsIn = (from: string, to: string) =>
    steps.find((s) => s.day >= from && s.day <= to)?.steps ?? null;
  return {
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
    // ponytail: programStart, weeks and rir feed the reasons muscle is not coming yet (§5.7),
    // which wave 3 adds; nothing in wave 1 reads them, so they stay empty until then.
    training: { programStart: today, weeks: [], rir: [], basePlanned, lifts },
  };
}
