import { explain } from "@forge/content";
import { energyTargets, foodLogItems, weighIns } from "@forge/db";
import { addDays, type FoodDay, type TodayTargets } from "@forge/engine";
import { and, eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { adjustedOn1123, USER_A } from "./part2-fixtures.ts";
import { authed, setupApp } from "./utils.ts";

const TODAY = "/api/targets/today";
/** Vietnam local time `hh:mm` on `day`. */
const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+07:00`);
// 0.75 %/week: 2801 − 660 = 2140 kcal and 2 g/kg protein on a cut. Read with a gain goal, the
// same row would be lifted to 2300 kcal by the gentler deficit cap (a gain goal is 2 g/kg too).
const CUT = { ...USER_A, ratePctPerWeek: 0.75 };
const BULK = { ...USER_A, goal: "gain", ratePctPerWeek: 0.25 };

async function member(day: string) {
  const env = await setupApp(at(day, "07:00"));
  const u = await authed(env.app, env.db, env.clock);
  expect((await u.put("/api/profile", CUT)).status).toBe(200);
  return { ...env, u };
}

const targets = async (res: Response) => {
  expect(res.status).toBe(200);
  return (await res.json()) as TodayTargets;
};

it("keeps a past day's targets when the goal changes a month later", async () => {
  const D = "2026-10-05";
  const { db, clock, u } = await member(D);
  expect((await targets(await u.get(TODAY))).targetKcal).toBe(2140);
  await db.insert(foodLogItems).values({
    id: crypto.randomUUID(),
    userId: u.userId,
    day: D,
    loggedAt: at(D, "12:00"),
    name: "Cơm nhà",
    quantity: 1,
    kcal: 2050,
    proteinG: 150,
    estimate: false,
  });
  const october = async () => {
    const res = await u.get("/api/progress/food-month?month=2026-10");
    expect(res.status).toBe(200);
    return ((await res.json()) as { days: FoodDay[] }).days;
  };

  clock.now = at(addDays(D, 29), "07:00");
  await u.get(TODAY); // opening the app keeps the 30-day session alive
  clock.now = at(addDays(D, 30), "07:00");
  const before = await october();
  expect(before.find((d) => d.day === D)).toMatchObject({
    kcal: 2050,
    targetKcal: 2140,
    targetProteinG: 160,
  });
  expect((await u.put("/api/profile", BULK)).status).toBe(200);
  // Today is a bulk day: a surplus, at 2 g/kg on a gain goal (addendum §17.4 item 2).
  const bulk = await targets(await u.get(TODAY));
  expect(bulk.targetKcal).toBeGreaterThan(2801);
  expect(bulk.macros).toMatchObject({ proteinG: 160, proteinGPerKg: 2 });
  // October was a cut: every day keeps the kcal and protein it had, its eaten mark too.
  expect(await october()).toEqual(before);
});

it("compares last week's food with last week's targets after a goal change", async () => {
  const { db, clock, u } = await member("2026-11-02");
  await u.get(TODAY); // the start row: a cut at 2140 kcal
  await db.insert(foodLogItems).values(
    Array.from({ length: 5 }, (_, i) => ({
      id: crypto.randomUUID(),
      userId: u.userId,
      day: addDays("2026-11-02", i),
      loggedAt: at(addDays("2026-11-02", i), "12:00"),
      name: "Cơm nhà",
      quantity: 1,
      kcal: 2140,
      proteinG: 150,
      estimate: false,
    })),
  );
  clock.now = at("2026-11-09", "07:00");
  await u.get(TODAY); // this week's check-in row
  clock.now = at("2026-11-10", "07:00");
  expect((await u.put("/api/profile", BULK)).status).toBe(200);
  const t = await targets(await u.get(TODAY));
  // Last week ate its cut target to the kcal: the logs say so, not "below a bulk target".
  expect(t.intake?.fromLogs).toMatchObject({ days: 5, avgKcal: 2140, avgTargetKcal: 2140 });
});

/**
 * Seed 2 of the auditors' s1c simulation (a 55,5 kg gainer weighing daily, noise σ 0,35 kg):
 * the 11-23 check-in's line through the raw weigh-ins rises 0,34 kg a week while the average
 * fell 0,04 kg a week over the same days.
 */
const SEED2 = [
  55.8, 56, 55.6, 55.1, 55.1, 55.5, 55.5, 54.9, 55.9, 54.9, 55.3, 55.8, 55.1, 54.7, 55.5, 55.5,
  54.9, 55.6, 56.2, 55.6, 55.7, 55.3,
];
const GAINER = {
  sex: "male",
  birthYear: 2002,
  heightCm: 172,
  weightKg: 55.5,
  waistCm: 70,
  neckCm: null,
  jobActivity: "sedentary",
  goal: "gain",
  ratePctPerWeek: 0.25,
  level: "novice",
  daysPerWeek: 5,
  minutesPerSession: 60,
  preferredTime: "19:00",
  gymHasAc: true,
};

it("never names opposite directions for the weekly change and the average", async () => {
  const start = "2026-11-02";
  const env = await setupApp(at(start, "07:00"));
  const u = await authed(env.app, env.db, env.clock);
  expect((await u.put("/api/profile", GAINER)).status).toBe(200);
  const seed = (from: number, to: number) =>
    env.db.insert(weighIns).values(
      SEED2.slice(from, to).map((kg, i) => ({
        userId: u.userId,
        day: addDays(start, from + i),
        kg,
        status: "ok" as const,
      })),
    );
  await seed(0, 1);
  await u.get(TODAY); // the start row, at the first weigh-in as in the simulation
  await seed(1, SEED2.length);
  env.clock.now = at("2026-11-23", "07:00");
  const t = await targets(await u.get(TODAY));

  // The case itself: the rule's slope goes up, the average goes down.
  const [row] = await env.db
    .select()
    .from(energyTargets)
    .where(and(eq(energyTargets.userId, u.userId), eq(energyTargets.weekStart, "2026-11-23")));
  expect(row).toMatchObject({ status: "adjusted", targetKcal: 2530 });
  expect(row?.inputs.slopeKgPerWeek).toBeCloseTo(0.343, 3);
  expect(t.rateKgPerWeek).toBe(-0.04);

  // The weekly line keeps the change and its weigh-ins, but names no direction.
  const params = (ruleId: string) => t.reasons.find((r) => r.ruleId === ruleId)?.params;
  expect(params("checkin.weekly_adjust")).toEqual({
    from: 2620,
    to: 2530,
    points: 14,
    maintenance: 2378,
  });
  // "Cách Forge tính" still says what those weigh-ins gave, without the direction.
  const sheet = explain({
    ruleId: "checkin.weekly_adjust",
    params: params("checkin.weekly_adjust"),
  });
  expect(sheet.bodyVi).toContain("Qua 14 lần cân gần nhất");
  expect(sheet.bodyVi).toContain("2.378 kcal");
  expect(sheet.bodyVi).not.toMatch(/tăng|giảm/);
  expect(params("weight.trend")).toMatchObject({ direction: "giảm", rateKg: 0.04 });

  // When both go the same way, the weekly line still says how fast.
  const agree = await adjustedOn1123();
  const a = await targets(await agree.u.get(TODAY));
  expect(a.rateKgPerWeek).toBeLessThan(0);
  expect(a.reasons.find((r) => r.ruleId === "checkin.weekly_adjust")?.params).toMatchObject({
    from: 2360,
    to: 2240,
    direction: "giảm",
    observedKg: 0.13,
  });
});
