import { type Db, dayFlags, programs, sessions } from "@forge/db";
import {
  addDays,
  type HabitStatus,
  habitStatus,
  localDate,
  localMidnight,
  TEMPLATES,
} from "@forge/engine";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";

// habitStatus looks back at most 14 days, plus the earlier days of that day's week.
const SESSION_WINDOW_DAYS = 21;

/** The never-miss-twice state of the active program; null without one. */
export async function loadHabit(db: Db, userId: string, now: Date): Promise<HabitStatus | null> {
  const today = localDate(now);
  const [[program], rows, flags] = await Promise.all([
    db
      .select({ templateKey: programs.templateKey, startedAt: programs.startedAt })
      .from(programs)
      .where(and(eq(programs.userId, userId), eq(programs.active, true)))
      .orderBy(desc(programs.startedAt))
      .limit(1),
    db
      .select({
        status: sessions.status,
        startedAt: sessions.startedAt,
        // Table names spelled out: a one-table select renders its columns bare, and a bare "id"
        // inside the subquery would be set_logs' own.
        hasSet: sql<boolean>`exists (select 1 from "set_logs" where "set_logs"."session_id" = "sessions"."id")`,
      })
      .from(sessions)
      .where(
        and(
          eq(sessions.userId, userId),
          inArray(sessions.status, ["done", "in_progress"]),
          gte(sessions.startedAt, localMidnight(addDays(today, -SESSION_WINDOW_DAYS))),
        ),
      ),
    db
      .select({ day: dayFlags.day })
      .from(dayFlags)
      .where(
        and(eq(dayFlags.userId, userId), gte(dayFlags.day, addDays(today, -SESSION_WINDOW_DAYS))),
      ),
  ]);
  if (!program) return null;
  // A session in progress today already counts as training today. One still open from an earlier
  // day counts for that day once a set was logged in it: it was trained, only never closed, and
  // must not read as a missed day to the reminder (audit 2026-11-11, finding 11).
  const trainedDays = rows
    .map((s) => ({ ...s, day: localDate(s.startedAt) }))
    .filter((s) => s.status === "done" || s.day === today || s.hasSet)
    .map((s) => s.day);
  return habitStatus({
    trainedDays,
    excusedDays: flags.map((f) => f.day),
    // A program has no days column: its template has one slot per training day.
    daysPerWeek: TEMPLATES[program.templateKey].slots.length,
    today,
    // The day a program starts (or is changed in settings) is never a miss.
    since: addDays(localDate(program.startedAt), 1),
  });
}
