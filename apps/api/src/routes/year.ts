import { dayMarks, foodLogItems, sessions, sleepLogs, weighIns } from "@forge/db";
import {
  addDays,
  localDate,
  localMidnight,
  YEAR_WEEKS,
  type YearView,
  yearView,
} from "@forge/engine";
import { and, eq, gte, isNull } from "drizzle-orm";
import { Hono } from "hono";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { requireNotBlocked } from "../auth/screening-guard.ts";

/**
 * Tiến độ's year grid: for each day back to a year ago, which of weighing, eating, sleeping and
 * training has something on it. A day he marked "ăn đủ" or "ngủ đủ" counts here as it does on the
 * calendar's rings: this is a picture of days kept, not a reading of intake.
 */
export function yearRoutes(deps: AppDeps) {
  const { db, now } = deps;
  return new Hono<AuthVars>().get(
    "/progress/year",
    requireUser(deps),
    requireNotBlocked(deps),
    async (c) => {
      const userId = c.var.user.id;
      const today = localDate(now());
      const since = addDays(today, -7 * YEAR_WEEKS);
      const [weighed, ate, slept, marks, trained] = await Promise.all([
        db
          .select({ day: weighIns.day })
          .from(weighIns)
          .where(and(eq(weighIns.userId, userId), gte(weighIns.day, since))),
        db
          .selectDistinct({ day: foodLogItems.day })
          .from(foodLogItems)
          .where(
            and(
              eq(foodLogItems.userId, userId),
              isNull(foodLogItems.deletedAt),
              gte(foodLogItems.day, since),
            ),
          ),
        db
          .select({ day: sleepLogs.day })
          .from(sleepLogs)
          .where(and(eq(sleepLogs.userId, userId), gte(sleepLogs.day, since))),
        db
          .select({ day: dayMarks.day, food: dayMarks.food, sleep: dayMarks.sleep })
          .from(dayMarks)
          .where(and(eq(dayMarks.userId, userId), gte(dayMarks.day, since))),
        db
          .select({ startedAt: sessions.startedAt })
          .from(sessions)
          .where(
            and(
              eq(sessions.userId, userId),
              eq(sessions.status, "done"),
              gte(sessions.startedAt, localMidnight(since)),
            ),
          ),
      ]);
      const days = (rows: { day: string }[]) => rows.map((r) => r.day);
      const view: YearView = yearView(today, {
        weigh: days(weighed),
        eat: [...days(ate), ...days(marks.filter((m) => m.food))],
        sleep: [...days(slept), ...days(marks.filter((m) => m.sleep))],
        train: trained.map((s) => localDate(s.startedAt)),
      });
      return c.json(view);
    },
  );
}
