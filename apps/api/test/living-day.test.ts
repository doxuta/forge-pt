import { addDays, type SyncResult, type TodayTargets } from "@forge/engine";
import { describe, expect, it } from "vitest";
import { seedDays, USER_A } from "./part2-fixtures.ts";
import { authed, setupApp } from "./utils.ts";

// Round 3, idea 3: food ends its day at 04:00 (foodDayAt). Before that Hôm nay shows the food of
// the day being lived, so the server sends that day's own targets as TodayTargets.living.

const at = (day: string, hhmm = "09:00") => new Date(`${day}T${hhmm}:00+07:00`);

type User = Awaited<ReturnType<typeof authed>>;
const targets = async (u: User) => {
  const res = await u.get("/api/targets/today");
  expect(res.status).toBe(200);
  return (await res.json()) as TodayTargets;
};

async function owner(start: Date) {
  const env = await setupApp(start);
  const u = await authed(env.app, env.db, env.clock);
  expect((await u.put("/api/profile", USER_A)).status).toBe(200);
  // The first targets are made on the first read.
  await targets(u);
  return { env, u };
}

describe("TodayTargets.living", () => {
  it("is the day before's own targets, sports included, from midnight until 04:00 only", async () => {
    const { env, u } = await owner(at("2026-11-10"));
    // 17/11, evening: a match played that day goes on top of that day's target.
    env.clock.now = at("2026-11-17", "21:00");
    const sport = {
      op: "sport.log",
      id: crypto.randomUUID(),
      kind: "football",
      startedAt: at("2026-11-17", "19:00").toISOString(),
      durationMin: 60,
      srpe: 7,
      outdoor: true,
    };
    const synced = (await (await u.post("/api/sync", { ops: [sport] })).json()) as SyncResult;
    expect(synced.rejected).toEqual([]);
    const evening = await targets(u);
    expect(evening.sportKcal).toBeGreaterThan(0);
    // The day is its own while it lasts: nothing to say.
    expect(evening).not.toHaveProperty("living");
    const lived = {
      day: "2026-11-17",
      targetKcal: evening.targetKcal + evening.sportKcal,
      proteinG: evening.macros.proteinG,
    };

    for (const hhmm of ["00:00", "01:00", "03:59"]) {
      env.clock.now = at("2026-11-18", hhmm);
      const night = await targets(u);
      // Today is still the calendar day (weigh-in, sleep and session are keyed by it), with no
      // sport of its own; the evening's numbers ride along.
      expect(night.day, hhmm).toBe("2026-11-18");
      expect(night.sportKcal, hhmm).toBe(0);
      expect(night.living, hhmm).toEqual(lived);
    }
    for (const hhmm of ["04:00", "12:00", "23:59"]) {
      env.clock.now = at("2026-11-18", hhmm);
      expect(await targets(u), hhmm).not.toHaveProperty("living");
    }
  });

  it("keeps Sunday's target on Monday before 04:00, whatever the new week's check-in decides", async () => {
    // USER_A weighing in daily from 2026-11-02; the 11-23 check-in moves 2360 to 2240.
    const env = await setupApp(new Date("2026-11-02T01:00:00Z"));
    const u = await authed(env.app, env.db, env.clock);
    await u.put("/api/profile", USER_A);
    for (const monday of ["2026-11-02", "2026-11-09", "2026-11-16"]) {
      if (monday !== "2026-11-02") await seedDays(env.db, u.userId, addDays(monday, -7), 7);
      env.clock.now = new Date(`${monday}T01:00:00Z`);
      await targets(u);
    }
    await seedDays(env.db, u.userId, "2026-11-16", 7);
    env.clock.now = at("2026-11-22", "21:00");
    const sunday = await targets(u);
    expect(sunday.targetKcal).toBe(2360);

    // Monday 01:00: the check-in runs on this first open and takes effect today.
    env.clock.now = at("2026-11-23", "01:00");
    const monday = await targets(u);
    expect(monday.targetKcal).toBe(2240);
    expect(monday.living).toEqual({
      day: "2026-11-22",
      targetKcal: 2360,
      proteinG: sunday.macros.proteinG,
    });
  });

  it("is absent on the first night of use: the day before had no targets", async () => {
    const { env, u } = await owner(at("2026-11-10", "01:00"));
    expect(await targets(u)).not.toHaveProperty("living");
    // The night after, his first day is the one being lived.
    env.clock.now = at("2026-11-11", "01:00");
    expect((await targets(u)).living?.day).toBe("2026-11-10");
  });
});
