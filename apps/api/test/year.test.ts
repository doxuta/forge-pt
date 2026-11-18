import { dayMarks, sleepLogs, weighIns } from "@forge/db";
import { DONE, type YearView } from "@forge/engine";
import { expect, it } from "vitest";
import { authed, setupApp } from "./utils.ts";

it("answers the year grid from logs and marks, each user their own", async () => {
  // Wednesday 2026-11-18, 20:00 in Vietnam.
  const { app, db, clock } = await setupApp(new Date("2026-11-18T13:00:00Z"));
  const u = await authed(app, db, clock);
  const other = await authed(app, db, clock, "Khách");
  await db.insert(weighIns).values([
    { userId: u.userId, day: "2026-11-18", kg: 56.8, status: "ok" },
    { userId: other.userId, day: "2026-11-17", kg: 70, status: "ok" },
  ]);
  await db.insert(sleepLogs).values({
    userId: u.userId,
    day: "2026-11-18",
    bedTime: "08:00",
    wakeTime: "16:00",
    minutes: 480,
  });
  await db
    .insert(dayMarks)
    .values({ userId: u.userId, day: "2026-11-16", food: true, sleep: true });

  const res = await u.get("/api/progress/year");
  expect(res.status).toBe(200);
  const view = (await res.json()) as YearView;
  expect(view.start).toBe("2026-06-29");
  expect(view.days.slice(-3)).toEqual([DONE.eat | DONE.sleep, 0, DONE.weigh | DONE.sleep]);
  expect(view.days.slice(0, -3).every((d) => d === 0)).toBe(true);
});
