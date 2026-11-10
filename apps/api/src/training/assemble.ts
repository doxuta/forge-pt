import { EXERCISES, exerciseById, painBlocks, plyoPainBlocks } from "@forge/content";
import {
  type Db,
  dayFlags,
  declaredLoads,
  profiles,
  programs,
  screenings,
  sessions,
  setLogs,
  sleepLogs,
  sportSessions,
  userEquipment,
} from "@forge/db";
import {
  addDays,
  type BlockRole,
  type BuildSessionInput,
  breakAdjustment,
  coreFillSlot,
  daysBetween,
  deloadDue,
  type Exercise,
  easyApplies,
  FOCUS,
  FOLLOW,
  type FocusView,
  fractionalSetsFromPlans,
  hoursBetween,
  isFlexion,
  isLowerPlyo,
  isPlannedSession,
  isRealJump,
  type LastPerformance,
  type Level,
  LIFT_AWAY_DAYS,
  LIGHT_CORE,
  localDate,
  localMidnight,
  type Muscle,
  moderateLimitLifted,
  neutralInput,
  nextPrescription,
  nextSlotKey,
  offeredSlot,
  PLYO_MIN_GAP_HOURS,
  PLYO_SKILL,
  type PlannedSession,
  PREGNANCY_NO_AUTO_CORE,
  painFlagsMuscles,
  plyoSkillCap,
  projectWeek,
  REMINDERS,
  type Readiness,
  type Reason,
  type RuleId,
  readinessToday,
  rescreen,
  type SetLog,
  SHORT_SLEEP_MINUTES,
  type StallAction,
  sessionE1rm,
  stallAction,
  TEMPLATES,
  type TemplateKey,
  trainedWeekSessions,
  trainedWeeks,
  upperPlyoRoles,
  weekStartLocal,
  withoutTypos,
} from "@forge/engine";
import { and, asc, desc, eq, gte, lt, min } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { seriesOf } from "../routes/body.ts";
import { scansOf } from "../routes/inbody.ts";
import { focusFor, focusItems } from "./focus.ts";
import { loadFollowHistory } from "./follow.ts";

const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;
const BREAK_MIN_DAYS = 14;
// A week with no session: each lift's first session after it holds its load (no step), and the
// deload clock starts again.
const WEEK_OFF_DAYS = 7;
const STALL_WINDOW_MS = 6 * WEEK_MS;
// A sick mark older than this no longer eases the next session.
const ILLNESS_EASE_DAYS = 14;
const DEFAULT_TARGET_RIR = 3;
// Reps a reps-first step may add above the catalog range (progression.ts keeps its own copy private).
const REPS_FIRST_EXTRA = 3;
// Between two sessions with a flexion core lift (spec §4.4, Contreras 2011: 48 h or more).
const FLEXION_GAP_HOURS = 48;

type Log = SetLog & { swappedFrom: string | null };
type Session = Omit<typeof sessions.$inferSelect, "plan"> & { plan: PlannedSession; logs: Log[] };
type DeloadReason = NonNullable<BuildSessionInput["deloadReason"]>;

const EMPTY_PLAN: Omit<PlannedSession, "templateKey" | "slotKey"> = {
  nameVi: "",
  exercises: [],
  estimatedMinutes: 0,
  deload: false,
  reasons: [],
};

/** Monday 00:00 in Vietnam of the week containing `at`. */
const weekStartAt = (at: Date) => new Date(`${weekStartLocal(at)}T00:00:00+07:00`);
const latest = (dates: Array<Date | null | undefined>) =>
  new Date(Math.max(...dates.filter((d) => d != null).map((d) => d.getTime())));
// "Deload session" (shared by the deload week, weeksSinceDeload and lastPerformance).
const isDeload = (s: Session) => s.deload && s.status !== "abandoned";
const isDeloadReason = (r: Reason): r is Reason & { ruleId: DeloadReason } =>
  r.ruleId === "deload.scheduled" || r.ruleId === "deload.reactive";

/**
 * The rep range / RIR / load the stored plan gave an exercise in one session. A swapped-in exercise
 * (or one not in the plan) falls back to the catalog range at RIR 3 and counts as calibration.
 */
function plannedFor(s: Session, ex: Exercise) {
  const logs = s.logs.filter((l) => l.exerciseId === ex.id);
  const swappedIn = logs.some((l) => l.swappedFrom !== null);
  const planned = swappedIn ? undefined : s.plan.exercises.find((e) => e.exerciseId === ex.id);
  const first = planned?.sets[0];
  return {
    logs,
    working: logs.filter((l) => !l.isWarmup),
    repRange: first?.targetReps ?? ex.repRange,
    targetRir: first?.targetRir ?? DEFAULT_TARGET_RIR,
    loadKg: first?.loadKg ?? null,
    /** The sets the plan asked for; undefined for a lift the plan did not hold. */
    sets: planned?.sets.length,
    calibration: first === undefined || first.loadKg === null,
  };
}

/**
 * A bad day (audit 2026-11-11, finding 3): the planned load was lifted for at least one working
 * set, then most sets were done lighter (the session player lowers the next set after a hard one).
 */
function droppedUnderPlan(p: ReturnType<typeof plannedFor>): boolean {
  const working = withoutTypos(p.working);
  const done = workingLoad(working);
  return (
    p.loadKg !== null &&
    done !== null &&
    done < p.loadKg &&
    working.some((l) => l.loadKg === p.loadKg)
  );
}

/**
 * The load the session's working sets were mostly done at (ties: the heavier), not the last one
 * logged: a lighter last set the lifter chose (a back-off, a tired last set) or a set logged out of
 * order never sets the next session's load. An autoregulated drop done for most sets carries on.
 */
function workingLoad(working: Log[]): number | null {
  const count = new Map<number, number>();
  for (const l of working)
    if (l.loadKg !== null) count.set(l.loadKg, (count.get(l.loadKg) ?? 0) + 1);
  let best: number | null = null;
  for (const [kg, n] of count)
    if (best === null || n > (count.get(best) as number) || (n === count.get(best) && kg > best))
      best = kg;
  return best;
}

/**
 * The exercise a swap put in place of `planned` in a session, decided by the item's last set: a
 * swap undone later in the session (back to the planned lift in SwapSheet) is no swap. Working sets
 * first: a pain report is logged as the lifter swaps away.
 */
