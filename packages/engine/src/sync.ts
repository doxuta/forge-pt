import { z } from "zod";
import { WEIGHT } from "./constants.ts";
import {
  JOINTS,
  PAIN_SITES,
  type PlannedSession,
  type SetLog,
  type TemplateKey,
} from "./domain.ts";
import { FOOD_QTY, FOOD_SIZES } from "./food.ts";
import type { PersonalBest } from "./records.ts";
import { addDays, daysBetween, localDate } from "./time.ts";

type SessionTimes = { startedAt: Date; finishedAt?: Date | null; pausedMs?: number | null };

/**
 * A logged session may be changed (sets added, or reopened) on the Vietnam day it started or
 * finished on only (a session past midnight keeps both). `at` is when the change was made, not
 * when it reached the server, so an edit queued offline at 23:50 still counts.
 */
export const editableOn = (s: SessionTimes, at: Date): boolean =>
  [s.startedAt, s.finishedAt].some((d) => d && localDate(d) === localDate(at));

/**
 * Its logged sets may be edited or deleted for a week: from the Vietnam day it started or finished
 * on to 6 days after, so a typo noticed the next morning (or at the next session) never becomes the
 * next load and a record. `at` as in editableOn.
 */
export const setsEditableOn = (s: SessionTimes, at: Date): boolean =>
  [s.startedAt, s.finishedAt].some((d) => {
    if (!d) return false;
    const days = daysBetween(localDate(d), localDate(at));
    return days >= 0 && days <= 6;
  });

/** Six hours: the longest one sitting, and how long one past midnight stays on Hôm nay after. */
const LATE_FINISH_MS = 6 * 3_600_000;
/**
 * "Kết thúc" tapped this long after the last set: the session was left open, not trained on. The
 * player asks about a session this idle ("Kết thúc và lưu" or "Tập tiếp").
 */
export const IDLE_FINISH_MS = 2 * 3_600_000;
/** Taken as the end of a session left open: its last set, plus a few minutes to wrap up. */
export const AFTER_LAST_SET_MS = 5 * 60_000;

type Timed = { startedAt: Date; pausedMs?: number | null };

/**
 * When a session ended, for "Kết thúc" tapped at `at`: never before it started; over 2 hours after
 * the last set (left open overnight, finished next morning), 5 minutes after that set; with nothing
 * logged, at most LATE_FINISH_MS after the start. The web and the server both decide it, so the
 * phone's copy and the stored session agree.
 * One with paused time (reopened, or picked up again after a long stop) is clipped the same way
 * once a set was logged after the pause; with none since, its last set predates the pause and the
 * tap stands.
 */
export function finishTime(s: Timed, lastSetAt: Date | null, at: Date): Date {
  let end = at.getTime();
  const start = s.startedAt.getTime();
  const paused = s.pausedMs ?? 0;
  if (lastSetAt && end - lastSetAt.getTime() > IDLE_FINISH_MS) {
    const clipped = lastSetAt.getTime() + AFTER_LAST_SET_MS;
    // The pause lies before any set logged after it: a clipped end that leaves no time once the
    // pause comes off is an end before the pause, so the tap stands.
    if (clipped - start - paused > 0) end = clipped;
  } else if (!lastSetAt && !paused) end = Math.min(end, start + LATE_FINISH_MS);
  return new Date(Math.max(end, start));
}

/**
 * When a session in progress was last worked on, in ms, for "is it still going?": its newest set
 * plus the wrap-up minutes, else its start, and never before the last "Tập tiếp" (`resumedAt`).
 */
export const lastActiveAt = (
  startedAt: Date,
  lastSetAt: Date | null,
  resumedAt: number | null = null,
): number =>
  Math.max(
    lastSetAt ? lastSetAt.getTime() + AFTER_LAST_SET_MS : startedAt.getTime(),
    resumedAt ?? 0,
  );

/**
 * Minutes a session took, start to `end`, less the time it sat finished before a reopen (a
 * morning session reopened at night is not "736 phút"). Never negative, never over one sitting
 * (LATE_FINISH_MS): `end` alone cannot tell a set logged into yesterday's session, or a reopen left
 * open overnight, from training (they read "1560 phút"), and every screen's minutes come from here.
 */
