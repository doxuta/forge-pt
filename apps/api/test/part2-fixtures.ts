import { type Db, weighIns } from "@forge/db";
import { addDays, daysBetween } from "@forge/engine";
import { authed, setupApp } from "./utils.ts";

// Shared with Task 10 (progress).
export const USER_A = {
  sex: "male",
  birthYear: 1996,
  heightCm: 175,
  weightKg: 80,
  waistCm: 88,
  neckCm: null,
  jobActivity: "sedentary",
  goal: "lose",
  ratePctPerWeek: 0.5,
  level: "intermediate",
  daysPerWeek: 4,
  minutesPerSession: 60,
  preferredTime: null,
  gymHasAc: null,
};

/** kg on day i after 2026-11-02 when eating 2360 at true maintenance 2500 (Task 5's W2/W10 data). */
export const kgAt = (i: number) => Math.round((80 - (140 * i) / 7700) * 1000) / 1000;

/** Inserts `n` ok weigh-ins from `from` straight into the table (faster than the route on PGlite). */
export const seedDays = (db: Db, userId: string, from: string, n: number) =>
  db.insert(weighIns).values(
    Array.from({ length: n }, (_, k) => {
      const day = addDays(from, k);
      return { userId, day, kg: kgAt(daysBetween("2026-11-02", day)), status: "ok" as const };
    }),
  );

/**
 * USER_A opening the app every Monday from 2026-11-02 with daily weigh-ins; the 11-23 check-in
 * adjusts 2360 → 2240. The clock is left at 2026-11-23T01:00Z.
 */
export async function adjustedOn1123() {
  const { app, db, clock, deps } = await setupApp(new Date("2026-11-02T01:00:00Z"));
  const u = await authed(app, db, clock);
  await u.put("/api/profile", USER_A);
  for (const monday of ["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23"]) {
    if (monday !== "2026-11-02") await seedDays(db, u.userId, addDays(monday, -7), 7);
    clock.now = new Date(`${monday}T01:00:00Z`);
    await u.get("/api/targets/today");
  }
  return { app, db, clock, deps, u };
}
