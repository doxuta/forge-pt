import { exerciseById } from "@forge/content";
import { profiles, programs, sessions, setLogs } from "@forge/db";
import { bestsFrom, type SetLog, TEMPLATES, weekStreak } from "@forge/engine";
import { and, desc, eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";

export function progressRoutes(deps: AppDeps) {
  const { db, now } = deps;
  return new Hono<AuthVars>()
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
    .get("/stats", requireUser(deps), async (c) => {
      const userId = c.var.user.id;
      const [[profile], [program], done] = await Promise.all([
        db
          .select({ daysPerWeek: profiles.daysPerWeek })
          .from(profiles)
          .where(eq(profiles.userId, userId)),
        db
          .select({ templateKey: programs.templateKey })
          .from(programs)
          .where(and(eq(programs.userId, userId), eq(programs.active, true)))
          .orderBy(desc(programs.startedAt))
          .limit(1),
        db
          .select({ startedAt: sessions.startedAt })
          .from(sessions)
          .where(and(eq(sessions.userId, userId), eq(sessions.status, "done"))),
      ]);
      if (!profile) throw new HTTPException(409, { message: "Cần điền hồ sơ trước" });
      // A program has no days column: its template has one slot per training day.
      const daysPerWeek = program
        ? TEMPLATES[program.templateKey].slots.length
        : profile.daysPerWeek;
      return c.json(
        weekStreak(
          done.map((s) => s.startedAt),
          daysPerWeek,
          now(),
        ),
      );
    });
}