export const sessionMinutes = (s: Timed, end: Date): number =>
  Math.round(
    Math.max(
      0,
      Math.min(end.getTime() - s.startedAt.getTime() - (s.pausedMs ?? 0), LATE_FINISH_MS),
    ) / 60_000,
  );

/**
 * Whether a done or abandoned session shows on Hôm nay at `now`: one started today, and one started
 * yesterday that ran past midnight in one sitting, until 6 hours after it ended (the 23:30–00:45 one
 * at 00:50, not at 07:00). One left open overnight and ended today is yesterday's: today's session
 * is offered at once.
 */
export function showsToday(s: SessionTimes, now: Date): boolean {
  const today = localDate(now);
  const end = s.finishedAt;
  return (
    localDate(s.startedAt) === today ||
    (localDate(s.startedAt) === addDays(today, -1) &&
      !!end &&
      localDate(end) === today &&
      end.getTime() - s.startedAt.getTime() - (s.pausedMs ?? 0) <= LATE_FINISH_MS &&
      now.getTime() - end.getTime() <= LATE_FINISH_MS)
  );
}

// Offline outbox ops shared by the web client and POST /api/sync. Unknown keys (e.g. itemKey on a
// set log) are stripped. Bounds match the set_logs / sessions / sport_sessions / food_log_items
// CHECKs.

const templateKey = z.enum(["fb2", "fb3", "ul4", "ulppl5"]);

// ruleId stays a plain string: a plan cached by an older build may carry a rule this build no
// longer knows, and rejecting it would dead-letter that whole workout (explain() shows a generic card).
const reason = z.object({
  ruleId: z.string().min(1),
  params: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
});

/** The full PlannedSession shape, so the server never stores a plan it cannot read back. */
export const plannedSessionShape = z.object({
  templateKey,
  slotKey: z.string().min(1),
  nameVi: z.string(),
  exercises: z.array(
    z.object({
      itemKey: z.string().min(1),
      exerciseId: z.string().min(1),
      role: z.enum(["plyo", "main", "secondary", "accessory"]),
      sets: z.array(
        z.object({
          targetReps: z.tuple([z.int().min(0), z.int().min(0)]),
          targetRir: z.int().min(0).nullable(),
          // min(0), not gt(0): a rounded-down cut can plan 0 kg, and that must not block a start.
          loadKg: z.number().min(0).nullable(),
          lastReps: z.int().min(0).max(100).optional(),
        }),
      ),
      restSec: z.number().min(0),
      substitutes: z.array(z.string()),
      reasons: z.array(reason),
    }),
  ),
  estimatedMinutes: z.number().min(0),
  deload: z.boolean(),
  reasons: z.array(reason),
});

/** Type guard over the shape; keeps the domain type (zod would widen ruleId to string). */
export const isPlannedSession = (v: unknown): v is PlannedSession =>
  plannedSessionShape.safeParse(v).success;

const sessionStart = z.object({
  op: z.literal("session.start"),
  id: z.uuid(),
  slotKey: z.string().min(1),
  templateKey,
  // custom, not the shape itself: parsing through it would strip unknown keys from the stored plan.
  plan: z.custom<PlannedSession>(isPlannedSession),
  startedAt: z.iso.datetime(),
});

export const setLogShape = z.object({
  op: z.literal("set.log"),
  id: z.uuid(),
  sessionId: z.uuid(),
  exerciseId: z.string().min(1),
  setIndex: z.int().min(0),
  // min 0.01, not gt(0): set_logs.load_kg keeps 2 decimals, so 0.001 would be stored as 0 kg.
  loadKg: z.number().min(0.01).max(500).nullable(),
  reps: z.int().min(0).max(100),
  rir: z.int().min(0).max(10).nullable(),
  pain: z.int().min(0).max(10).nullable(),
  // Optional: ops an older client queued before the question existed still sync.
  painKind: z.enum(["acute", "chronic"]).nullish(),
  painSite: z.enum(PAIN_SITES).nullish(),
  isWarmup: z.boolean(),
  completedAt: z.iso.datetime(),
  swappedFrom: z.string().nullable(),
});

