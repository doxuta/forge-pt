import { exerciseById } from "@forge/content";
import { sessions, setLogs } from "@forge/db";
import {
  bestOf,
  buildSession,
  editableOn,
  isNewRecord,
  isPlannedSession,
  localDate,
  localMidnight,
  type SessionDetail,
  type SetLog,
  setsEditableOn,
  showsToday,
  type TodaySession,
} from "@forge/engine";
import { and, asc, eq, gte, inArray, lt, ne, or } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { requireNotBlocked } from "../auth/screening-guard.ts";
import { loadEngineInputs } from "../training/assemble.ts";
import { chosenSlot, withLastReps } from "../training/choice.ts";

// `undefined` (no ?minutes=) falls back to profile.minutesPerSession.
const minutesQuery = z.coerce.number().int().min(15).max(240).optional();
// ?easy=1: "Tập nhẹ hơn", the lighter plan the lifter chose (readiness.easy).
const easyQuery = z.literal("1").optional();
const sessionId = z.uuid();

type LogRow = typeof setLogs.$inferSelect;
const toLog = (r: LogRow): SetLog & { swappedFrom: string | null } => ({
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
});

/** Today's done and abandoned sessions, oldest first: started today, or (past midnight) finished today, as showsToday decides. */
export async function todaySessions(
  db: AppDeps["db"],
  userId: string,
  at: Date,
): Promise<TodaySession[]> {
  const midnight = localMidnight(localDate(at));
  const rows = await db
    .select()
    .from(sessions)
    .where(
      and(
        eq(sessions.userId, userId),
        ne(sessions.status, "in_progress"),
        or(gte(sessions.startedAt, midnight), gte(sessions.finishedAt, midnight)),
      ),
    )
    .orderBy(asc(sessions.startedAt));
  return rows
    .filter((s) => showsToday(s, at))
    .map((s) => ({
      id: s.id,
      nameVi: isPlannedSession(s.plan) ? s.plan.nameVi : "",
      status: s.status,
      startedAt: s.startedAt.toISOString(),
      finishedAt: s.finishedAt?.toISOString() ?? null,
    }));
}

export function sessionRoutes(deps: AppDeps) {
  const { db, now } = deps;
  return (
    new Hono<AuthVars>()
      .get("/sessions/next", requireUser(deps), requireNotBlocked(deps), async (c) => {
        const minutes = minutesQuery.safeParse(c.req.query("minutes"));
        if (!minutes.success)
          return c.json({ error: "invalid", message: "Số phút phải từ 15 đến 240" }, 422);
        const easy = easyQuery.safeParse(c.req.query("easy"));
        if (!easy.success) return c.json({ error: "invalid", message: "easy chỉ nhận 1" }, 422);
        const {
          next,
          input,
          readiness,
          moderateLifted,
          sessions: all,
        } = await loadEngineInputs(db, c.var.user.id, now(), minutes.data);
        // ?slot=: the session picked on Tuần này, or the one after a skipped session (?from=).
        const slotKey = chosenSlot(
          input.templateKey,
          next.slotKey,
          c.req.query("slot"),
          c.req.query("from"),
        );
        if (slotKey === null)
          return c.json({ error: "invalid", message: "Giáo án không có buổi này" }, 422);
        const plan = withLastReps(
          buildSession({ ...input, slotKey, easy: easy.data === "1" }),
          input.lastPerformance,
        );
        // The queue's own reasons (a lower day moved after sport) explain the offered slot only.
        // One the plan already says itself (a full-body session with its legs left out) is not
        // said twice.
        const said = new Set(plan.reasons.map((r) => JSON.stringify(r)));
        const reasons = (slotKey === next.slotKey ? next.reasons : []).filter(
          (r) => !said.has(JSON.stringify(r)),
        );
        // Left open, here or on a phone whose copy is gone: the card resumes it instead of
        // starting a second one.
        const open = all.findLast((s) => s.status === "in_progress");
        return c.json({
          slotKey,
          offered: next.slotKey,
          plan: { ...plan, reasons: [...reasons, ...plan.reasons] },
          readiness,
          moderateLifted,
          ...(open && {
            open: {
              id: open.id,
              nameVi: open.plan.nameVi,
              startedAt: open.startedAt.toISOString(),
            },
          }),
        });
      })
      // Today's finished sessions, for "Hôm nay đã tập" on a phone that has no local copy: started
      // today, or (past midnight) finished today, as showsToday decides.
      .get("/sessions/today", requireUser(deps), async (c) =>
        c.json(await todaySessions(db, c.var.user.id, now())),
      )
      .get("/sessions/:id", requireUser(deps), async (c) => {
        const id = sessionId.safeParse(c.req.param("id"));
        if (!id.success) return c.json({ error: "not_found" }, 404);
        const userId = c.var.user.id;
        const [s] = await db
          .select()
          .from(sessions)
          .where(and(eq(sessions.id, id.data), eq(sessions.userId, userId)));
        if (!s || !isPlannedSession(s.plan)) return c.json({ error: "not_found" }, 404);
        const logs = (
          await db
            .select()
            .from(setLogs)
            .where(and(eq(setLogs.sessionId, s.id), eq(setLogs.isWarmup, false)))
            .orderBy(asc(setLogs.completedAt), asc(setLogs.setIndex))
        ).map(toLog);

        // A record is a best of this session above every earlier done or abandoned session's,
        // recomputed from the rows each time, so an edit moves it.
        const ids = [...new Set(logs.map((l) => l.exerciseId))];
        const earlier = ids.length
          ? (
              await db
                .select({ log: setLogs })
                .from(setLogs)
                .innerJoin(sessions, eq(sessions.id, setLogs.sessionId))
                .where(
                  and(
                    eq(setLogs.userId, userId),
                    eq(sessions.userId, userId),
                    inArray(sessions.status, ["done", "abandoned"]),
                    lt(sessions.startedAt, s.startedAt),
                    inArray(setLogs.exerciseId, ids),
                    eq(setLogs.isWarmup, false),
                  ),
                )
            ).map(({ log }) => toLog(log))
          : [];
        const records = ids.flatMap((exId) => {
          const ex = exerciseById(exId);
          if (!ex) return [];
          const best = bestOf(
            ex,
            logs.filter((l) => l.exerciseId === exId),
          );
          const prev = bestOf(
            ex,
            earlier.filter((l) => l.exerciseId === exId),
          );
          return best && prev && isNewRecord(prev, best) ? [{ ...best, previous: prev.value }] : [];
        });

        const detail: SessionDetail = {
          id: s.id,
          slotKey: s.slotKey,
          templateKey: s.templateKey,
          status: s.status,
          startedAt: s.startedAt.toISOString(),
          finishedAt: s.finishedAt?.toISOString() ?? null,
          pausedMs: s.pausedMs,
          plan: s.plan,
          logs,
          records,
          editable: s.status === "in_progress" || editableOn(s, now()),
          setsEditable: s.status === "in_progress" || setsEditableOn(s, now()),
        };
        return c.json(detail);
      })
  );
}
