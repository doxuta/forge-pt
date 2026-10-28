import { type DbOrTx, programs, sessions, setLogs, sportSessions } from "@forge/db";
import { type SyncOp, type SyncResult, syncOpSchema } from "@forge/engine";
import { and, desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { requireNotBlocked } from "../auth/screening-guard.ts";
import { readBody } from "../http/body.ts";

type Rejection = SyncResult["rejected"][number]["error"];
type Outcome = "applied" | "duplicate" | Rejection;

// Each op is parsed on its own so one broken op never turns the whole batch into a 422.
const syncBody = z.object({ ops: z.array(z.unknown()).min(1).max(100) });

/** True for Postgres data errors (SQLSTATE class 22/23), looking through drizzle's `cause`. */
function isDataError(err: unknown): boolean {
  for (let e = err; e instanceof Object; e = (e as { cause?: unknown }).cause) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === "string" && /^2[23]/.test(code)) return true;
  }
  return false;
}

/** Raw `id` / `op` of what the client sent, so its outbox can match the rejection. */
function rawKey(raw: unknown, key: "id" | "op"): string {
  const value =
    typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>)[key] : "";
  return typeof value === "string" ? value : "";
}

/** For ops that point at a session: who owns it, if the server has it. */
async function sessionAccess(tx: DbOrTx, id: string, userId: string) {
  const [row] = await tx
    .select({ userId: sessions.userId })
    .from(sessions)
    .where(eq(sessions.id, id));
  if (!row) return "unknown_session";
  return row.userId === userId ? "ok" : "forbidden";
}

async function apply(tx: DbOrTx, userId: string, op: SyncOp): Promise<Outcome> {
  switch (op.op) {
    case "session.start": {
      const [program] = await tx
        .select({ id: programs.id })
        .from(programs)
        .where(and(eq(programs.userId, userId), eq(programs.active, true)))
        .orderBy(desc(programs.startedAt))
        .limit(1);
      if (!program) return "invalid";
      // plan.deload is also true for a red-readiness session; only real deloads count here.
      // The schema checks only that reasons is an array, so an element may be null: `?.` keeps
      // that from throwing a 500 that would make this op a poison op in the outbox.
      const deload = op.plan.reasons.some(
        (r) => r?.ruleId === "deload.scheduled" || r?.ruleId === "deload.reactive",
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
          startedAt: new Date(op.startedAt),
          deload,
        })
        .onConflictDoNothing({ target: sessions.id })
        .returning({ id: sessions.id });
      return inserted.length ? "applied" : "duplicate";
    }
    case "set.log": {
      const access = await sessionAccess(tx, op.sessionId, userId);
      if (access !== "ok") return access;
      const { op: _, sessionId, completedAt, ...log } = op;
      const inserted = await tx
        .insert(setLogs)
        .values({ ...log, userId, sessionId, completedAt: new Date(completedAt) })
        .onConflictDoNothing({ target: setLogs.id })
        .returning({ id: setLogs.id });
      return inserted.length ? "applied" : "duplicate";
    }
    case "session.finish":
    case "session.abandon": {
      const access = await sessionAccess(tx, op.id, userId);
      if (access !== "ok") return access;
      const set =
        op.op === "session.finish"
          ? {
              status: "done" as const,
              finishedAt: new Date(op.finishedAt),
              srpe: op.srpe,
              feeling: op.feeling,
              jointPain: op.jointPain,
            }
          : { status: "abandoned" as const, finishedAt: new Date(op.at) };
      // A done or abandoned session is final: repeating either op is a duplicate.
      const updated = await tx
        .update(sessions)
        .set(set)
        .where(and(eq(sessions.id, op.id), eq(sessions.status, "in_progress")))
        .returning({ id: sessions.id });
      return updated.length ? "applied" : "duplicate";
    }
    case "sport.log": {
      const { op: _, startedAt, ...sport } = op;
      const inserted = await tx
        .insert(sportSessions)
        .values({ ...sport, userId, startedAt: new Date(startedAt) })
        .onConflictDoNothing({ target: sportSessions.id })
        .returning({ id: sportSessions.id });
      return inserted.length ? "applied" : "duplicate";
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
      const result: SyncResult = { applied: 0, duplicates: 0, rejected: [] };
      // In the order sent, one transaction per op, so a set can follow its session.start.
      for (const raw of body.data.ops) {
        const parsed = syncOpSchema.safeParse(raw);
        let outcome: Outcome = "invalid";
        if (parsed.success) {
          try {
            outcome = await db.transaction((tx) => apply(tx, userId, parsed.data));
          } catch (err) {
            // Only bad data rejects the op. Anything else (lost connection, timeout) becomes a 5xx,
            // so the outbox keeps the op and retries it.
            if (!isDataError(err)) throw err;
          }
        }
        if (outcome === "applied") result.applied++;
        else if (outcome === "duplicate") result.duplicates++;
        else result.rejected.push({ id: rawKey(raw, "id"), op: rawKey(raw, "op"), error: outcome });
      }
      return c.json(result);
    },
  );
}