const sessionFinish = z.object({
  op: z.literal("session.finish"),
  id: z.uuid(),
  finishedAt: z.iso.datetime(),
  srpe: z.int().min(1).max(10),
  feeling: z.enum(["light", "ok", "hard"]).nullable(),
  jointPain: z.boolean().nullable(),
});

// "user" is "Huỷ buổi": with nothing logged the server drops the session (it never happened).
const sessionAbandon = z.object({
  op: z.literal("session.abandon"),
  id: z.uuid(),
  at: z.iso.datetime(),
  reason: z.enum(["emergency", "user"]),
});

export const sportLogShape = z.object({
  op: z.literal("sport.log"),
  id: z.uuid(),
  kind: z.enum(["football", "badminton", "run", "other"]),
  startedAt: z.iso.datetime(),
  durationMin: z.int().min(1).max(600),
  srpe: z.int().min(1).max(10),
  outdoor: z.boolean(),
});

// Hard delete, as set.delete: the outbox sends in order, so a retried log comes before its delete.
const sportDelete = z.object({ op: z.literal("sport.delete"), id: z.uuid() });

// Grams fit food_log_items' numeric(5,1); kcal fits its check (1,400 kcal × L 1.4 × 10 = 19,600).
const grams = z.number().min(0).max(9999);
/** Bounds of a custom line's totals (typed in, or an AI estimate × servings). */
export const CUSTOM_MAX = { kcal: 3000, grams: 300 } as const;

const foodLog = z
  .object({
    op: z.literal("food.log"),
    id: z.uuid(),
    loggedAt: z.iso.datetime(),
    // Sent rather than taken from the server clock: an op replayed after a night offline must
    // still land on the day it was eaten.
    day: z.iso.date(),
    foodId: z.string().min(1).nullable(),
    name: z.string().normalize("NFC").trim().min(1).max(60),
    size: z.enum(FOOD_SIZES).nullable(),
    quantity: z.number().min(FOOD_QTY.min).max(FOOD_QTY.max).multipleOf(FOOD_QTY.step),
    kcal: z.int().min(0).max(20000),
    proteinG: grams,
    fatG: grams.nullish(),
    carbG: grams.nullish(),
    // A custom line that is an AI estimate. Optional: ops queued before it existed have none. The
    // server ignores it for a store dish (the store says).
    estimate: z.boolean().optional(),
    // An edit: this line takes the place of that one. The server removes the old line in the same
    // transaction, and only once the new one is in, so an edit never loses the meal.
    replaces: z.uuid().optional(),
  })
  .refine((o) => o.replaces !== o.id, { message: "a line cannot replace itself" })
  .refine((o) => o.day === localDate(new Date(o.loggedAt)), {
    message: "day is not the Vietnam day of loggedAt",
  })
  // A store dish needs a size (the server recomputes its numbers); a custom entry has none and
  // carries its line total as typed.
  .refine(
    (o) =>
      o.foodId === null
        ? o.size === null &&
          o.kcal <= CUSTOM_MAX.kcal &&
          [o.proteinG, o.fatG ?? 0, o.carbG ?? 0].every((g) => g <= CUSTOM_MAX.grams)
        : o.size !== null,
    { message: "size or numbers do not fit the entry kind" },
  );

// A logged set's numbers changed after the fact. `id` is the op's own (two edits of one set must
// not share it: the outbox matches rejections by id and op); `setId` is the set_logs row.
const setEdit = z.object({
  op: z.literal("set.edit"),
  id: z.uuid(),
  setId: z.uuid(),
  loadKg: setLogShape.shape.loadKg,
  reps: setLogShape.shape.reps,
  rir: setLogShape.shape.rir,
  // When the change was made: the server bounds it to the week after the session (setsEditableOn).
  at: z.iso.datetime(),
});

// Hard delete; undo sends the same set.log again, which the outbox keeps in order.
const setDelete = z.object({
  op: z.literal("set.delete"),
  id: z.uuid(),
  setId: z.uuid(),
  at: z.iso.datetime(),
});