function swapOf(s: Session, planned: string): string | null {
  const ofItem = s.logs.filter(
    (l) => l.swappedFrom === planned || (l.exerciseId === planned && l.swappedFrom === null),
  );
  const last = ofItem.findLast((l) => !l.isWarmup) ?? ofItem.at(-1);
  return last?.swappedFrom === planned ? last.exerciseId : null;
}

/**
 * Most recent gap of `minDays` (14) or more between done sessions (or the last one and now):
 * `since` the session before it, `returnAt` the first one after it.
 */
function lastBreak(
  done: Session[],
  now: Date,
  minDays = BREAK_MIN_DAYS,
): { days: number; since: Date; returnAt: Date } | null {
  const times = [...done.map((s) => s.startedAt), now];
  for (let i = times.length - 1; i > 0; i--) {
    const days = Math.floor((times[i].getTime() - times[i - 1].getTime()) / DAY_MS);
    if (days >= minDays) return { days, since: times[i - 1], returnAt: times[i] };
  }
  return null;
}

/**
 * The plyo and core rotation (spec §4.3): every plyo item (the upper-body days' drill included,
 * spec §4.10), core item and core fill of the template
 * that nothing chose by hand (absent from `keep`) gets its lift for this week in `keep`. An item
 * holds its lift for FOCUS.minBlockWeeks local weeks from the Monday it started it on, then takes
 * the next one after it in its pool: bodyweight lifts first, then by rank. Within the week items
 * take different lifts while the pool has some left (hand choices and holders reserve theirs
 * first); with none left the builder ranks as before. The plyo pool is real jumps only, so a block
 * keeps two jumps; a fill never gets a flexion lift; `noFlexion` items neither (the 48 h gap); a
 * slot's `away` lifts go to none of its items.
 */
export function rotateItems(x: {
  templateKey: TemplateKey;
  level: Level;
  /** Profile minutes: the upper-body days' fill from 75. */
  minutes: number;
  equipment: ReadonlySet<string>;
  plyoMaxSkill: number;
  /** Per item key, the lift last done on it and the first session of that run. */
  runs: ReadonlyMap<string, { id: string; since: Date }>;
  /** Monday of this week (local date). */
  thisWeek: string;
  keep: Map<string, string>;
  noFlexion?: ReadonlySet<string>;
  /** Screening: no lying, hanging or rollout core lift is rotated in (PREGNANCY_NO_AUTO_CORE). */
  pregnantOrBreastfeeding?: boolean;
  /** Per slot key, the lifts a hand swap took off its plyo items: the block's other item avoids them. */
  away?: ReadonlyMap<string, ReadonlySet<string>>;
  catalog?: readonly Exercise[];
}): void {
  const catalog = x.catalog ?? EXERCISES;
  const fits = (e: Exercise) =>
    e.equipment.every((q) => x.equipment.has(q)) &&
    !(x.pregnantOrBreastfeeding === true && PREGNANCY_NO_AUTO_CORE.has(e.id));
  const order = (a: Exercise, b: Exercise) =>
    Number(a.equipment.some((q) => q !== "bodyweight")) -
      Number(b.equipment.some((q) => q !== "bodyweight")) ||
    a.defaultRank - b.defaultRank ||
    a.id.localeCompare(b.id);
  const pool = (ok: (e: Exercise) => boolean) =>
    catalog.filter((e) => fits(e) && ok(e)).sort(order);
  const jumps = pool((e) => isRealJump(e) && e.skill <= x.plyoMaxSkill);
  // An upper-body day's drill (spec §4.10): its slot's roles, under the same skill cap.
  const upper = (roles: readonly BlockRole[]) =>
    pool((e) => !!e.blockRole && roles.includes(e.blockRole) && e.skill <= x.plyoMaxSkill);
  const core = (e: Exercise) =>
    e.pattern === "core" &&
    e.coreType !== undefined &&
    (x.level === "novice" || !LIGHT_CORE.has(e.id));
  // Within 48 h of a flexion set any non-flexion lift will do, one the week has too; a light one
  // only when no other is left (a gym with no cable on E1's catalog), else the builder ranks crunch.
  const noFlexionPool = () => {
    const strict = pool((e) => core(e) && !isFlexion(e));
    return strict.length > 0
      ? strict
      : pool((e) => e.pattern === "core" && e.coreType !== undefined && !isFlexion(e));
  };
  const slots = TEMPLATES[x.templateKey].slots;
  // Fills first: their pool is the narrowest.
  const items: Array<[string, Exercise[]]> = [
    ...slots.flatMap((s) =>
      s.lowerBody ? [0, 1].map((i): [string, Exercise[]] => [`${s.key}:plyo:${i}`, jumps]) : [],
    ),
    ...slots.flatMap((s): Array<[string, Exercise[]]> => {
      const roles = upperPlyoRoles(x.templateKey, s, x.minutes);
      return roles.length > 0 ? [[`${s.key}:plyo:0`, upper(roles)]] : [];
    }),
    ...slots.flatMap(
      (s): Array<[string, Exercise[]]> =>
        coreFillSlot(s, x.minutes)
          ? [[`${s.key}:fill:0`, pool((e) => core(e) && !isFlexion(e))]]
          : [],
    ),
    ...slots.flatMap((s) =>
      s.items.flatMap((item, i): Array<[string, Exercise[]]> => {
        const key = `${s.key}:${i}`;
        if (item.pattern !== "core") return [];
        return [[key, x.noFlexion?.has(key) ? noFlexionPool() : pool(core)]];
      }),
    ),
  ].filter(([key]) => !x.keep.has(key));
  const taken = new Set(x.keep.values());
  const free = (key: string, id: string) =>
    !taken.has(id) && !x.away?.get(key.slice(0, key.indexOf(":")))?.has(id);
  const rotate: Array<[string, Exercise[]]> = [];
  for (const [key, list] of items) {
    const run = x.runs.get(key);
    const held =
      run !== undefined &&
      daysBetween(weekStartLocal(run.since), x.thisWeek) < FOCUS.minBlockWeeks * 7 &&
      list.some((e) => e.id === run.id) &&
      free(key, run.id);
    if (held) {
      x.keep.set(key, run.id);
      taken.add(run.id);
    } else rotate.push([key, list]);
  }
  for (const [key, list] of rotate) {
    const from = list.findIndex((e) => e.id === x.runs.get(key)?.id) + 1;
    const cycle = [...list.slice(from), ...list.slice(0, from)];
    const next =
      cycle.find((e) => free(key, e.id)) ?? (x.noFlexion?.has(key) ? cycle[0] : undefined);
    if (!next) continue;
    x.keep.set(key, next.id);
    taken.add(next.id);
  }
}

