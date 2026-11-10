import { foodById } from "@forge/content/foods";
import {
  addDays,
  type FoodDay,
  type FoodToday,
  nutrientsFor,
  type SyncResult,
  type TodayTargets,
} from "@forge/engine";
import { describe, expect, it } from "vitest";
import { USER_A } from "./part2-fixtures.ts";
import { authed, setupApp } from "./utils.ts";

/**
 * Meals logged for a day already gone, as Ghi bữa ăn's day choice and Hỏi Forge now send them: the
 * line keeps the day it was eaten (loggedAt on that day, `day` its Vietnam date), however late it
 * reaches the server. Bữa hôm nay reads such a day back through GET /api/food/day.
 */

const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+07:00`);

type User = Awaited<ReturnType<typeof authed>>;

/** A food.log as the web queues it: `day` is the Vietnam date of loggedAt. */
const meal = (day: string, hhmm: string, name: string, kcal: number, proteinG = 20) => ({
  op: "food.log",
  id: crypto.randomUUID(),
  loggedAt: at(day, hhmm).toISOString(),
  day,
  foodId: null,
  name,
  size: null,
  quantity: 1,
  kcal,
  proteinG,
});

async function sync(u: User, ops: unknown[]) {
  const res = (await (await u.post("/api/sync", { ops })).json()) as SyncResult;
  expect(res.rejected).toEqual([]);
}

async function json<T>(u: User, path: string): Promise<T> {
  const res = await u.get(path);
  expect(res.status, path).toBe(200);
  return (await res.json()) as T;
}

describe("GET /api/food/day", () => {
  it("lists a line logged for yesterday, today or 7 days back only", async () => {
    // 09:00 on 2 Nov in Vietnam: last night's dinner is logged this morning.
    const env = await setupApp(at("2026-11-02", "09:00"));
    const u = await authed(env.app, env.db, env.clock);
    const pho = foodById("pho-bo")!;
    const dinner = {
      ...meal("2026-11-01", "20:00", pho.nameVi, 0),
      foodId: pho.id,
      size: "M",
      ...nutrientsFor(pho, "M", 1),
    };
    await sync(u, [dinner]);

    const yesterday = await json<FoodToday>(u, "/api/food/day?day=2026-11-01");
    expect(yesterday).toMatchObject({
      day: "2026-11-01",
      items: [{ id: dinner.id, loggedAt: dinner.loggedAt, foodId: "pho-bo", quantity: 1 }],
      totals: { kcal: nutrientsFor(pho, "M", 1).kcal, approx: true },
    });
    // Today is untouched, and today asked as a day is the same list as /food/today.
    const today = await json<FoodToday>(u, "/api/food/today");
    expect(today.items).toEqual([]);
    expect(await json<FoodToday>(u, "/api/food/day?day=2026-11-02")).toEqual(today);
    // The 7th day back, the oldest one Tuần qua counts, still opens to be fixed.
    expect((await json<FoodToday>(u, "/api/food/day?day=2026-10-26")).items).toEqual([]);

    // 8 days back, tomorrow, no such day, or no day at all: 422.
    for (const day of ["2026-10-25", "2026-11-03", "2026-02-30", "1-11-2026", ""]) {
      const res = await u.get(`/api/food/day?day=${day}`);
      expect(res.status, day).toBe(422);
      expect(await res.json()).toEqual({ error: "invalid", message: "Ngày không hợp lệ" });
    }
    expect((await u.get("/api/food/day")).status).toBe(422);
    expect((await env.app.request("/api/food/day?day=2026-11-01")).status).toBe(401);
  });
});

describe("a night owl's dinner, written down after midnight", () => {
  const pho = foodById("pho-bo")!;
  const phoLine = (day: string, hhmm: string, size: "M" | "L") => ({
    ...meal(day, hhmm, pho.nameVi, 0),
    foodId: pho.id,
    size,
    ...nutrientsFor(pho, size, 1),
  });

  it("takes yesterday evening's time at 00:30: a time is judged on its own day", async () => {
    // 00:30 on 11 Nov: 21:00 is 20 hours away on today's clock, and long gone on yesterday's.
    const env = await setupApp(at("2026-11-11", "00:30"));
    const u = await authed(env.app, env.db, env.clock);
    const dinner = phoLine("2026-11-10", "21:00", "M");
    await sync(u, [dinner]);
    const yesterday = await json<FoodToday>(u, "/api/food/day?day=2026-11-10");
    expect(yesterday.items).toMatchObject([{ id: dinner.id, loggedAt: dinner.loggedAt }]);
    expect((await json<FoodToday>(u, "/api/food/today")).items).toEqual([]);

    // The same hour on today has not come: still refused, as before.
    const res = await u.post("/api/sync", { ops: [phoLine("2026-11-11", "21:00", "M")] });
    expect(((await res.json()) as SyncResult).rejected).toMatchObject([{ error: "invalid" }]);
  });

  it("moves a dish filed at 00:40 back to last night as an L, counted once everywhere", async () => {
    const env = await setupApp(at("2026-11-08", "08:00"));
    const u = await authed(env.app, env.db, env.clock);
    expect((await u.put("/api/profile", USER_A)).status).toBe(200);
    await json<TodayTargets>(u, "/api/targets/today");

    env.clock.now = at("2026-11-11", "00:40");
    const wrong = phoLine("2026-11-11", "00:40", "M");
    await sync(u, [wrong]);
    env.clock.now = at("2026-11-11", "00:45");
    // The edit as the dish's sheet queues it: a new line on the other day in the old one's place.
    const moved = { ...phoLine("2026-11-10", "21:00", "L"), replaces: wrong.id };
    await sync(u, [moved]);
    // Sent twice (a flush retried): a duplicate, not a second dinner.
    const again = (await (await u.post("/api/sync", { ops: [moved] })).json()) as SyncResult;
    expect(again).toEqual({ applied: 0, duplicates: 1, rejected: [] });

    const large = nutrientsFor(pho, "L", 1);
    expect((await json<FoodToday>(u, "/api/food/today")).items).toEqual([]);
    const yesterday = await json<FoodToday>(u, "/api/food/day?day=2026-11-10");
    expect(yesterday.items).toMatchObject([{ id: moved.id, size: "L", kcal: large.kcal }]);
    expect(yesterday.totals.kcal).toBe(large.kcal);
    // Món quen offers the dish as it now is, once.
    const recent = await json<{ items: { foodId: string; size: string }[] }>(u, "/api/food/recent");
    expect(recent.items).toMatchObject([{ foodId: "pho-bo", size: "L", quantity: 1 }]);
    expect(recent.items).toHaveLength(1);
    // Tiến độ: the calories sit on the 10th, and the 11th is a day with nothing logged.
    const { days } = await json<{ days: FoodDay[] }>(u, "/api/progress/food-month?month=2026-11");
    expect(days.filter((d) => d.day >= "2026-11-10").map((d) => [d.day, d.kcal])).toEqual([
      ["2026-11-10", large.kcal],
      ["2026-11-11", null],
    ]);
    const progress = await json<{ foodDays: FoodDay[] }>(u, "/api/progress");
    expect(progress.foodDays.filter((d) => d.kcal !== null).map((d) => [d.day, d.kcal])).toEqual([
      ["2026-11-10", large.kcal],
    ]);
  });
});

describe("a meal logged the next morning for the day it was eaten", () => {
  it("counts on that day in Ăn uống từng ngày, never on the morning it was typed", async () => {
    // The profile three days before, so yesterday has a target and a row of its own.
    const env = await setupApp(at("2026-10-30", "08:00"));
    const u = await authed(env.app, env.db, env.clock);
    expect((await u.put("/api/profile", USER_A)).status).toBe(200);
    await json<TodayTargets>(u, "/api/targets/today");

    env.clock.now = at("2026-11-02", "07:40");
    await sync(u, [meal("2026-11-01", "20:00", "Bún chả", 650)]);
    const { days } = await json<{ days: FoodDay[] }>(u, "/api/progress/food-month?month=2026-11");
    expect(days.map((d) => [d.day, d.kcal])).toEqual([
      ["2026-11-01", 650],
      ["2026-11-02", null],
    ]);
  });

  it("reads last week's eating as about the target, not twice it on half the days", {
    timeout: 60_000,
  }, async () => {
    // The office worker of scratchpad sim/office/timeline.ts, week one: on Wednesday and Friday
    // dinner waits until the next morning, now logged for the evening it was eaten.
    const monday = "2026-11-02";
    const env = await setupApp(at(monday, "06:00"));
    const u = await authed(env.app, env.db, env.clock);
    expect((await u.put("/api/profile", USER_A)).status).toBe(200);
    let late: unknown[] = [];
    const eaten: number[] = [];
    for (let i = 0; i < 7; i++) {
      const day = addDays(monday, i);
      if (late.length > 0) {
        env.clock.now = at(day, "07:40");
        await sync(u, late);
        late = [];
      }
      env.clock.now = at(day, "21:30");
      const t = await json<TodayTargets>(u, "/api/targets/today");
      // Three meals that add up to the day's target.
      const kcal = t.targetKcal + t.sportKcal;
      const breakfast = Math.round(kcal * 0.3);
      const lunch = Math.round(kcal * 0.35);
      eaten.push(kcal);
      const meals = [
        meal(day, "07:30", "Phở", breakfast),
        meal(day, "12:15", "Cơm tấm", lunch),
        meal(day, "19:30", "Bún chả", kcal - breakfast - lunch),
      ];
      if ("NNMNMNN"[i] === "N") await sync(u, meals);
      else late = meals;
    }

    env.clock.now = at(addDays(monday, 7), "08:00");
    const targets = await json<TodayTargets>(u, "/api/targets/today");
    expect(targets.intake?.week).toBe(monday);
    expect(targets.intake?.fromLogs).toMatchObject({ answer: "about", days: 7 });
    // No empty day beside a doubled one: every day holds what was eaten on it.
    const { days } = await json<{ days: FoodDay[] }>(u, "/api/progress/food-month?month=2026-11");
    expect(days.slice(0, 7).map((d) => [d.day, d.kcal])).toEqual(
      eaten.map((kcal, i) => [addDays(monday, i), kcal]),
    );
  });
});