// "Đã hết đau" or a mistaken tap: the pain reports of this joint up to `at` stop counting.
const painClear = z.object({
  op: z.literal("pain.clear"),
  id: z.uuid(),
  site: z.enum(JOINTS),
  at: z.iso.datetime(),
});

// A finished session back in progress, on its own local day only (an "end" tapped by mistake).
const sessionReopen = z.object({
  op: z.literal("session.reopen"),
  id: z.uuid(),
  at: z.iso.datetime(),
});

// "Tập tiếp" on a session left open for hours: the stop is paused time, not session time.
// `pausedMs` is the session's whole paused time after it (not a step), so a retry changes nothing.
const sessionResume = z.object({
  op: z.literal("session.resume"),
  id: z.uuid(),
  at: z.iso.datetime(),
  pausedMs: z.int().min(0),
});

// Soft delete: a replayed food.log must not bring a deleted line back.
const foodDelete = z.object({
  op: z.literal("food.delete"),
  id: z.uuid(),
  at: z.iso.datetime(),
});

// A weigh-in typed while the server could not be reached. `at` is when it was typed: the server
// files it on that Vietnam day and judges it as POST /api/weigh-ins does. It carries no "confirm":
// the far-off question comes from the server, so its answer is never queued.
const weighInLog = z.object({
  op: z.literal("weighin.log"),
  id: z.uuid(),
  kg: z.number().min(WEIGHT.minKg).max(WEIGHT.maxKg),
  at: z.iso.datetime(),
});

export const syncOpSchema = z.discriminatedUnion("op", [
  sessionStart,
  setLogShape,
  sessionFinish,
  sessionAbandon,
  sportLogShape,
  sportDelete,
  foodLog,
  foodDelete,
  setEdit,
  setDelete,
  sessionReopen,
  sessionResume,
  painClear,
  weighInLog,
]);

export type SyncOp = z.infer<typeof syncOpSchema>;

/** `op` is the raw string the client sent, so the outbox can match rejections by (id, op). */
export type SyncResult = {
  applied: number;
  duplicates: number;
  rejected: Array<{ id: string; op: string; error: "invalid" | "forbidden" | "unknown_session" }>;
};

/** GET /api/sports: one logged sport, for the list that can take it back. */
export type SportEntry = {
  id: string;
  kind: Extract<SyncOp, { op: "sport.log" }>["kind"];
  startedAt: string;
  durationMin: number;
};

/** Whether a sport of `durationMin` from `startedAt` (ms) shares any time with a logged one. */
export const sportOverlaps = (
  logged: readonly Pick<SportEntry, "startedAt" | "durationMin">[],
  startedAt: number,
  durationMin: number,
): boolean =>
  logged.some((s) => {
    const from = Date.parse(s.startedAt);
    return from < startedAt + durationMin * 60_000 && startedAt < from + s.durationMin * 60_000;
  });

/** GET /api/sessions/:id: one stored session as it is now, edits included. */
export type SessionDetail = {
  id: string;
  slotKey: string;
  templateKey: TemplateKey;
  status: "in_progress" | "done" | "abandoned";
  startedAt: string;
  finishedAt: string | null;
  /** Time it sat finished before a reopen, left out of its minutes (sessionMinutes). */
  pausedMs?: number;
  plan: PlannedSession;
  /** Working sets in the order they were done; pain-only reports are left out. */
  logs: Array<SetLog & { swappedFrom: string | null }>;
  /** Bests this session set, each with the best before it (a first time is not a record). */
  records: Array<PersonalBest & { previous: number }>;
  /** True while editableOn(session, server now): sets can be added and it can be reopened. */
  editable: boolean;
  /** True while setsEditableOn(session, server now): its logged sets can be edited or deleted. */
  setsEditable: boolean;
};

/** GET /api/sessions/today: the done and abandoned sessions showsToday keeps, oldest first. */
export type TodaySession = Pick<SessionDetail, "id" | "status" | "startedAt" | "finishedAt"> & {
  nameVi: string;
};
