import { EXERCISES, exerciseById } from "@forge/content";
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
  type BuildSessionInput,
  breakAdjustment,
  daysBetween,
  deloadDue,
  type Exercise,
  easyApplies,
  hoursBetween,
  isPlannedSession,
  type LastPerformance,
  localDate,
  localMidnight,
  type Muscle,
  nextSlotKey,
  type PlannedSession,
  painFlagsMuscles,
  type Readiness,
  type Reason,
  readinessToday,
  type SetLog,
  type StallAction,
  sessionE1rm,
  stallAction,
  TEMPLATES,
  weekStartLocal,
} from "@forge/engine";
import { and, asc, desc, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";

const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;
const BREAK_MIN_DAYS = 14;
const STALL_WINDOW_MS = 6 * WEEK_MS;
// A sick mark older than this no longer eases the next session.
const ILLNESS_EASE_DAYS = 14;
const DEFAULT_TARGET_RIR = 3;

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
  const first = swappedIn
    ? undefined
    : s.plan.exercises.find((e) => e.exerciseId === ex.id)?.sets[0];
  return {
    logs,
    working: logs.filter((l) => !l.isWarmup),
    repRange: first?.targetReps ?? ex.repRange,
    targetRir: first?.targetRir ?? DEFAULT_TARGET_RIR,
    calibration: first === undefined || first.loadKg === null,
  };
}

