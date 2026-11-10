import { foodById } from "@forge/content/foods";
import {
  type DbOrTx,
  foodLogItems,
  programs,
  sessions,
  setLogs,
  sportSessions,
  weighIns,
} from "@forge/db";
import {
  editableOn,
  finishTime,
  foodDayOk,
  localDate,
  localMidnight,
  nutrientsFor,
  type SyncOp,
  type SyncResult,
  setsEditableOn,
  syncOpSchema,
} from "@forge/engine";
import { and, desc, eq, isNull, lt, lte, max, ne, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { requireNotBlocked } from "../auth/screening-guard.ts";
import { readBody } from "../http/body.ts";
import { sqlState } from "../http/sql-state.ts";
import { flagDayOk, recordWeighIn } from "./nutrition.ts";

type Rejection = SyncResult["rejected"][number]["error"];
type Outcome = "applied" | "duplicate" | Rejection;

// Each op is parsed on its own so one broken op never turns the whole batch into a 422.
const syncBody = z.object({ ops: z.array(z.unknown()).min(1).max(100) });

// A session change may wait in the outbox for a week (phone offline, Mac asleep) and may run a few
// minutes ahead of the server clock. Food lines and sports use clientTime below.
const FOOD_MAX_AGE_MS = 7 * 86_400_000;
const FOOD_MAX_AHEAD_MS = 5 * 60_000;

/** A client time the outbox could really have queued: at most a week old, a few minutes ahead. */
const plausible = (at: Date, now: Date) =>
  at.getTime() >= now.getTime() - FOOD_MAX_AGE_MS &&
  at.getTime() <= now.getTime() + FOOD_MAX_AHEAD_MS;

// A phone whose clock was set by hand can run minutes ahead. Its "now" is still now: up to an hour
// ahead, a meal or a sport is taken at the server's now (and so on the server's day), never refused
// after the screen said "Đã thêm". Further ahead it is a time that has not come.
const CLAMP_AHEAD_MS = 60 * 60_000;

/** sessions.paused_ms is a 32-bit integer: about 24 days. */
const MAX_PAUSED_MS = 2_147_483_647;

/** A workout time: up to an hour ahead it is the server's now (CLAMP_AHEAD_MS); null further ahead. */
function notAhead(at: Date, now: Date): Date | null {
  if (at.getTime() > now.getTime() + CLAMP_AHEAD_MS) return null;
  return at > now ? now : at;
}

/**
 * When a food line or a sport counts: `at`, or the server's now for a time up to an hour ahead;
 * null for a time further ahead or on a day older than FOOD_DAYS_BACK (the outbox keeps a week,
 * and Bữa ăn can still open that day to fix it).
 */
function clientTime(at: Date, now: Date): Date | null {
  if (at.getTime() > now.getTime() + CLAMP_AHEAD_MS) return null;
  const t = at > now ? now : at;
  return foodDayOk(localDate(t), localDate(now)) ? t : null;
}

/** Raw `id` / `op` of what the client sent, so its outbox can match the rejection. */
function rawKey(raw: unknown, key: "id" | "op"): string {
  const value =
    typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>)[key] : "";
  return typeof value === "string" ? value : "";
}

/** For ops that point at a session: who owns it, if the server has it, and its state. */
async function sessionAccess(tx: DbOrTx, id: string, userId: string) {
  const [row] = await tx
    .select({
      userId: sessions.userId,
      status: sessions.status,
      startedAt: sessions.startedAt,
      finishedAt: sessions.finishedAt,
      pausedMs: sessions.pausedMs,
    })
    .from(sessions)
    .where(eq(sessions.id, id));
  if (!row) return "unknown_session" as const;
  return row.userId === userId ? row : ("forbidden" as const);
}

type SessionRow = Exclude<Awaited<ReturnType<typeof sessionAccess>>, string>;

/**
 * Whether a change made at `at` may touch the session: while it is in progress at any time that has
 * come (a queued set may land days later; a phone clock set a year ahead may not), otherwise only on
 * the days `rule` allows and at a time the outbox could really have queued. Late sets and a reopen
 * keep to the session's own local day; edits and deletes of its logged sets have the week after it
 * (setAccess).
 */
const mayChange = (s: SessionRow, at: Date, now: Date, rule = editableOn) =>
  (s.status === "in_progress" && notAhead(at, now) !== null) || (plausible(at, now) && rule(s, at));

/**
 * When the session's newest working set was logged (the web's `logs`, so both decide finishTime
 * alike: a pain report sent with "Kết thúc" carries the tap's time), or its newest row of any kind
 * with `anyRow`; null with none.
 */