export interface AssembledSession {
  id: string;
  slotKey: string;
  status: "in_progress" | "done" | "abandoned";
  startedAt: Date;
  finishedAt: Date | null;
  plan: PlannedSession;
  logs: SetLog[];
}

/** Everything the session builder needs, read from the user's rows. */
export async function loadEngineInputs(
  db: Db,
  userId: string,
  now: Date,
  minutes?: number,
  /** Tuần's projection: the next session's 48 h gaps are judged on the day it falls (see gapAt). */
  opts?: { forecast?: boolean },
): Promise<{
  next: { slotKey: string; reasons: Reason[] };
  input: BuildSessionInput;
  cycleSlotKey: string | null;
  /** Every session of the user, oldest first. */
  sessions: AssembledSession[];
  /**
   * Exercise last done per item, in template order. The builder's `input.lastExerciseForItem`
   * holds only the items it keeps; this names what each item is now (Tuần, Tiến độ).
   */
  lastExerciseForItem: ReadonlyMap<string, string>;
  /** The cleared non-exerciser's moderate limit has ended by the log (moderateLimitLifted). */
  moderateLifted: boolean;
  /** Why a lighter session is offered today ("Tập nhẹ hơn"); null when nothing is offered. */
  readiness: Readiness | null;
  /** The week's priority muscles; `input.focus` carries their placements to the builder. */
  focus: FocusView;
  /** Fractional sets per muscle of the template week built from the neutral input (§7.1). */
  basePlanned: Partial<Record<Muscle, number>>;
}> {
  const today = localDate(now);
  const thisWeek = weekStartLocal(now);
  // ponytail: reads the user's whole history each call; one person trains ~250 sessions a year.
  // Upgrade path: bound the session/log queries to the last ~12 weeks plus the latest per slot.
  const [
    [profile],
    [program],
    [screening],
    equipmentRows,
    declaredRows,
    sessionRows,
    logRows,
    sports,
    sickRows,
    [sleepToday],
    scans,
    girths,
    sleepBefore,
    sickBefore,
    shortNightRows,
  ] = await Promise.all([
    db.select().from(profiles).where(eq(profiles.userId, userId)),
    db
      .select()
      .from(programs)
      .where(and(eq(programs.userId, userId), eq(programs.active, true)))
      .orderBy(desc(programs.startedAt))
      .limit(1),
    db
      .select({
        limits: screenings.limits,
        answers: screenings.answers,
        attestedAt: screenings.attestedAt,
      })
      .from(screenings)
      .where(eq(screenings.userId, userId))
      .orderBy(desc(screenings.createdAt))
      .limit(1),
    db.select().from(userEquipment).where(eq(userEquipment.userId, userId)),
    db.select().from(declaredLoads).where(eq(declaredLoads.userId, userId)),
    db.select().from(sessions).where(eq(sessions.userId, userId)).orderBy(asc(sessions.startedAt)),
    db
      .select()
      .from(setLogs)
      .where(eq(setLogs.userId, userId))
      .orderBy(asc(setLogs.completedAt), asc(setLogs.setIndex)),
    db.select().from(sportSessions).where(eq(sportSessions.userId, userId)),
    db
      .select({ day: dayFlags.day })
      .from(dayFlags)
      .where(and(eq(dayFlags.userId, userId), eq(dayFlags.kind, "sick")))
      .orderBy(desc(dayFlags.day))
      .limit(1),
    // Last night: the sleep row of the morning it ended on.
    db
      .select({ minutes: sleepLogs.minutes })
      .from(sleepLogs)
      .where(and(eq(sleepLogs.userId, userId), eq(sleepLogs.day, today))),
    // The focus (addendum §11.1): the body data, and the 7 days before Monday for the dose.
    scansOf(db, userId),
    seriesOf(db, userId),
    db
      .select({ minutes: sleepLogs.minutes })
      .from(sleepLogs)
      .where(
        and(
          eq(sleepLogs.userId, userId),
          gte(sleepLogs.day, addDays(thisWeek, -7)),
          lt(sleepLogs.day, thisWeek),
        ),
      ),
    db
      .select({ day: dayFlags.day })
      .from(dayFlags)
      .where(
        and(
          eq(dayFlags.userId, userId),
          eq(dayFlags.kind, "sick"),
          gte(dayFlags.day, addDays(thisWeek, -7)),
          lt(dayFlags.day, thisWeek),
        ),
      )
      .limit(1),
    db
      .select({ day: sleepLogs.day })
      .from(sleepLogs)
      .where(and(eq(sleepLogs.userId, userId), lt(sleepLogs.minutes, SHORT_SLEEP_MINUTES))),
  ]);
  if (!profile) throw new HTTPException(409, { message: "Cần điền hồ sơ trước" });
  if (!program) throw new HTTPException(409, { message: "Chưa có giáo án" });

  const logsBySession = new Map<string, Log[]>();
  for (const r of logRows) {
    const log: Log = {
      id: r.id,
      sessionId: r.sessionId,
      exerciseId: r.exerciseId,
      setIndex: r.setIndex,
      loadKg: r.loadKg,
      reps: r.reps,
      rir: r.rir,
      pain: r.pain,
      painKind: r.painKind,
      painSite: r.painSite,
      isWarmup: r.isWarmup,
      completedAt: r.completedAt.toISOString(),
      swappedFrom: r.swappedFrom,
    };
    logsBySession.set(r.sessionId, [...(logsBySession.get(r.sessionId) ?? []), log]);
  }
  // Only logs of this user's own sessions are used (set_logs.user_id is not tied to the session's).
  // A stored plan this build cannot read (a row from before the plan was validated, or schema
  // drift) is read as empty: its logs still count, as calibration (no planned load), and one bad
  // row never breaks the next session.
  const all: Session[] = sessionRows.map((s) => ({
    ...s,
    plan: isPlannedSession(s.plan)
      ? s.plan
      : { ...EMPTY_PLAN, templateKey: s.templateKey, slotKey: s.slotKey },
    logs: logsBySession.get(s.id) ?? [],
  }));
  const done = all.filter((s) => s.status === "done");
  // Mornings after a night shorter than the "Tập nhẹ hơn" offer's bar (local dates).
  const shortNights = new Set(shortNightRows.map((r) => r.day));
  const newestFirst = [...done].reverse();
  const { templateKey } = program;
  const slots = TEMPLATES[templateKey].slots;

  // Return from a break: active while now < return date + ramp weeks.
  const gap = lastBreak(done, now);
  const rampEnd = gap && gap.returnAt.getTime() + breakAdjustment(gap.days).weeks * WEEK_MS;
  const activeBreak = gap && rampEnd !== null && now.getTime() < rampEnd ? gap : null;

  // The first session after a day marked ill is eased (a longer break's ramp wins over it).
  const lastSick = sickRows[0]?.day ?? null;
  const lastDone = done.at(-1);
  const afterIllness =
    activeBreak === null &&
    lastSick !== null &&
    daysBetween(lastSick, localDate(now)) <= ILLNESS_EASE_DAYS &&
    (!lastDone || localDate(lastDone.startedAt) <= lastSick);

  // Session rotation and the post-sport guard.
  const heavyEnds = sports
    .filter(
      (s) =>
        s.kind === "football" ||
        s.kind === "badminton" ||
        (s.kind === "run" && s.durationMin >= 60),
    )
    .map((s) => s.startedAt.getTime() + s.durationMin * 60_000);
  const lastHeavySportEndedAt = heavyEnds.length ? new Date(Math.max(...heavyEnds)) : null;
  // A row dated ahead (stored before sync bounded the clock) never stays "the newest" for good.
  const cycleSession = newestFirst.find(
    (s) => s.startedAt <= now && !s.plan.reasons.some((r) => r.ruleId === "sport.no_heavy_lower"),
  );
  const next = nextSlotKey({
    templateKey,
    cycleSlotKey: cycleSession?.slotKey ?? null,
    lastHeavySportEndedAt,
    now,
  });

  // Exercise actually done per item in the latest done session of each slot (swaps come from logs).
  // The stall window and the callers read it; the builder gets only part of it (see `keep` below).
  const lastExerciseForItem = new Map<string, string>();
  for (const slot of slots) {
    const s = newestFirst.find((x) => x.slotKey === slot.key);
    for (const pe of s?.plan.exercises ?? [])
      lastExerciseForItem.set(pe.itemKey, swapOf(s as Session, pe.exerciseId) ?? pe.exerciseId);
  }
  // The exercise a swap put on an item (the SwapSheet, or a stall swap) and the one it took off,
  // for as long as the item keeps it. Walked over the whole history: the sessions after a swap plan
  // the swapped-in exercise with no swap of their own.
  const chosen = new Map<string, { id: string; from: string | undefined }>();
  const held = new Map<string, string>();
  // Each item's lift and the first session of its current run (the rotation's block).
  const runs = new Map<string, { id: string; since: Date }>();
  for (const s of done)
    for (const pe of s.plan.exercises) {
      const swap = swapOf(s, pe.exerciseId);
      if (swap) chosen.set(pe.itemKey, { id: swap, from: pe.exerciseId });
      else if (pe.reasons.some((r) => r.ruleId === "stall.detected" && r.params?.step === "swap"))
        chosen.set(pe.itemKey, { id: pe.exerciseId, from: held.get(pe.itemKey) });
      else if (chosen.get(pe.itemKey)?.id !== pe.exerciseId) chosen.delete(pe.itemKey);
      held.set(pe.itemKey, swap ?? pe.exerciseId);
      if (runs.get(pe.itemKey)?.id !== (swap ?? pe.exerciseId))
        runs.set(pe.itemKey, { id: swap ?? pe.exerciseId, since: s.startedAt });
    }

  // The load an exercise was eased from in a session, as the given reasons carry it.
  const easedFromIn = (s: Session, exerciseId: string, rules: RuleId[]): number | null => {
    const from = s.plan.exercises
      .find((e) => e.exerciseId === exerciseId)
      ?.reasons.find((r) => rules.includes(r.ruleId))?.params?.from;
    return typeof from === "number" ? from : null;
  };
  // The last week with no session at all (the days up to now included).
  const weekOff = lastBreak(done, now, WEEK_OFF_DAYS);
  // Per exercise, the break that lift itself is back from (BuildSessionInput.liftBreaks).
  const liftBreaks = new Map<string, { days: number; off: boolean }>();
  // Whether no session at all was done for 14+ days somewhere between two moments.
  const offBetween = (from: Date, to: Date) =>
    lastBreak(
      done.filter((s) => s.startedAt >= from && s.startedAt < to),
      to,
    ) !== null;
  // Last performance per exercise, from the latest done non-deload session that logged it.
  const lastPerformance = new Map<string, LastPerformance>();
  const sessionsByExercise = new Map<string, Session[]>(); // newest first, deload sessions included
  for (const s of newestFirst)
    for (const id of new Set(s.logs.map((l) => l.exerciseId)))
      sessionsByExercise.set(id, [...(sessionsByExercise.get(id) ?? []), s]);
  for (const [id, list] of sessionsByExercise) {
    const ex = exerciseById(id);
    if (!ex) continue;
    // The newest non-deload session with a loaded working set (any working set for a bodyweight
    // lift): a deload's light loads must not drive progression, and a session that only holds a
    // pain report (a warm-up entry with no load, logged when the lifter swapped away or stopped)
    // must not hide the last real performance. The pain both of them report still counts for the
    // hold.
    const bodyweight = ex.loadType === "bodyweight";
    const at = list.findIndex(
      (s) => !isDeload(s) && plannedFor(s, ex).working.some((l) => bodyweight || l.loadKg !== null),
    );
    const src = list[at];
    if (!src) continue;
    const p = plannedFor(src, ex);
    const laterPain = list
      .slice(0, at)
      .flatMap((s) => plannedFor(s, ex).logs.filter((l) => l.pain !== null));
    // One bad day holds the planned load, as one session short of the range does: the lighter
    // load most sets were done at stands only when the lift's session before went the same way.
    // A load the lifter raised, or lowered from the first set, carries on as before.
    const before = list.slice(at + 1).find((s) => !isDeload(s));
    const oneBadDay = droppedUnderPlan(p) && !(before && droppedUnderPlan(plannedFor(before, ex)));
    const loaded = oneBadDay ? p.loadKg : workingLoad(withoutTypos(p.working));
    let missStreak = 0;
    for (const s of list.slice(at).filter((x) => !isDeload(x))) {
      const q = plannedFor(s, ex);
      if (q.working.filter((l) => l.reps < q.repRange[0]).length * 2 <= q.working.length) break;
      missStreak++;
    }
    // The lift's own break (audit 2026-11-11, finding 1): counted from the sessions that trained
    // it, so one session of other lifts resets nothing. `own` is its latest gap of 14+ days while that gap's ramp runs (from the lift's
    // first session back); `srcRamp` is the ramp the last performance was done in.
    const trained = list.filter((s) => plannedFor(s, ex).working.length > 0).reverse();
    const rampOf = (g: ReturnType<typeof lastBreak>, at: Date) =>
      g !== null && at.getTime() < g.returnAt.getTime() + breakAdjustment(g.days).weeks * WEEK_MS
        ? g
        : null;
    // A gap with training going on through it (the slot came up late) counts from LIFT_AWAY_DAYS
    // only: under that the lift is planned as ever, so a lifter on two sessions a week progresses.
    const ownGap = lastBreak(trained, now);
    const ownOff = ownGap !== null && offBetween(ownGap.since, ownGap.returnAt);
    const own =
      ownGap !== null && (ownOff || ownGap.days >= LIFT_AWAY_DAYS) ? rampOf(ownGap, now) : null;
    const back = own ?? activeBreak;
    const afterBreak = back !== null && src.startedAt >= back.returnAt;
    const srcRamp = rampOf(
      lastBreak(
        trained.filter((s) => s.startedAt <= src.startedAt),
        src.startedAt,
      ),
      src.startedAt,
    );
    const lastTrained = trained.at(-1)?.startedAt ?? src.startedAt;
    if (own) liftBreaks.set(id, { days: own.days, off: ownOff });
    // Under 14 days: held once, by the lift's first session after a week with no training.
    else if (weekOff && lastTrained < weekOff.returnAt)
      liftBreaks.set(id, {
        days: Math.floor((now.getTime() - lastTrained.getTime()) / DAY_MS),
        off: false,
      });
    lastPerformance.set(id, {
      loadKg: bodyweight ? null : loaded,
      repRange: p.repRange,
      targetRir: p.targetRir,
      sets: [...p.logs, ...laterPain],
      calibration: p.calibration,
      missStreak,
      // A step needs the planned sets, less one at most (progression's enoughSets).
      ...(p.sets !== undefined && { plannedSets: p.sets }),
      afterBreak,
      // A sick day or "Tập nhẹ hơn" eases one session. A break eases its whole ramp, so its load
      // comes back on the first session after the ramp, the one whose latest lift is still a ramp
      // one (later on, a load under it is a stall or pain cut, which must stand). Off again before
      // that, it is the load the next ramp is cut from.
      easedFrom:
        easedFromIn(src, id, ["illness.return", "readiness.easy"]) ??
        (srcRamp !== null && !afterBreak
          ? (list
              .filter((s) => s.startedAt >= srcRamp.returnAt && s.startedAt <= src.startedAt)
              .map((s) => easedFromIn(s, id, ["break.return"]))
              .find((from) => from !== null) ?? null)
          : null),
    });
  }

  // The latest deload: its first session (a run of deload sessions, no other session between),
  // when it ends and the Monday it is over by, from which the cadence and the stall windows count
  // again. A scheduled one is its local week. A reactive one is decided again each time, so it may
  // first fire on a Friday: it lasts its week, and 7 days from its first day at least, never just
  // that Friday's session.
  let deloadFirst: Session | undefined;
  for (const s of all.filter((x) => x.status !== "abandoned").reverse()) {
    if (isDeload(s)) deloadFirst = s;
    else if (deloadFirst) break;
  }
  const deloadRule = deloadFirst?.plan.reasons.find(isDeloadReason)?.ruleId ?? "deload.scheduled";
  const deloadWeekEnd = deloadFirst && weekStartAt(deloadFirst.startedAt).getTime() + WEEK_MS;
  const deloadEnd =
    deloadFirst &&
    new Date(
      deloadRule === "deload.reactive"
        ? Math.max(
            localMidnight(localDate(deloadFirst.startedAt)).getTime() + WEEK_MS,
            deloadWeekEnd as number,
          )
        : (deloadWeekEnd as number),
    );
  const deloadOver =
    deloadEnd &&
    (deloadEnd.getTime() === weekStartAt(deloadEnd).getTime()
      ? deloadEnd
      : new Date(weekStartAt(deloadEnd).getTime() + WEEK_MS));

  // Stall window per main item: e1RM points of the item's current exercise.
  // Only a step the lifter carried out counts: a planned reduce in a session abandoned before any
  // working set of that exercise never happened (audit CODE-8).
  const stallHistory = (itemKey: string) => {
    let found: { step: string; at: Date } | null = null;
    for (const s of all)
      for (const e of s.plan.exercises)
        if (
          e.itemKey === itemKey &&
          s.logs.some(
            (l) => !l.isWarmup && (l.exerciseId === e.exerciseId || l.swappedFrom === e.exerciseId),
          )
        )
          for (const r of e.reasons)
            if (r.ruleId === "stall.detected")
              found = { step: String(r.params?.step), at: s.startedAt };
    return found;
  };
  // The newest carried-out session that eased this item for pain (a hold or the long-standing
  // cut). The e1RM after such a session starts from a lighter load on purpose, so the stall
  // window starts at it instead of reading the cut as a drop.
  const painRestart = (itemKey: string) => {
    let found: Date | null = null;
    for (const s of all)
      for (const e of s.plan.exercises)
        if (
          e.itemKey === itemKey &&
          e.reasons.some((r) => r.ruleId === "pain.chronic" || r.ruleId === "pain.light") &&
          s.logs.some(
            (l) => !l.isWarmup && (l.exerciseId === e.exerciseId || l.swappedFrom === e.exerciseId),
          )
        )
          found = s.startedAt;
    return found;
  };
  // The newest carried-out session that lifted this lift heavier than any planned session before
  // it: a double-progression step, or a load the lifter chose. Any slot, as progression is per
  // lift. A step is progress (spec §8.2), and right after it the e1RM reads low (the first set at
  // the new load is near the r* 12 cap, the later ones tired), so the window starts at it: a stall
  // is a lift stuck at one load, not one that just stepped up. Coming back to a load lifted before
  // (after an eased day or a cut) is no step, and a calibration pick sets no bar.
  const stepRestart = (ex: Exercise) => {
    let found: Date | null = null;
    let heaviest = 0;
    for (const s of done) {
      const p = plannedFor(s, ex);
      const loads = p.working.flatMap((l) => (l.loadKg === null ? [] : [l.loadKg]));
      if (loads.length === 0 || p.calibration) continue;
      const top = Math.max(...loads);
      if (heaviest > 0 && top > heaviest) found = s.startedAt;
      heaviest = Math.max(heaviest, top);
    }
    return found;
  };
  // Every stalled main lift counts for the reactive deload, "keep" included.
  const stalls = new Map<string, StallAction>();
  for (const slot of slots)
    for (const [i, item] of slot.items.entries()) {
      if (item.role !== "main") continue;
      const itemKey = `${slot.key}:${i}`;
      const ex = exerciseById(lastExerciseForItem.get(itemKey) ?? "");
      if (!ex) continue;
      const history = stallHistory(itemKey);
      const from = latest([
        deloadOver,
        gap?.returnAt,
        program.startedAt,
        // The session that acted on the last stall is not part of the next window.
        history && new Date(history.at.getTime() + 1),
        painRestart(itemKey), // the eased session itself is the first point of the new window
        stepRestart(ex), // so is the first session at a stepped-up load
        // Sets lifted while ill say little about a stall: the window starts after the last sick day.
        lastSick === null ? null : localMidnight(addDays(lastSick, 1)),
        new Date(now.getTime() - STALL_WINDOW_MS),
      ]);
      // A reps-first step is no stall (spec §8.2): it holds the load while the reps climb, so the
      // lift is not judged while its newest plan, in any slot (progression is per lift), is in one:
      // the step itself, or a hold on the range it raised, short of the cap (where the load steps,
      // or the lift holds and is judged again).
      const newest = newestFirst
        .flatMap((s) => s.plan.exercises)
        .find((e) => e.exerciseId === ex.id);
      const top = newest?.sets[0]?.targetReps[1] ?? 0;
      if (
        newest?.reasons.some((r) => r.ruleId === "progression.reps_first") ||
        (top > ex.repRange[1] && top < ex.repRange[1] + REPS_FIRST_EXTRA)
      )
        continue;
      // Nor while its last session earned the double-progression step (spec §8.2): every set at the
      // top of the range at the asked RIR is progress, and the step, not a cut or a swap, comes next.
      // At the top the e1RM can no longer rise at that load, so the window alone reads it as flat.
      // (Going back to the load from before an eased day is no step: that one is still judged.)
      const last = lastPerformance.get(ex.id);
      if (
        last &&
        last.easedFrom == null &&
        nextPrescription(last, ex, null).reason?.ruleId === "progression.double"
      )
        continue;
      const inWindow = done.filter((s) => s.startedAt >= from && s.startedAt <= now);
      // A session after a short night (the "Tập nhẹ hơn" offer, taken or not) says how the night
      // went, not whether the lift stalled: spec §197 checks recovery before any cut. It still
      // counts as a session the lifter showed up for (adherence).
      const points = inWindow.flatMap((s) => {
        if (
          shortNights.has(localDate(s.startedAt)) ||
          s.plan.reasons.some((r) => r.ruleId === "readiness.easy")
        )
          return [];
        const p = plannedFor(s, ex);
        const e1rm = sessionE1rm(p.logs);
        return e1rm === null
          ? []
          : [
              {
                date: s.startedAt.toISOString(),
                e1rm,
                loadKg: workingLoad(p.working),
                calibration: p.calibration,
              },
            ];
      });
      const weeks = Math.max(1, (now.getTime() - from.getTime()) / WEEK_MS);
      // Against the week target Tuần shows: one slot of slack, as weekStreak and habit count it.
      const adherence = inWindow.length / (Math.max(1, slots.length - 1) * weeks);
      const judge = (pts: typeof points) =>
        stallAction({
          level: profile.level,
          goal: profile.goal,
          points: pts,
          adherence,
          lastStep: history?.step ?? null,
        });
      // A calibration session (no planned load, or swapped in) lifts a load the lifter picked, not a
      // step of the progression, so the trend is also read without it. Only what both readings call
      // a stall is acted on, with the milder action ("keep" over a cut's reduce; off a cut both give
      // the same step): leaving it out can only take an action away, never add one. A light pick is
      // often the lowest point, and the flat run after it alone would read as a stall.
      const all = judge(points);
      const trend = judge(points.filter((p) => !p.calibration));
      const action = all && trend && (all === "keep" ? all : trend);
      if (action !== null) stalls.set(itemKey, action);
    }

  // Deload: until the latest one is over (its whole local week, a reactive one 7 days at least).
  let deloadReason: DeloadReason | null;
  if (deloadEnd && now < deloadEnd) {
    deloadReason = deloadRule;
  } else {
    // Count from the week after the deload, as the stall window does: the deload week is not a
    // hard week, so every cycle gets DELOAD_EVERY_WEEKS hard weeks (audit CODE-7).
    // The first program's start, not the active one's: new training days keep the fatigue so far.
    const [firstProgram] = await db
      .select({ startedAt: min(programs.startedAt) })
      .from(programs)
      .where(eq(programs.userId, userId));
    const since = latest([
      deloadOver,
      firstProgram?.startedAt ?? program.startedAt,
      // 7 days or more with no session count as the deload (the days up to now too): the clock
      // starts again at the return, and a skipped deload week is not kept waiting.
      weekOff?.returnAt,
    ]);
    const weekAgo = now.getTime() - WEEK_MS;
    const lastThree = newestFirst.slice(0, 3);
    deloadReason = deloadDue({
      // Weeks trained, not weeks gone by (audit 2026-11-11, finding 4): see trainedWeekSessions.
      // With no session done yet there are none, so a first-ever session is never a deload.
      weeksSinceDeload: trainedWeeks({
        sessionDays: done
          .filter((s) => s.startedAt >= since && !isDeload(s))
          .map((s) => localDate(s.startedAt)),
        from: localDate(since),
        thisWeek,
        minSessions: trainedWeekSessions(slots.length),
      }),
      level: profile.level,
      stalledMainLifts: stalls.size,
      jointPain: done.some((s) => s.startedAt.getTime() >= weekAgo && s.jointPain === true),
      fatigue: lastThree.filter((s) => s.feeling === "hard" || (s.srpe ?? 0) >= 9).length >= 2,
    }).reason;
  }
  const stallActions = deloadReason === null ? stalls : new Map<string, StallAction>();

  // What the builder keeps from last time (pick() reuses it while it fits): a swap's choice, and
  // the lift a stall reduce or swap is about (the action is that lift's; a cut's "keep" changes no
  // plan). Any other item is ranked again under today's equipment and pain flags, so a pick forced
  // by missing equipment or by pain goes back to the ranked choice once that is over. Except an
  // item that could rank into a lift a swap took out of its slot (or is about to): it keeps last
  // time's exercise, so that lift does not come back in another item and a stall swap does not
  // trade places with it (audit CODE-4). In the slot's plyo block the rotation avoids that lift
  // instead (spec §4.3: the other jump still rotates); see plyoAway below.
  // ponytail: while that swap holds, such an item also keeps a pick forced by missing equipment.
  // Upgrade path: the builder takes the lifts to avoid, and every unchosen item ranks again.
  const keep = new Map([...chosen].map(([k, c]): [string, string] => [k, c.id]));
  for (const [k, a] of stallActions)
    if (a !== "keep") keep.set(k, lastExerciseForItem.get(k) as string);
  // Per slot, the jumps a hand swap took off its plyo items.
  const plyoAway = new Map<string, Set<string>>();
  for (const [k, c] of chosen) {
    const slot = k.slice(0, k.indexOf(":"));
    if (k.includes(":plyo:") && c.from)
      plyoAway.set(slot, new Set([...(plyoAway.get(slot) ?? []), c.from]));
  }
  for (const slot of slots) {
    const keys = slot.items.map((_, i) => `${slot.key}:${i}`);
    const away = keys
      .flatMap((k) => [
        chosen.get(k)?.from,
        stallActions.get(k) === "swap" ? lastExerciseForItem.get(k) : undefined,
      ])
      .flatMap((id) => exerciseById(id ?? "") ?? []);
    for (const [i, item] of slot.items.entries()) {
      const id = lastExerciseForItem.get(keys[i]);
      const rival = (e: Exercise) =>
        e.pattern === item.pattern &&
        (item.muscle === undefined || e.primary.includes(item.muscle));
      if (id && !keep.has(keys[i]) && away.some(rival)) keep.set(keys[i], id);
    }
  }

  const { painFlags, painJoints, painReturn } = painBlocks(
    all.flatMap((s) => s.logs),
    now,
  );
  // Long-standing pain above 5 eases the lift and keeps the jumps off that joint (W8).
  const painPlyo = plyoPainBlocks(
    all.flatMap((s) => s.logs),
    now,
  );

  // Today's rules on the stored answers, so a rule change reaches a row answered before it.
  const limits = (screening && (rescreen(screening)?.limits ?? screening.limits)) as
    | { moderateOnly?: boolean; noHighProtein?: boolean }
    | undefined;
  // Only the cleared non-exerciser's limit ends with the log; a regular exerciser with a known
  // disease keeps theirs until the doctor clears them.
  const answers = screening?.answers as
    | { exercisesRegularly?: boolean; pregnantOrBreastfeeding?: boolean }
    | undefined;
  const liftable =
    limits?.moderateOnly === true &&
    !!screening?.attestedAt &&
    answers?.exercisesRegularly === false;
  const liftedAt = (at: Date) =>
    liftable &&
    moderateLimitLifted({
      at,
      sessionDays: done.map((s) => localDate(s.startedAt)),
      painDays: all.flatMap((s) =>
        s.logs.filter(painFlagsMuscles).map((l) => localDate(new Date(l.completedAt))),
      ),
    });
  const lifted = liftedAt(now);
  // Said once: on the first plan after the last finished session, which it was not true for.
  const liftNews = lifted && !(lastDone && liftedAt(lastDone.startedAt));

  // Offered only when "Tập nhẹ hơn" would change the plan (not in a deload week or a break ramp)
  // and for today's training: once a session is done today the next one is another day's.
  const breakDays = activeBreak?.days ?? null;
  const readiness =
    easyApplies({ deloadReason, breakDays }) && !done.some((s) => localDate(s.startedAt) === today)
      ? readinessToday({ sleepMinutes: sleepToday?.minutes ?? null, sickToday: lastSick === today })
      : null;

  // Sessions with a lower-body plyo block in the plan, oldest first: the weekly cap and the 48 h gap
  // (an upper-body drill counts toward neither, spec §4.10). Done ones only: a session in progress
  // is the one `next` builds again (Tuần), never a gap to itself.
  const plyoSessions = done.filter((s) =>
    s.plan.exercises.some((e) => isLowerPlyo(exerciseById(e.exerciseId))),
  );
  // A row dated ahead (before sync bounded the clock) never holds the gap for good.
  const lastPlyo = plyoSessions.findLast((s) => s.startedAt <= now);
  // When the jump and flexion gaps are judged. The session built now is judged now: the plan a
  // lifter starts. Tuần's forecast judges the next session on its day: once a session is done today
  // it is another day's (as readiness reads it), so tomorrow at the preferred time.
  // ponytail: the preferred time, not the hour the lifter tends to train. Upgrade path: the logs'.
  const [hh = 0, mm = 0] = (profile.preferredTime ?? REMINDERS.trainingDefault)
    .split(":")
    .map(Number);
  const gapAt =
    opts?.forecast && done.some((s) => localDate(s.startedAt) === today)
      ? new Date(localMidnight(addDays(today, 1)).getTime() + (hh * 60 + mm) * 60_000)
      : now;

  // Bodyweight exercises need no equipment: available whether "Không cần dụng cụ" is ticked.
  const equipment = new Set([...equipmentRows.map((r) => r.equipmentId), "bodyweight"]);
  // ponytail: the profile's weight, not the latest weigh-in (not loaded here), and the age from
  // the birth year alone, up to a year high before the birthday. Upgrade path: the newest
  // weigh-in and a birth date, if a gate ever sits near its line.
  // Back from a long break the jumps restart low (W5): skill 1 in the ramp of 28+ days, and after
  // 90+ days the unlock sessions count from the return. A long break stays the count's start after
  // its ramp: re-earning 12 sessions takes about 6 weeks at 2 a week.
  const relearn = lastBreak(done, now, PLYO_SKILL.relearnDays);
  const plyoMaxSkill = plyoSkillCap({
    level: profile.level,
    jumpSessions: done.filter(
      (s) =>
        (!relearn || s.startedAt >= relearn.returnAt) &&
        s.logs.some((l) => !l.isWarmup && isLowerPlyo(exerciseById(l.exerciseId))),
    ).length,
    breakDays,
    sinceLongBreak: relearn !== null,
    pregnantOrBreastfeeding: answers?.pregnantOrBreastfeeding === true,
    bmi: profile.weightKg / (profile.heightCm / 100) ** 2,
    weightKg: profile.weightKg,
    age: Number(today.slice(0, 4)) - profile.birthYear,
  });
  // Two flexion lifts more than 48 h apart (spec §4.4): the fill never has one and the lower-body
  // days sit two sessions apart or more, so only a session within 48 h of the last flexion set
  // needs a check: its core items rotate onto a non-flexion lift.
  // ponytail: that lift then holds its block like any other. Upgrade path: a one-session stand-in.
  // Done sessions only, as the jump gap: a session in progress never gaps itself.
  const lastFlexion = done.findLast(
    (s) =>
      s.startedAt <= now &&
      s.logs.some((l) => {
        const ex = exerciseById(l.exerciseId);
        return !l.isWarmup && ex !== undefined && isFlexion(ex);
      }),
  );
  rotateItems({
    templateKey,
    level: profile.level,
    minutes: profile.minutesPerSession,
    equipment,
    plyoMaxSkill,
    pregnantOrBreastfeeding: answers?.pregnantOrBreastfeeding === true,
    runs,
    thisWeek,
    keep,
    away: plyoAway,
    noFlexion: new Set(
      lastFlexion && hoursBetween(lastFlexion.startedAt, gapAt) < FLEXION_GAP_HOURS
        ? slots
            .find((s) => s.key === next.slotKey)
            ?.items.flatMap((item, i) => (item.pattern === "core" ? [`${next.slotKey}:${i}`] : []))
        : [],
    ),
  });
  // A plyo item the rotation left to the builder (its pool ran out, as a novice's) while a hand
  // swap holds in its block keeps last time's jump, so the builder cannot rank the swapped-out one.
  for (const slot of plyoAway.keys())
    for (const [k, id] of lastExerciseForItem)
      if (k.startsWith(`${slot}:plyo:`) && !keep.has(k)) keep.set(k, id);

  const input: BuildSessionInput = {
    templateKey,
    slotKey: next.slotKey,
    level: profile.level,
    goal: profile.goal,
    minutesAvailable: minutes ?? profile.minutesPerSession,
    equipment,
    catalog: EXERCISES,
    lastPerformance,
    lastExerciseForItem: keep,
    declaredLoads: new Map(
      declaredRows.map((r) => [r.exerciseId, { loadKg: r.loadKg, reps: r.reps }]),
    ),
    painFlags,
    painJoints,
    painReturn,
    painPlyo,
    plyoSessionsThisWeek: plyoSessions.filter((s) => weekStartLocal(s.startedAt) === thisWeek)
      .length,
    hoursSinceLastPlyo: lastPlyo ? hoursBetween(lastPlyo.startedAt, gapAt) : null,
    plyoMaxSkill,
    hoursSinceLastSport: lastHeavySportEndedAt ? hoursBetween(lastHeavySportEndedAt, now) : null,
    deloadReason,
    breakDays,
    liftBreaks,
    afterIllness,
    moderateOnly: (limits?.moderateOnly ?? false) && !lifted,
    pregnantOrBreastfeeding: answers?.pregnantOrBreastfeeding === true,
    stallActions,
  };

  // The week's focus (addendum §6–§7): Forge's replay or the owner's muscles, placed into the
  // spare minutes of the week at the profile's minutes. Every session built from `input` (next,
  // the week, Tiến độ's lifts) carries it; a session asked shorter than the profile adds none.
  const neutral = neutralInput(input, profile.minutesPerSession);
  // The week's sets with its core fill, as allocateFocus's base: the focus places before the fill,
  // but the abs the fill schedules are the week's.
  const basePlanned = fractionalSetsFromPlans(
    projectWeek(
      { ...neutral, noFill: false },
      slots.map((s) => s.key),
    ),
    exerciseById,
  );
  const mondays: string[] = [];
  for (let m = weekStartLocal(program.startedAt); m <= thisWeek; m = addDays(m, 7)) mondays.push(m);
  const beforeMonday = newestFirst.filter((s) => localDate(s.startedAt) < thisWeek);
  const nights = sleepBefore.map((r) => r.minutes);
  // §8 on a gain goal, once a block can be 8 weeks old: the history its replay reads, from 5 weeks
  // before the block's earliest start (the weigh-in window of its first Monday).
  const blockFrom =
    profile.focusMuscles === null
      ? weekStartLocal(program.startedAt)
      : profile.focusSince && weekStartLocal(localMidnight(profile.focusSince));
  const follow =
    profile.goal === "gain" &&
    profile.focusMuscles?.length !== 0 &&
    blockFrom &&
    daysBetween(blockFrom, thisWeek) >= FOLLOW.judgeDays
      ? await loadFollowHistory(db, userId, now, {
          from: addDays(blockFrom, -35),
          today,
          profile,
          programStart: localDate(program.startedAt),
          noHighProtein: limits?.noHighProtein === true,
          scans,
          girths,
          sessions: all,
        })
      : undefined;
  const focus = focusFor({
    today,
    monday: thisWeek,
    mondays,
    profile: {
      sex: profile.sex,
      heightCm: profile.heightCm,
      focusMuscles: profile.focusMuscles,
      focusSince: profile.focusSince,
    },
    scans,
    girths,
    neutral,
    basePlanned,
    recent: beforeMonday.filter((s) => localDate(s.startedAt) >= addDays(thisWeek, -14)),
    sickWithin7: sickBefore.length > 0,
    // As deloadDue's fatigue, over the last 3 done sessions before Monday.
    hardTwoOfThree:
      beforeMonday.slice(0, 3).filter((s) => s.feeling === "hard" || (s.srpe ?? 0) >= 9).length >=
      2,
    sleepMean7: nights.length >= 3 ? nights.reduce((a, b) => a + b, 0) / nights.length : null,
    follow,
  });
  // §8 step 6: a swapped focus exercise holds in every slot of the template.
  for (const m of focus.muscles)
    if (m.follow?.exerciseId)
      for (const k of focusItems(templateKey, m.muscle)) keep.set(k, m.follow.exerciseId);

  const built: BuildSessionInput = {
    ...input,
    ...(focus.muscles.length > 0 && {
      focus: {
        muscles: focus.muscles.map((m) => m.muscle),
        placements: focus.placements,
        rows: focus.muscles,
      },
    }),
    ...(minutes !== undefined && minutes < profile.minutesPerSession && { shortSession: true }),
  };
  const offered = offeredSlot(next, built);
  return {
    next: liftNews
      ? { ...offered, reasons: [...offered.reasons, { ruleId: "screening.moderate_lifted" }] }
      : offered,
    cycleSlotKey: cycleSession?.slotKey ?? null,
    sessions: all,
    moderateLifted: lifted,
    readiness,
    lastExerciseForItem,
    focus,
    basePlanned,
    input: { ...built, slotKey: offered.slotKey },
  };
}
