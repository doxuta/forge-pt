import type { FoodDay, FoodToday, TodayTargets } from "@forge/engine";
import { describe, expect, it } from "vitest";
import { USER_A } from "./part2-fixtures.ts";
import { authed, setupApp } from "./utils.ts";

// "Ăn đủ, ngủ đủ": his word for days he did not log. It ticks those days off, and nothing that
// reads food or sleep logs ever counts it.

const at = (day: string, hhmm = "09:00") => new Date(`${day}T${hhmm}:00+07:00`);

async function owner(start = "2026-11-10") {
  const env = await setupApp(at(start));
  const u = await authed(env.app, env.db, env.clock);
  expect((await u.put("/api/profile", USER_A)).status).toBe(200);
  // The first targets are made on the first read: from that day the app is his to log in.
  expect((await u.get("/api/targets/today")).status).toBe(200);
  return { env, u };
}
const targets = async (u: Awaited<ReturnType<typeof owner>>["u"]) =>
  (await (await u.get("/api/targets/today")).json()) as TodayTargets;

describe("PUT /api/day-marks", () => {
  it("lists the days with nothing logged, and takes them off once marked", async () => {
    const { env, u } = await owner();
    // 11/11: a breakfast and a night; then nothing until 17/11.
    env.clock.now = at("2026-11-11", "08:00");
    expect((await u.post("/api/sleep", { bedTime: "00:00", wakeTime: "07:30" })).status).toBe(200);
    const sync = await u.post("/api/sync", {
      ops: [
        {
          op: "food.log",
          id: crypto.randomUUID(),
          loggedAt: env.clock.now.toISOString(),
          day: "2026-11-11",
          foodId: null,
          name: "Bánh mì",
          size: null,
          quantity: 1,
          kcal: 400,
          proteinG: 15,
          fatG: 0,
          carbG: 0,
          estimate: false,
        },
      ],
    });
    expect(sync.status).toBe(200);
    env.clock.now = at("2026-11-17");
    const before = await targets(u);
    // The 6 days before today, newest first; 11/11 logged both. Today is the checklist's.
    expect(before.unlogged).toEqual(
      ["2026-11-16", "2026-11-15", "2026-11-14", "2026-11-13", "2026-11-12"].map((day) => ({
        day,
        food: true,
        sleep: true,
      })),
    );
    expect(before.dayMarks).toEqual([]);

    const days = (before.unlogged ?? []).map((d) => d.day);
    const res = await u.put("/api/day-marks", { days, food: true, sleep: true });
    expect(res.status).toBe(200);
    const after = (await res.json()) as TodayTargets;
    expect(after.unlogged).toEqual([]);
    expect(after.dayMarks?.map((d) => d.day)).toEqual(days);

    // Taking one back: only the field given changes, and a day with no mark left has no row.
    const back = (await (
      await u.put("/api/day-marks", { days: ["2026-11-14"], sleep: false })
    ).json()) as TodayTargets;
    expect(back.unlogged).toEqual([{ day: "2026-11-14", food: false, sleep: true }]);
    expect(back.dayMarks?.find((d) => d.day === "2026-11-14")).toEqual({
      day: "2026-11-14",
      food: true,
      sleep: false,
    });
    const none = (await (
      await u.put("/api/day-marks", { days: ["2026-11-14"], food: false })
    ).json()) as TodayTargets;
    expect(none.dayMarks?.some((d) => d.day === "2026-11-14")).toBe(false);
  });

  it("is never counted as a log: no dish, no night, no calories", async () => {
    const { env, u } = await owner();
    env.clock.now = at("2026-11-17");
    const days = ["2026-11-16", "2026-11-15", "2026-11-14", "2026-11-13", "2026-11-12"];
    expect((await u.put("/api/day-marks", { days, food: true, sleep: true })).status).toBe(200);
    const day = (await (await u.get("/api/food/day?day=2026-11-16")).json()) as FoodToday;
    expect(day.items).toEqual([]);
    expect(day.totals.kcal).toBe(0);
    const recent = (await (await u.get("/api/food/recent")).json()) as { items: unknown[] };
    expect(recent.items).toEqual([]);
    // Last week's intake from the logs needs logged days: none here.
    expect((await targets(u)).intake?.fromLogs ?? null).toBeNull();
    // Today's sleep is still unlogged: no 8 hours made up for readiness.
    expect((await targets(u)).sleepMinutes).toBeNull();
  });

  it("tells Tiến độ's calendar which unlogged days are marked, numbers left empty", async () => {
    const { env, u } = await owner();
    env.clock.now = at("2026-11-17");
    const days = ["2026-11-16", "2026-11-15", "2026-11-14"];
    expect((await u.put("/api/day-marks", { days, food: true, sleep: true })).status).toBe(200);
    // A sleep-only mark draws no ring.
    expect((await u.put("/api/day-marks", { days: ["2026-11-13"], sleep: true })).status).toBe(200);
    const { days: month } = (await (
      await u.get("/api/progress/food-month?month=2026-11")
    ).json()) as { days: FoodDay[] };
    const of = (day: string) => month.find((d) => d.day === day);
    for (const day of days)
      expect(of(day)).toMatchObject({ day, kcal: null, proteinG: null, marked: true });
    expect(of("2026-11-13")).not.toHaveProperty("marked");
    expect(of("2026-11-12")).not.toHaveProperty("marked");
  });

  it("goes on today or the 6 days before only, and needs food or sleep", async () => {
    const { env, u } = await owner();
    env.clock.now = at("2026-11-17");
    for (const day of ["2026-11-10", "2026-11-18"])
      expect((await u.put("/api/day-marks", { days: [day], food: true })).status).toBe(422);
    expect((await u.put("/api/day-marks", { days: ["2026-11-16"] })).status).toBe(422);
    expect((await u.put("/api/day-marks", { days: [], food: true })).status).toBe(422);
    // Today may be marked too (the assistant: "hôm nay ăn đủ rồi").
    const today = (await (
      await u.put("/api/day-marks", { days: ["2026-11-17"], food: true })
    ).json()) as TodayTargets;
    expect(today.dayMarks).toEqual([{ day: "2026-11-17", food: true, sleep: false }]);
  });

  it("asks nothing about the evening he is still living in the small hours", async () => {
    const { env, u } = await owner();
    // 18/11 at 01:00: 17/11's late dinner may be logged yet.
    env.clock.now = at("2026-11-18", "01:00");
    expect((await targets(u)).unlogged?.map((d) => d.day)).toEqual([
      "2026-11-16",
      "2026-11-15",
      "2026-11-14",
      "2026-11-13",
      "2026-11-12",
    ]);
    // From 04:00 it is over, and asked about.
    env.clock.now = at("2026-11-18", "04:00");
    expect((await targets(u)).unlogged?.[0]?.day).toBe("2026-11-17");
  });

  it("asks nothing about the days before his first targets", async () => {
    const { env, u } = await owner("2026-11-15");
    env.clock.now = at("2026-11-17");
    expect((await targets(u)).unlogged?.map((d) => d.day)).toEqual(["2026-11-16", "2026-11-15"]);
  });
});