async function lastSetAt(tx: DbOrTx, sessionId: string, anyRow = false): Promise<Date | null> {
  const [row] = await tx
    .select({ at: max(setLogs.completedAt) })
    .from(setLogs)
    .where(
      anyRow
        ? eq(setLogs.sessionId, sessionId)
        : and(eq(setLogs.sessionId, sessionId), eq(setLogs.isWarmup, false)),
    );
  return row?.at ?? null;
}

/**
 * Sessions of this user still in progress from a day before `startedAt`: their phone copy is gone
 * (another device, the app's storage wiped), or a new one could not start. They end where their
 * last set did: one with nothing logged never happened (as "Huỷ buổi"), a reopened one is done
 * again, any other is abandoned. Its sets then count for the records and the next loads.
 * ponytail: one left open on the same day stays until its own phone ends it.
 */
async function closeStale(tx: DbOrTx, userId: string, id: string, startedAt: Date) {
  const stale = await tx
    .select({ id: sessions.id, startedAt: sessions.startedAt, pausedMs: sessions.pausedMs })
    .from(sessions)
    .where(
      and(
        eq(sessions.userId, userId),
        eq(sessions.status, "in_progress"),
        ne(sessions.id, id),
        lt(sessions.startedAt, localMidnight(localDate(startedAt))),
      ),
    );
  for (const s of stale) {
    const last = await lastSetAt(tx, s.id, true);
    if (!last) await tx.delete(sessions).where(eq(sessions.id, s.id));
    else
      await tx
        .update(sessions)
        .set({
          status: s.pausedMs > 0 ? "done" : "abandoned",
          finishedAt: last,
          // Ended at its last set, the time it sat finished may all lie after that: the reopen
          // logged nothing, so none of it comes off the session's minutes.
          pausedMs: last.getTime() - s.startedAt.getTime() > s.pausedMs ? s.pausedMs : 0,
        })
        .where(eq(sessions.id, s.id));
  }
}

/** The set row behind set.edit / set.delete, with its session, checked for owner and day. */
async function setAccess(tx: DbOrTx, setId: string, userId: string, at: Date, now: Date) {
  const [row] = await tx
    .select({ sessionId: setLogs.sessionId })
    .from(setLogs)
    .where(eq(setLogs.id, setId));
  if (!row) return null;
  const s = await sessionAccess(tx, row.sessionId, userId);
  if (typeof s === "string") return s === "forbidden" ? s : "invalid";
  return mayChange(s, at, now, setsEditableOn) ? "ok" : "invalid";
}