/** Most recent gap of 14+ days between done sessions (or the last one and now). */
function lastBreak(done: Session[], now: Date): { days: number; returnAt: Date } | null {
  const times = [...done.map((s) => s.startedAt), now];
  for (let i = times.length - 1; i > 0; i--) {
    const days = Math.floor((times[i].getTime() - times[i - 1].getTime()) / DAY_MS);
    if (days >= BREAK_MIN_DAYS) return { days, returnAt: times[i] };
  }
  return null;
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
): Promise<{
  next: { slotKey: string; reasons: Reason[] };
  input: BuildSessionInput;
  cycleSlotKey: string | null;
  /** Every session of the user, oldest first. */
  sessions: AssembledSession[];
  /** Why a lighter session is offered today ("Tập nhẹ hơn"); null when nothing is offered. */
  readiness: Readiness | null;
}> {
  const today = localDate(now);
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
  ] = await Promise.all([
    db.select().from(profiles).where(eq(profiles.userId, userId)),
    db
      .select()
      .from(programs)
      .where(and(eq(programs.userId, userId), eq(programs.active, true)))
      .orderBy(desc(programs.startedAt))
      .limit(1),
    db
      .select({ limits: screenings.limits })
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
      isWarmup: r.isWarmup,
      completedAt: r.completedAt.toISOString(),
      swappedFrom: r.swappedFrom,
    };
    logsBySession.set(r.sessionId, [...(logsBySession.get(r.sessionId) ?? []), log]);
  }
  // Only logs of this user's own sessions are used (set_logs.user_id is not tied to the session's).
  // A stored plan this build cannot read (a row from before the plan was validated, or schema
  // drift) is read as empty: its logs still count, and one bad row never breaks the next session.
  const all: Session[] = sessionRows.map((s) => ({
    ...s,
    plan: isPlannedSession(s.plan)
      ? s.plan
      : { ...EMPTY_PLAN, templateKey: s.templateKey, slotKey: s.slotKey },
    logs: logsBySession.get(s.id) ?? [],
  }));
  const done = all.filter((s) => s.status === "done");
  const newestFirst = [...done].reverse();
  const thisWeek = weekStartLocal(now);
  const { templateKey } = program;
  const slots = TEMPLATES[templateKey].slots;

  // Return from a break: active while now < return date + ramp weeks.
  const gap = lastBreak(done, now);
  const activeBreak =
    gap && now.getTime() < gap.returnAt.getTime() + breakAdjustment(gap.days).weeks * WEEK_MS
      ? gap
      : null;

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
  const cycleSession = newestFirst.find(
    (s) => !s.plan.reasons.some((r) => r.ruleId === "sport.no_heavy_lower"),
  );
  const next = nextSlotKey({
    templateKey,
    cycleSlotKey: cycleSession?.slotKey ?? null,
    lastHeavySportEndedAt,
    now,
  });

  // Exercise actually done per item in the latest done session of each slot (swaps come from logs).
  const lastExerciseForItem = new Map<string, string>();
  for (const slot of slots) {
    const s = newestFirst.find((x) => x.slotKey === slot.key);
    for (const pe of s?.plan.exercises ?? []) {
      const swap = s?.logs.findLast((l) => l.swappedFrom === pe.exerciseId);
      lastExerciseForItem.set(pe.itemKey, swap?.exerciseId ?? pe.exerciseId);
    }
  }

  // The load an exercise was eased from in a session after a sick day or in a "Tập nhẹ hơn"
  // session (illness.return or readiness.easy carries it).
  const easedFromIn = (s: Session, exerciseId: string): number | null => {
    const from = s.plan.exercises
      .find((e) => e.exerciseId === exerciseId)
      ?.reasons.find((r) => r.ruleId === "illness.return" || r.ruleId === "readiness.easy")
      ?.params?.from;
    return typeof from === "number" ? from : null;
  };
  // Last performance per exercise, from the latest done non-deload session that logged it.
  const lastPerformance = new Map<string, LastPerformance>();
  const sessionsByExercise = new Map<string, Session[]>(); // newest first
  for (const s of newestFirst.filter((x) => !isDeload(x)))
    for (const id of new Set(s.logs.map((l) => l.exerciseId)))
      sessionsByExercise.set(id, [...(sessionsByExercise.get(id) ?? []), s]);
  for (const [id, list] of sessionsByExercise) {
    const ex = exerciseById(id);
    if (!ex) continue;
    // The newest session with a loaded working set: a session that only holds a pain report
    // (a warm-up entry with no load, logged when the lifter swapped away or stopped) must not
    // hide the last real performance, but its pain still counts for the hold.
    const at = list.findIndex((s) => plannedFor(s, ex).working.some((l) => l.loadKg !== null));
    const src = list[at];
    if (!src) continue;
    const p = plannedFor(src, ex);
    const laterPain = list
      .slice(0, at)
      .flatMap((s) => plannedFor(s, ex).logs.filter((l) => l.pain !== null));
    const loaded = p.working.findLast((l) => l.loadKg !== null) as Log;
    let missStreak = 0;
    for (const s of list.slice(at)) {
      const q = plannedFor(s, ex);
      if (q.working.filter((l) => l.reps < q.repRange[0]).length * 2 <= q.working.length) break;
      missStreak++;
    }
    lastPerformance.set(id, {
      loadKg: loaded.loadKg,
      repRange: p.repRange,
      targetRir: p.targetRir,
      sets: [...p.logs, ...laterPain],
      calibration: p.calibration,
      missStreak,
      afterBreak: activeBreak !== null && src.startedAt >= activeBreak.returnAt,
      easedFrom: easedFromIn(src, id),
    });
  }

  // Stall window per main item: e1RM points of the item's current exercise.
  const lastDeload = all.filter(isDeload).at(-1);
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
        lastDeload && new Date(weekStartAt(lastDeload.startedAt).getTime() + WEEK_MS),
        gap?.returnAt,
        program.startedAt,
        // The session that acted on the last stall is not part of the next window.
        history && new Date(history.at.getTime() + 1),
        painRestart(itemKey), // the eased session itself is the first point of the new window
        // Sets lifted while ill say little about a stall: the window starts after the last sick day.
        lastSick === null ? null : localMidnight(addDays(lastSick, 1)),
        new Date(now.getTime() - STALL_WINDOW_MS),
      ]);
      const inWindow = done.filter((s) => s.startedAt >= from && s.startedAt <= now);
      const points = inWindow.flatMap((s) => {
        const e1rm = sessionE1rm(s.logs.filter((l) => l.exerciseId === ex.id));
        return e1rm === null ? [] : [{ date: s.startedAt.toISOString(), e1rm }];
      });
      const weeks = Math.max(1, (now.getTime() - from.getTime()) / WEEK_MS);
      const adherence = inWindow.length / (profile.daysPerWeek * weeks);
      const action = stallAction({
        goal: profile.goal,
        points,
        adherence,
        lastStep: history?.step ?? null,
      });
      if (action !== null) stalls.set(itemKey, action);
    }

  // Deload: the whole local week once a deload session is in it.
  const deloadThisWeek = all.find((s) => isDeload(s) && weekStartLocal(s.startedAt) === thisWeek);
  let deloadReason: DeloadReason | null;
  if (deloadThisWeek) {
    deloadReason = deloadThisWeek.plan.reasons.find(isDeloadReason)?.ruleId ?? "deload.scheduled";
  } else {
    // Count from the week after the deload week, as the stall window does: the deload week is not
    // a hard week, so every cycle gets DELOAD_EVERY_WEEKS hard weeks (audit CODE-7).
    const since = latest([
      lastDeload && new Date(weekStartAt(lastDeload.startedAt).getTime() + WEEK_MS),
      program.startedAt,
      gap?.returnAt, // a long break counts as a deload
    ]);
    const weekAgo = now.getTime() - WEEK_MS;
    const lastThree = newestFirst.slice(0, 3);
    deloadReason = deloadDue({
      weeksSinceDeload: Math.round(
        (weekStartAt(now).getTime() - weekStartAt(since).getTime()) / WEEK_MS,
      ),
      level: profile.level,
      stalledMainLifts: stalls.size,
      jointPain: done.some((s) => s.startedAt.getTime() >= weekAgo && s.jointPain === true),
      fatigue: lastThree.filter((s) => s.feeling === "hard" || (s.srpe ?? 0) >= 9).length >= 2,
    }).reason;
  }

  const painFlags = new Set<Muscle>();
  for (const s of all)
    for (const l of s.logs)
      if (painFlagsMuscles(l) && Date.parse(l.completedAt) >= now.getTime() - WEEK_MS)
        for (const m of exerciseById(l.exerciseId)?.primary ?? []) painFlags.add(m);

  const limits = screening?.limits as { moderateOnly?: boolean } | undefined;

  // Offered only when "Tập nhẹ hơn" would change the plan (not in a deload week or a break ramp)
  // and for today's training: once a session is done today the next one is another day's.
  const breakDays = activeBreak?.days ?? null;
  const readiness =
    easyApplies({ deloadReason, breakDays }) && !done.some((s) => localDate(s.startedAt) === today)
      ? readinessToday({ sleepMinutes: sleepToday?.minutes ?? null, sickToday: lastSick === today })
      : null;

  return {
    next,
    cycleSlotKey: cycleSession?.slotKey ?? null,
    sessions: all,
    readiness,
    input: {
      templateKey,
      slotKey: next.slotKey,
      level: profile.level,
      goal: profile.goal,
      minutesAvailable: minutes ?? profile.minutesPerSession,
      equipment: new Set(equipmentRows.map((r) => r.equipmentId)),
      catalog: EXERCISES,
      lastPerformance,
      lastExerciseForItem,
      declaredLoads: new Map(
        declaredRows.map((r) => [r.exerciseId, { loadKg: r.loadKg, reps: r.reps }]),
      ),
      painFlags,
      plyoSessionsThisWeek: all.filter(
        (s) =>
          s.status !== "abandoned" &&
          weekStartLocal(s.startedAt) === thisWeek &&
          s.plan.exercises.some((e) => e.role === "plyo"),
      ).length,
      hoursSinceLastSport: lastHeavySportEndedAt ? hoursBetween(lastHeavySportEndedAt, now) : null,
      deloadReason,
      breakDays,
      afterIllness,
      moderateOnly: limits?.moderateOnly ?? false,
      stallActions: deloadReason === null ? stalls : new Map(),
    },
  };
}