async function apply(tx: DbOrTx, userId: string, op: SyncOp, now: Date): Promise<Outcome> {
  switch (op.op) {
    case "session.start": {
      const [program] = await tx
        .select({ id: programs.id })
        .from(programs)
        .where(and(eq(programs.userId, userId), eq(programs.active, true)))
        .orderBy(desc(programs.startedAt))
        .limit(1);
      if (!program) return "invalid";
      const startedAt = notAhead(new Date(op.startedAt), now);
      // Before 1970 no phone's clock can read. Year 1 has no Vietnam day to close stale sessions by
      // (a throw that failed the whole batch, so the outbox retried it for ever) and reads back as
      // 2001. Any later past stays: a queued session lands in its own week and harms nothing.
      if (!startedAt || startedAt.getTime() < 0) return "invalid";
      // plan.deload comes from the client; only a plan carrying a deload reason counts as a deload here.
      const deload = op.plan.reasons.some(
        (r) => r.ruleId === "deload.scheduled" || r.ruleId === "deload.reactive",
      );
      const inserted = await tx
        .insert(sessions)
        .values({
          id: op.id,
          userId,
          programId: program.id,
          templateKey: op.templateKey,
          slotKey: op.slotKey,
          status: "in_progress",
          plan: op.plan,
          startedAt,
          deload,
        })
        .onConflictDoNothing({ target: sessions.id })
        .returning({ id: sessions.id });
      if (!inserted.length) return "duplicate";
      await closeStale(tx, userId, op.id, startedAt);
      return "applied";
    }
    case "set.log": {
      const access = await sessionAccess(tx, op.sessionId, userId);
      if (typeof access === "string") return access;
      const done = new Date(op.completedAt);
      // A set added to a finished session: same day rule as a reopen (editableOn); edits and
      // deletes have the week (setAccess). The undo of a delete is the deleted set again, so a set
      // of the session's own day also comes back while a delete could still go (setsEditableOn),
      // though past midnight that day began over a week ago. Never one dated ahead of the clock.
      // A retry of a set it already has stays a duplicate, however late it comes.
      const ok =
        mayChange(access, done, now) ||
        (editableOn(access, done) &&
          done.getTime() <= now.getTime() + FOOD_MAX_AHEAD_MS &&
          setsEditableOn(access, now));
      if (!ok) {
        const [had] = await tx
          .select({ id: setLogs.id })
          .from(setLogs)
          .where(eq(setLogs.id, op.id));
        return had ? "duplicate" : "invalid";
      }
      const { op: _, sessionId, completedAt: __, ...log } = op;
      // A few minutes ahead (a fast phone) is now: a set never counts, or flags pain, from the
      // future. Behind the start (a clock put back mid-workout) is the start: the set is real, so it
      // is kept, but it never reads as older than its session.
      const completedAt = new Date(
        Math.max(Math.min(done.getTime(), now.getTime()), access.startedAt.getTime()),
      );
      const inserted = await tx
        .insert(setLogs)
        .values({ ...log, userId, sessionId, completedAt })
        .onConflictDoNothing({ target: setLogs.id })
        .returning({ id: setLogs.id });
      return inserted.length ? "applied" : "duplicate";
    }
    case "set.edit": {
      const access = await setAccess(tx, op.setId, userId, new Date(op.at), now);
      if (access === null) return "invalid"; // the outbox sends in order: its set.log came first
      if (access !== "ok") return access;
      // Only the numbers: completedAt orders the logs the progression reads, so it stays.
      await tx
        .update(setLogs)
        .set({ loadKg: op.loadKg, reps: op.reps, rir: op.rir })
        .where(eq(setLogs.id, op.setId));
      return "applied";
    }
    case "set.delete": {
      const access = await setAccess(tx, op.setId, userId, new Date(op.at), now);
      // Gone already: a retried delete. Undo is the same set.log again, which inserts it back.
      if (access === null) return "duplicate";
      if (access !== "ok") return access;
      await tx.delete(setLogs).where(eq(setLogs.id, op.setId));
      return "applied";
    }
    case "pain.clear": {
      // Only reports made before the tap, so a late retry never wipes pain reported since.
      const cleared = await tx
        .update(setLogs)
        .set({ pain: null, painKind: null, painSite: null })
        .where(
          and(
            eq(setLogs.userId, userId),
            eq(setLogs.painSite, op.site),
            lte(setLogs.completedAt, new Date(op.at)),
          ),
        )
        .returning({ id: setLogs.id });
      return cleared.length ? "applied" : "duplicate";
    }
    case "session.reopen": {
      const access = await sessionAccess(tx, op.id, userId);
      if (typeof access === "string") return access;
      if (access.status === "in_progress") return "duplicate";
      const at = new Date(op.at);
      if (access.status !== "done" || !mayChange(access, at, now)) return "invalid";
      // Back to in progress: the week, the streak and the plan stop counting it until it is
      // finished again (with fresh answers). The time it sat finished is not session time.
      const end = access.finishedAt?.getTime() ?? now.getTime();
      const paused = Math.max(0, Math.min(at.getTime(), now.getTime()) - end);
      await tx
        .update(sessions)
        .set({
          status: "in_progress",
          finishedAt: null,
          pausedMs: access.pausedMs + paused,
          srpe: null,
          feeling: null,
          jointPain: null,
        })
        .where(eq(sessions.id, op.id));
      return "applied";
    }
    case "session.resume": {
      const access = await sessionAccess(tx, op.id, userId);
      if (typeof access === "string") return access;
      const at = notAhead(new Date(op.at), now);
      if (access.status !== "in_progress" || !at) return "invalid";
      // The phone sends the whole paused time, so a retry or an older op changes nothing. Never
      // more than the time since the start, nor than the column holds (a session left for weeks).
      const pausedMs = Math.min(
        op.pausedMs,
        Math.max(0, at.getTime() - access.startedAt.getTime()),
        MAX_PAUSED_MS,
      );
      if (pausedMs <= access.pausedMs) return "duplicate";
      await tx.update(sessions).set({ pausedMs }).where(eq(sessions.id, op.id));
      return "applied";
    }
    case "session.finish":
    case "session.abandon": {
      // "Huỷ buổi": a session started by mistake.
      const cancel = op.op === "session.abandon" && op.reason === "user";
      const access = await sessionAccess(tx, op.id, userId);
      // A cancel with nothing logged deletes the session (below), so its retry finds none.
      if (cancel && access === "unknown_session") return "duplicate";
      if (typeof access === "string") return access;
      if (cancel && access.status === "in_progress") {
        // Not a single row logged, not even a pain report: it never happened, so it leaves no trace
        // on Hôm nay, Tuần, the stats or the rotation. With any row it stays, as abandoned.
        const [logged] = await tx
          .select({ id: setLogs.id })
          .from(setLogs)
          .where(eq(setLogs.sessionId, op.id))
          .limit(1);
        if (!logged) {
          await tx.delete(sessions).where(eq(sessions.id, op.id));
          return "applied";
        }
      }
      // Never refused: they are the only ops that end the session. A phone clock ahead is now, one
      // behind the start is the start, and one left open overnight ends with its last set.
      const finishedAt = finishTime(
        access,
        await lastSetAt(tx, op.id),
        new Date(
          Math.min(Date.parse(op.op === "session.finish" ? op.finishedAt : op.at), now.getTime()),
        ),
      );
      const set =
        op.op === "session.finish"
          ? {
              status: "done" as const,
              finishedAt,
              srpe: op.srpe,
              feeling: op.feeling,
              jointPain: op.jointPain,
            }
          : { status: "abandoned" as const, finishedAt };
      // A done or abandoned session is final: repeating either op is a duplicate.
      const updated = await tx
        .update(sessions)
        .set(set)
        .where(and(eq(sessions.id, op.id), eq(sessions.status, "in_progress")))
        .returning({ id: sessions.id });
      return updated.length ? "applied" : "duplicate";
    }
    case "sport.log": {
      const { op: _, startedAt: sent, ...sport } = op;
      // A sport adds kcal to its day's target: never a day ahead, nor older than an outbox keeps it.
      const startedAt = clientTime(new Date(sent), now);
      if (!startedAt) return "invalid";
      // One body, one sport at a time: a second log of the same match would add its kcal again.
      // ponytail: no cap on a day's minutes; without overlaps a day holds 24 h plus the last match.
      const end = new Date(startedAt.getTime() + sport.durationMin * 60_000);
      const [clash] = await tx
        .select({ id: sportSessions.id })
        .from(sportSessions)
        .where(
          and(
            eq(sportSessions.userId, userId),
            ne(sportSessions.id, sport.id),
            lt(sportSessions.startedAt, end),
            // Text, not a Date: beside raw sql no column encodes it, and postgres-js throws on one.
            sql`${sportSessions.startedAt} + ${sportSessions.durationMin} * interval '1 minute' > ${startedAt.toISOString()}::timestamptz`,
          ),
        )
        .limit(1);
      if (clash) return "invalid";
      const inserted = await tx
        .insert(sportSessions)
        .values({ ...sport, userId, startedAt })
        .onConflictDoNothing({ target: sportSessions.id })
        .returning({ id: sportSessions.id });
      return inserted.length ? "applied" : "duplicate";
    }
    case "sport.delete": {
      const [row] = await tx
        .select({ userId: sportSessions.userId })
        .from(sportSessions)
        .where(eq(sportSessions.id, op.id));
      // Gone already: a retried delete.
      if (!row) return "duplicate";
      if (row.userId !== userId) return "forbidden";
      await tx.delete(sportSessions).where(eq(sportSessions.id, op.id));
      return "applied";
    }
    case "food.log": {
      // The schema already tied `day` to loggedAt; the server clock bounds how old a queued line
      // may be, and a fast phone's "now" becomes the server's, day included.
      const loggedAt = clientTime(new Date(op.loggedAt), now);
      if (!loggedAt) return "invalid";
      const day = localDate(loggedAt); // op.day, unless clamped across midnight
      let line: Pick<
        typeof foodLogItems.$inferInsert,
        "foodId" | "name" | "size" | "kcal" | "proteinG" | "fatG" | "carbG" | "estimate"
      >;
      if (op.foodId === null) {
        line = {
          foodId: null,
          name: op.name,
          size: null,
          kcal: op.kcal,
          proteinG: op.proteinG,
          fatG: op.fatG ?? null,
          carbG: op.carbG ?? null,
          estimate: op.estimate ?? false,
        };
      } else {
        // Store dishes: the client's name and numbers are ignored.
        const food = foodById(op.foodId);
        if (!food || !op.size) return "invalid";
        line = {
          foodId: food.id,
          name: food.nameVi,
          size: op.size,
          ...nutrientsFor(food, op.size, op.quantity),
          estimate: !food.verified,
        };
      }
      if (op.replaces) {
        const [old] = await tx
          .select({ userId: foodLogItems.userId })
          .from(foodLogItems)
          .where(eq(foodLogItems.id, op.replaces));
        if (old && old.userId !== userId) return "forbidden";
        // An edit takes the old line's place only while that line is live. Another edit of it (a
        // second device, a stale outbox) or a delete got there first: this one is dropped, so the
        // meal never counts twice. The guarded update is the gate: a concurrent flush waits on the
        // row and then finds it gone. The transaction keeps the old line if the insert fails. An
        // old line never synced (queued, then edited) is just absent.
        if (old) {
          const gone = await tx
            .update(foodLogItems)
            .set({ deletedAt: now })
            .where(
              and(
                eq(foodLogItems.id, op.replaces),
                eq(foodLogItems.userId, userId),
                isNull(foodLogItems.deletedAt),
              ),
            )
            .returning({ id: foodLogItems.id });
          if (gone.length === 0) return "duplicate";
        }
      }
      const inserted = await tx
        .insert(foodLogItems)
        .values({ id: op.id, userId, day, loggedAt, quantity: op.quantity, ...line })
        .onConflictDoNothing({ target: foodLogItems.id })
        .returning({ id: foodLogItems.id });
      return inserted.length ? "applied" : "duplicate";
    }
    case "food.delete": {
      const [row] = await tx
        .select({ userId: foodLogItems.userId })
        .from(foodLogItems)
        .where(eq(foodLogItems.id, op.id));
      // The outbox sends in order, so a log always comes before its delete.
      if (!row) return "invalid";
      if (row.userId !== userId) return "forbidden";
      const deleted = await tx
        .update(foodLogItems)
        // Server clock: the client's `at` is unbounded and only the IS NULL check reads it.
        .set({ deletedAt: now })
        .where(and(eq(foodLogItems.id, op.id), isNull(foodLogItems.deletedAt)))
        .returning({ id: foodLogItems.id });
      return deleted.length ? "applied" : "duplicate";
    }
    case "weighin.log": {
      // Typed when the server could not be reached. A fast phone's "now" is the server's, as for
      // a meal; its day must be one whose weigh-in the sheet can still delete.
      const at = notAhead(new Date(op.at), now);
      if (!at || !flagDayOk(localDate(at), localDate(now))) return "invalid";
      // One weigh-in a day, the number typed last: the day's stored one was typed at this time (a
      // retry of this op) or after it (saved since, or its far-off question answered), so it stays.
      const [held] = await tx
        .select({ typedAt: weighIns.createdAt })
        .from(weighIns)
        .where(and(eq(weighIns.userId, userId), eq(weighIns.day, localDate(at))));
      if (held && held.typedAt >= at) return "duplicate";
      // The online save itself judges and stores it; without a profile it has nothing to judge by.
      return (await recordWeighIn(tx, userId, at, { kg: op.kg })) ? "applied" : "invalid";
    }
  }
}

export function syncRoutes(deps: AppDeps) {
  const { db } = deps;
  return new Hono<AuthVars>().post(
    "/sync",
    requireUser(deps),
    requireNotBlocked(deps),
    async (c) => {
      const body = await readBody(c, syncBody);
      if (!body.ok) return body.response;
      const userId = c.var.user.id;
      const at = deps.now();
      const result: SyncResult = { applied: 0, duplicates: 0, rejected: [] };
      let failure: unknown;
      // In the order sent, one transaction per op, so a set can follow its session.start.
      for (const raw of body.data.ops) {
        const parsed = syncOpSchema.safeParse(raw);
        let outcome: Outcome = "invalid";
        if (parsed.success) {
          try {
            outcome = await db.transaction((tx) => apply(tx, userId, parsed.data, at));
          } catch (err) {
            // Only bad data rejects the op. Anything else (lost connection, timeout, a bug) ends in
            // a 5xx, so the outbox keeps the whole batch and retries it; what already landed comes
            // back a duplicate. A database that answers runs the rest first: one op that always
            // throws must not hold back the meals and sets behind it.
            if (!/^2[23]/.test(sqlState(err) ?? "")) {
              console.error(`sync: ${parsed.data.op} ${parsed.data.id} threw`);
              failure ??= err;
              const up = await db.execute(sql`select 1`).then(
                () => true,
                () => false,
              );
              if (!up) throw err;
              continue;
            }
          }
        }
        if (outcome === "applied") result.applied++;
        else if (outcome === "duplicate") result.duplicates++;
        else result.rejected.push({ id: rawKey(raw, "id"), op: rawKey(raw, "op"), error: outcome });
      }
      if (failure) throw failure;
      return c.json(result);
    },
  );
}
