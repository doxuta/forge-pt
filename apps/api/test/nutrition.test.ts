import {
  dayFlags,
  energyTargets,
  foodLogItems,
  intakeReports,
  profiles,
  screenings,
  waistLogs,
  weighIns,
} from "@forge/db";
import { addDays, type TodayTargets, type WeighIn } from "@forge/engine";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { adjustedOn1123, seedDays, USER_A } from "./part2-fixtures.ts";
import { authed, setupApp } from "./utils.ts";

const TODAY = "/api/targets/today";
const START = new Date("2026-11-02T01:00:00Z");

type Env = Awaited<ReturnType<typeof setupApp>>;
type WeighInRes = { weighIn: WeighIn; refKg: number };

async function member(at = START, profile: object | null = USER_A) {
  const env = await setupApp(at);
  const u = await authed(env.app, env.db, env.clock);
  if (profile) await u.put("/api/profile", profile);
  return { ...env, u };
}

const targets = async (res: Response) => {
  expect(res.status).toBe(200);
  return (await res.json()) as TodayTargets;
};

const targetRows = (db: Env["db"], userId: string) =>
  db.select().from(energyTargets).where(eq(energyTargets.userId, userId)).orderBy(energyTargets.id);

const recomp = { ...USER_A, goal: "recomp", ratePctPerWeek: 0 };

const screeningAnswers = {
  age: 30,
  exercisesRegularly: true,
  knownDisease: false,
  symptoms: false,
  pregnantOrBreastfeeding: false,
  insulinOrSulfonylurea: false,
  kidneyDisease: false,
};

describe("GET /api/targets/today", () => {
  it("starts a user at 2360 kcal and 160 g protein", async () => {
    const { db, u } = await member();
    const t = await targets(await u.get(TODAY));
    expect(t).toMatchObject({
      targetKcal: 2360,
      maintenanceKcal: 2801,
      status: "calibrating",
      day: "2026-11-02",
      weighIn: null,
      trendKg: null,
      rateKgPerWeek: null,
      intake: null,
    });
    expect(t.macros).toMatchObject({ proteinG: 160, fatG: 71, carbG: 270 });
    const rows = await targetRows(db, u.userId);
    expect(rows.map((r) => r.kind)).toEqual(["start"]);
  });

  it("evaluates the new week once at Monday 00:00 +07, even for parallel requests", async () => {
    const { db, clock, u } = await member();
    await targets(await u.get(TODAY));
    clock.now = new Date("2026-11-08T16:59:00Z");
    await targets(await u.get(TODAY));
    expect((await targetRows(db, u.userId)).filter((r) => r.kind === "weekly")).toEqual([]);
    clock.now = new Date("2026-11-08T17:00:00Z");
    const [a, b] = await Promise.all([u.get(TODAY), u.get(TODAY)]);
    expect([a?.status, b?.status]).toEqual([200, 200]);
    const weekly = (await targetRows(db, u.userId)).filter((r) => r.kind === "weekly");
    expect(weekly).toHaveLength(1);
    expect(weekly[0]).toMatchObject({ weekStart: "2026-11-09", status: "calibrating" });
  });

  it("adjusts to 2240 after two weeks of weigh-ins and lets the user undo it", async () => {
    const { db, clock, u } = await adjustedOn1123();
    const t = await targets(await u.get(TODAY));
    expect(t.targetKcal).toBe(2240);
    expect(t.weekChange).toEqual({ fromKcal: 2360, toKcal: 2240, undone: false });
    expect(t.undoable).toBe(true);

    const undone = await targets(await u.post("/api/targets/undo", {}));
    expect(undone).toMatchObject({ targetKcal: 2360, undoable: false });
    // RC-1: the undone row's status, not last week's "calibrating" with a readyFrom of today
    expect(undone).toMatchObject({
      status: "adjusted",
      weekChange: { fromKcal: 2360, toKcal: 2240, undone: true },
    });
    expect(undone.reasons.filter((r) => r.ruleId.startsWith("checkin."))).toEqual([]);
    const again = await targets(await u.post("/api/targets/undo", {}));
    expect(again).toMatchObject({ targetKcal: 2360, undoable: false });
    expect((await targets(await u.get(TODAY))).targetKcal).toBe(2360);

    await seedDays(db, u.userId, "2026-11-23", 7);
    clock.now = new Date("2026-11-30T01:00:00Z");
    expect((await targets(await u.get(TODAY))).targetKcal).toBe(2240);
  });

  it("refuses an undo once the read-time clamp moved this week's target (409)", async () => {
    const { u } = await adjustedOn1123();
    expect((await targets(await u.get(TODAY))).undoable).toBe(true);
    // The insulin answer caps the deficit at 0.25 %/week, so the read clamps 2240 up.
    await u.post("/api/screening", {
      answers: { ...screeningAnswers, insulinOrSulfonylurea: true },
      attestedClearance: false,
    });
    const t = await targets(await u.get(TODAY));
    expect(t.targetKcal).not.toBe(2240);
    expect(t).toMatchObject({ undoable: false, weekChange: null });
    const undo = await u.post("/api/targets/undo", {});
    expect(undo.status).toBe(409);
    expect(await undo.json()).toMatchObject({ message: "Không có thay đổi nào để hoàn tác" });
  });

  it("reports the weight trend and its weight.trend reason", async () => {
    const { u } = await adjustedOn1123();
    const t = await targets(await u.get(TODAY));
    // 21 daily weigh-ins losing 140/7700 kg a day: about 0.13 kg a week
    expect(t.trendKg).toBeCloseTo(79.7, 0);
    expect(t.rateKgPerWeek).toBeLessThan(0);
    // The last number on the scale goes with the average when the two read differently.
    expect(t.reasons).toContainEqual({
      ruleId: "weight.trend",
      params: {
        trendKg: t.trendKg,
        lastKg: t.lastWeighIn!.kg,
        direction: "giảm",
        rateKg: Math.abs(t.rateKgPerWeek!),
      },
    });
    // no weigh-ins yet: no trend, and no weight.trend reason
    const fresh = await targets(await (await member()).u.get(TODAY));
    expect(fresh).toMatchObject({ trendKg: null, rateKgPerWeek: null });
    expect(fresh.reasons.map((r) => r.ruleId)).not.toContain("weight.trend");
  });

  it("names a weigh-in left out of the average in the weight.trend reason", async () => {
    const { u } = await adjustedOn1123();
    const far = await u.post("/api/weigh-ins", { kg: 70 });
    expect(((await far.json()) as WeighInRes).weighIn.status).toBe("excluded");
    const t = await targets(await u.get(TODAY));
    const trend = t.reasons.find((r) => r.ruleId === "weight.trend");
    // Left out: named as such, never as the everyday swing of a counted weigh-in.
    expect(trend?.params).toMatchObject({ trendKg: t.trendKg, excludedKg: 70 });
    expect(trend?.params).not.toHaveProperty("lastKg");
    // Confirmed, it counts: the average restarts there, and the sheet says so with the day (as the
    // Tiến độ panel does), not just that the average is now 70.
    await u.post("/api/weigh-ins", { kg: 70, confirm: true });
    const after = await targets(await u.get(TODAY));
    const counted = after.reasons.find((r) => r.ruleId === "weight.trend");
    expect(counted?.params).toEqual({ trendKg: 70, restartKg: 70, restartDay: "2026-11-23" });
  });

  it("applies a goal change the same day, outside the ±150 step, and blocks undo", async () => {
    const { db, clock, u } = await adjustedOn1123();
    clock.now = new Date("2026-11-25T03:00:00Z");
    await u.put("/api/profile", recomp);
    const t = await targets(await u.get(TODAY));
    expect(t).toMatchObject({
      targetKcal: 2680,
      status: "calibrating",
      undoable: false,
      weekChange: null,
    });
    const undo = await u.post("/api/targets/undo", {});
    expect(undo.status).toBe(409);
    expect(await undo.json()).toMatchObject({ message: "Không có thay đổi nào để hoàn tác" });

    await u.put("/api/profile", USER_A);
    expect((await targets(await u.get(TODAY))).targetKcal).toBe(2240);
    const changes = (await targetRows(db, u.userId)).filter((r) => r.kind === "goal_change");
    expect(changes).toHaveLength(1);
    expect(changes[0]?.effectiveFrom).toBe("2026-11-25");
  });

  it("drops the deficit at the next request after a pregnancy screening", async () => {
    const { u } = await member();
    expect((await targets(await u.get(TODAY))).targetKcal).toBe(2360);
    await u.post("/api/screening", {
      answers: { ...screeningAnswers, pregnantOrBreastfeeding: true },
      attestedClearance: false,
    });
    const t = await targets(await u.get(TODAY));
    expect(t).toMatchObject({
      targetKcal: 2800,
      maintenanceKcal: 2801,
      status: "paused_screening",
    });
    expect(t.reasons.map((r) => r.ruleId)).toContain("safety.limits");
  });

  it("keeps the mild cap after an exercise clearance", async () => {
    const { u } = await member();
    expect((await targets(await u.get(TODAY))).targetKcal).toBe(2360);
    await u.post("/api/screening", {
      answers: { ...screeningAnswers, knownDisease: true, insulinOrSulfonylurea: true },
      attestedClearance: true,
    });
    expect((await targets(await u.get(TODAY))).targetKcal).toBe(2580);
  });

  it("treats a missing or malformed screening as no limits", async () => {
    const { db, u } = await member();
    await db
      .insert(screenings)
      .values({ userId: u.userId, answers: {}, status: "clear", limits: [] });
    expect((await targets(await u.get(TODAY))).targetKcal).toBe(2360);
  });
});

describe("PUT /api/profile, body edits (Cài đặt › Hồ sơ)", () => {
  const gainer = { ...USER_A, goal: "gain", ratePctPerWeek: 0.25 };
  const goalChanges = async (db: Env["db"], userId: string) =>
    (await targetRows(db, userId)).filter((r) => r.kind === "goal_change");
  /** Day one of a new member with `profile`: what a restart from that body must show. */
  const freshStart = async (profile: object, at = START) =>
    targets(await (await member(at, profile)).u.get(TODAY));

  it("restarts a formula-only target from an edited height, job, sex or birth year the same day", async () => {
    const { db, u } = await member(START, gainer);
    const before = await targets(await u.get(TODAY));
    const taller = { ...gainer, heightCm: 185 };
    await u.put("/api/profile", taller);
    const after = await targets(await u.get(TODAY));
    expect(after.targetKcal).toBeGreaterThan(before.targetKcal);
    expect(after).toEqual(await freshStart(taller));

    // A second edit the same day lands on the same row.
    const busier = { ...taller, jobActivity: "moderate", sex: "female", birthYear: 1990 };
    await u.put("/api/profile", busier);
    expect(await targets(await u.get(TODAY))).toEqual(await freshStart(busier));
    const changes = await goalChanges(db, u.userId);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({
      effectiveFrom: "2026-11-02",
      prevTargetKcal: before.targetKcal,
    });
  });

  // One field at a time: each must restart the target on its own (a combined edit hides a field
  // dropped from the server's BODY list).
  it.each([
    ["height", { heightCm: 185 }],
    ["sex", { sex: "female" }],
    ["birth year", { birthYear: 1970 }],
    ["job", { jobActivity: "heavy" }],
    ["start weight", { weightKg: 72.5 }],
  ])("restarts the target from an edited %s alone", async (_, edit) => {
    const { u } = await member(START, gainer);
    const before = await targets(await u.get(TODAY));
    const edited = { ...gainer, ...edit };
    expect((await u.put("/api/profile", edited)).status).toBe(200);
    const after = await targets(await u.get(TODAY));
    expect(after.targetKcal).not.toBe(before.targetKcal);
    expect(after).toEqual(await freshStart(edited));
  });

  it("leaves the weigh-ins and their average alone when the start weight is edited", async () => {
    const { db, u } = await member(START, gainer);
    await seedDays(db, u.userId, "2026-10-20", 14);
    const before = await targets(await u.get(TODAY));
    const rows = () => db.select().from(weighIns).where(eq(weighIns.userId, u.userId));
    const saved = await rows();
    expect((await u.put("/api/profile", { ...gainer, weightKg: 60 })).status).toBe(200);
    const after = await targets(await u.get(TODAY));
    expect(await rows()).toEqual(saved);
    expect(after.trendKg).toBe(before.trendKg);
    expect(after.lastWeighIn).toEqual(before.lastWeighIn);
  });

  // Once a weigh-in counts, the formula weighs the user by the weigh-ins (currentWeight), so the
  // start weight is out of it: an edit must not restart calibration or push readyFrom out.
  it.each([
    ["an average", 14],
    ["one or two weigh-ins, no average yet", 2],
  ])("keeps the target and readyFrom when the start weight is edited with %s", async (_, n) => {
    const { db, u } = await member(START, gainer);
    await seedDays(db, u.userId, addDays("2026-11-02", -n), n);
    const before = await targets(await u.get(TODAY));
    const rowsBefore = await targetRows(db, u.userId);
    expect((await u.put("/api/profile", { ...gainer, weightKg: 66 })).status).toBe(200);
    const after = await targets(await u.get(TODAY));
    expect(await targetRows(db, u.userId)).toEqual(rowsBefore);
    expect(after.targetKcal).toBe(before.targetKcal);
    expect(after.maintenanceKcal).toBe(before.maintenanceKcal);
    const calibrating = (t: TodayTargets) =>
      t.reasons.find((r) => r.ruleId === "checkin.calibrating");
    expect(calibrating(before)?.params?.readyFrom).toBeDefined();
    expect(calibrating(after)).toEqual(calibrating(before));
  });

  it("writes no row for a save that keeps the body, even across a new year", async () => {
    const at = new Date("2026-12-31T01:00:00Z");
    const { db, clock, u } = await member(at, gainer);
    const before = await targets(await u.get(TODAY));
    // Lưu sends the whole profile; the age moves from 30 to 31 on 1 January (Vietnam time).
    clock.now = new Date("2027-01-01T01:00:00Z");
    await u.put("/api/profile", { ...gainer, gymHasAc: true, preferredTime: "18:30" });
    const after = await targets(await u.get(TODAY));
    expect(await goalChanges(db, u.userId)).toEqual([]);
    expect(after.reasons).toContainEqual(
      before.reasons.find((r) => r.ruleId === "checkin.calibrating"),
    );
  });

  it("keeps a maintenance learned from weigh-ins, also after a later goal change", async () => {
    const { db, clock, u } = await adjustedOn1123();
    const learned = await targets(await u.get(TODAY));
    await u.put("/api/profile", { ...USER_A, heightCm: 185 });
    const after = await targets(await u.get(TODAY));
    expect(after.maintenanceKcal).toBe(learned.maintenanceKcal);
    expect(await goalChanges(db, u.userId)).toEqual([]);

    // A goal change opens a new epoch with no estimate of its own, but E stays the learned one.
    clock.now = new Date("2026-11-25T03:00:00Z");
    await u.put("/api/profile", { ...recomp, heightCm: 185 });
    await targets(await u.get(TODAY));
    clock.now = new Date("2026-11-26T03:00:00Z");
    await u.put("/api/profile", { ...recomp, heightCm: 185, jobActivity: "heavy" });
    const t = await targets(await u.get(TODAY));
    expect(t.maintenanceKcal).toBe(learned.maintenanceKcal);
    expect(await goalChanges(db, u.userId)).toHaveLength(1);
  });

  it("merges a body edit and a goal change on one day, in either order", async () => {
    const edited = { ...gainer, heightCm: 185, goal: "recomp", ratePctPerWeek: 0 };
    // The same targets as a fresh start, and the goal's own first day: it did change.
    const oracle = { ...(await freshStart(edited)), goalSwitch: "2026-11-02" };

    const bodyFirst = await member(START, gainer);
    await targets(await bodyFirst.u.get(TODAY));
    await bodyFirst.u.put("/api/profile", { ...gainer, heightCm: 185 });
    await targets(await bodyFirst.u.get(TODAY));
    await bodyFirst.u.put("/api/profile", edited);
    expect(await targets(await bodyFirst.u.get(TODAY))).toEqual(oracle);
    expect(await goalChanges(bodyFirst.db, bodyFirst.u.userId)).toHaveLength(1);

    const goalFirst = await member(START, gainer);
    await targets(await goalFirst.u.get(TODAY));
    await goalFirst.u.put("/api/profile", { ...gainer, goal: "recomp", ratePctPerWeek: 0 });
    await targets(await goalFirst.u.get(TODAY));
    await goalFirst.u.put("/api/profile", edited);
    expect(await targets(await goalFirst.u.get(TODAY))).toEqual(oracle);
    expect(await goalChanges(goalFirst.db, goalFirst.u.userId)).toHaveLength(1);
  });
});

describe("POST /api/weigh-ins", () => {
  it("stores a 06:30 weigh-in on the local day and replaces a same-day re-entry", async () => {
    const { db, u } = await member(new Date("2026-11-02T23:30:00Z"));
    const first = await u.post("/api/weigh-ins", { kg: 80.4 });
    expect(first.status).toBe(200);
    expect(((await first.json()) as WeighInRes).weighIn).toEqual({
      day: "2026-11-03",
      kg: 80.4,
      status: "ok",
    });
    expect((await u.post("/api/weigh-ins", { kg: 80.2 })).status).toBe(200);
    const rows = await db.select().from(weighIns).where(eq(weighIns.userId, u.userId));
    expect(rows.map((r) => [r.day, r.kg])).toEqual([["2026-11-03", 80.2]]);
  });

  it("asks before accepting a weight far from the profile, and keeps the answer", async () => {
    const { u } = await member();
    const asked = await u.post("/api/weigh-ins", { kg: 70.5 });
    expect(await asked.json()).toEqual({
      weighIn: { day: "2026-11-02", kg: 70.5, status: "excluded" },
      refKg: 80,
    });
    const confirmed = await u.post("/api/weigh-ins", { kg: 70.5, confirm: true });
    expect(((await confirmed.json()) as WeighInRes).weighIn.status).toBe("confirmed");
    expect((await targets(await u.get(TODAY))).weighIn?.status).toBe("confirmed");
  });

  it("restarts the average and the target from a weight stated in Hồ sơ, even a small change", async () => {
    const near70 = { ...USER_A, weightKg: 70 };
    const { db, u } = await member(START, near70);
    await db.insert(weighIns).values(
      [70.2, 69.8, 70, 69.6, 69.9, 69.7].map((kg, i) => ({
        userId: u.userId,
        day: addDays("2026-10-27", i),
        kg,
        status: "ok" as const,
      })),
    );
    // 68 kg is within the outlier band: as a plain weigh-in it would only nudge the average.
    const res = (await (
      await u.post("/api/weigh-ins", { kg: 68, restart: true })
    ).json()) as WeighInRes;
    expect(res.weighIn).toEqual({ day: "2026-11-02", kg: 68, status: "confirmed" });
    const after = await targets(await u.get(TODAY));
    expect(after.trendKg).toBe(68);
    const fresh = await targets(
      await (await member(START, { ...near70, weightKg: 68 })).u.get(TODAY),
    );
    expect(after.targetKcal).toBe(fresh.targetKcal);
  });

  it("restarts a formula-only target from a jump the user confirms, and shows the number typed", async () => {
    // The owner's case: six weigh-ins near 70 kg, then 56 kg confirmed as real.
    const near70 = { ...USER_A, weightKg: 70 };
    const { db, clock, u } = await member(START, near70);
    await db.insert(weighIns).values(
      [70.2, 69.8, 70, 69.6, 69.9, 69.7].map((kg, i) => ({
        userId: u.userId,
        day: addDays("2026-10-27", i),
        kg,
        status: "ok" as const,
      })),
    );
    const before = await targets(await u.get(TODAY));
    expect(before.trendKg).toBe(69.9);
    const asked = (await (await u.post("/api/weigh-ins", { kg: 56 })).json()) as WeighInRes;
    expect(asked).toEqual({
      weighIn: { day: "2026-11-02", kg: 56, status: "excluded" },
      refKg: 69.9,
    });
    // Not counted yet: the average stays, but the number typed is what the screen shows first.
    const waiting = await targets(await u.get(TODAY));
    expect(waiting).toMatchObject({ trendKg: 69.9, lastWeighIn: asked.weighIn });
    expect(waiting.recentWeighIns.map((w) => w.kg)).toEqual([70.2, 69.8, 70, 69.6, 69.9, 69.7]);

    await u.post("/api/weigh-ins", { kg: 56, confirm: true });
    const after = await targets(await u.get(TODAY));
    const confirmed = { day: "2026-11-02", kg: 56, status: "confirmed" };
    expect(after).toMatchObject({ trendKg: 56, weighIn: confirmed, lastWeighIn: confirmed });
    expect(after.recentWeighIns.at(-1)).toEqual(confirmed);
    // Like a body edit: the target restarts from 56 kg, as a member who started at 56 kg would.
    const fresh = await targets(
      await (await member(START, { ...near70, weightKg: 56 })).u.get(TODAY),
    );
    // (BMI 18,3 at 56 kg: no deficit any more, so the target goes up, not down.)
    expect(after.targetKcal).toBe(fresh.targetKcal);
    expect(after.maintenanceKcal).toBe(fresh.maintenanceKcal);
    expect(after.macros).toEqual(fresh.macros);
    const changes = (await targetRows(db, u.userId)).filter((r) => r.kind === "goal_change");
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({
      effectiveFrom: "2026-11-02",
      largeChangeDay: "2026-11-02",
      prevTargetKcal: before.targetKcal,
      inputs: { weightKg: 56 },
    });

    // Next morning 56,2 kg is close to the new average: saved without a question.
    clock.now = new Date("2026-11-03T01:00:00Z");
    const next = (await (await u.post("/api/weigh-ins", { kg: 56.2 })).json()) as WeighInRes;
    expect(next).toEqual({ weighIn: { day: "2026-11-03", kg: 56.2, status: "ok" }, refKg: 56 });
  });

  it("recomputes from the weight again when a confirmed day is edited back", async () => {
    const near70 = { ...USER_A, weightKg: 70 };
    const { db, u } = await member(START, near70);
    await db.insert(weighIns).values(
      [70.2, 69.8, 70, 69.6, 69.9, 69.7].map((kg, i) => ({
        userId: u.userId,
        day: addDays("2026-10-27", i),
        kg,
        status: "ok" as const,
      })),
    );
    const before = await targets(await u.get(TODAY));
    await u.post("/api/weigh-ins", { kg: 56, confirm: true });
    const edited = (await (await u.post("/api/weigh-ins", { kg: 69.8 })).json()) as WeighInRes;
    expect(edited.weighIn.status).toBe("ok");
    const after = await targets(await u.get(TODAY));
    expect(after.trendKg).toBe(69.9);
    // From today's average (69,9 kg with the edited day), so within a rounding step of the start.
    expect(Math.abs(after.targetKcal - before.targetKcal)).toBeLessThanOrEqual(10);
    const changes = (await targetRows(db, u.userId)).filter((r) => r.kind === "goal_change");
    expect(changes).toHaveLength(1); // rewritten in place, one row a day
    expect(Number(changes[0]?.inputs.weightKg)).toBeCloseTo(69.9, 1);
  });

  it("keeps a learned maintenance when a jump is confirmed: only the average starts again", async () => {
    const { db, u } = await adjustedOn1123();
    const learned = await targets(await u.get(TODAY));
    const rows = await targetRows(db, u.userId);
    await u.post("/api/weigh-ins", { kg: 66, confirm: true });
    expect(await targetRows(db, u.userId)).toEqual(rows);
    const after = await targets(await u.get(TODAY));
    expect(after).toMatchObject({
      maintenanceKcal: learned.maintenanceKcal,
      trendKg: 66,
      lastWeighIn: { day: "2026-11-23", kg: 66, status: "confirmed" },
    });
  });

  it("rejects weights outside 30–250 kg", async () => {
    const { u } = await member();
    for (const kg of [29.9, 250.5]) {
      const res = await u.post("/api/weigh-ins", { kg });
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual({
        error: "invalid",
        message: "Cân nặng phải từ 30 đến 250 kg",
      });
    }
  });
});

describe("intake from food logs", () => {
  /** USER_A as adjustedOn1123, with `kcal` logged on `days` of the week of 11-16 before 11-23 opens. */
  async function loggedWeek(kcal: number, days: number) {
    const env = await setupApp(START);
    const u = await authed(env.app, env.db, env.clock);
    await u.put("/api/profile", USER_A);
    for (const monday of ["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23"]) {
      if (monday !== "2026-11-02") await seedDays(env.db, u.userId, addDays(monday, -7), 7);
      if (monday === "2026-11-23")
        await env.db.insert(foodLogItems).values(
          Array.from({ length: days }, (_, i) => ({
            id: crypto.randomUUID(),
            userId: u.userId,
            day: addDays("2026-11-16", i),
            loggedAt: new Date(`${addDays("2026-11-16", i)}T05:00:00Z`),
            name: "Cơm nhà",
            quantity: 1,
            kcal,
            proteinG: 30,
            estimate: false,
          })),
        );
      env.clock.now = new Date(`${monday}T01:00:00Z`);
      await u.get(TODAY);
    }
    return { ...env, u };
  }

  it("holds the change when 4+ logged days average over 110 % of the target, as a typed answer would", async () => {
    const { u } = await loggedWeek(3000, 5);
    const t = await targets(await u.get(TODAY));
    expect(t).toMatchObject({
      targetKcal: 2360,
      status: "intake_off",
      intake: {
        week: "2026-11-16",
        answer: null,
        fromLogs: { answer: "more", days: 5, avgKcal: 3000, avgTargetKcal: 2360 },
      },
    });
  });

  it("lets a typed answer overrule the logs", async () => {
    const { u } = await loggedWeek(3000, 5);
    const t = await targets(await u.put("/api/intake", { answer: "about" }));
    expect(t).toMatchObject({ targetKcal: 2240, status: "adjusted" });
    expect(t.intake?.answer).toBe("about");
  });

  it("shows but never applies logs under the target: missed food reads as eating less", async () => {
    const { u } = await loggedWeek(1500, 6);
    const t = await targets(await u.get(TODAY));
    expect(t).toMatchObject({ targetKcal: 2240, status: "adjusted" });
    expect(t.intake?.fromLogs).toMatchObject({ answer: "less", days: 6, avgKcal: 1500 });
  });

  it("reads the week again when a wrong line is deleted after the check-in: the hold lifts", async () => {
    const { db, u } = await loggedWeek(3000, 5);
    expect(await targets(await u.get(TODAY))).toMatchObject({ status: "intake_off" });
    // Monday 07:05: the over-target days were a mistake; with them gone the logs no longer say "more".
    await db
      .update(foodLogItems)
      .set({ deletedAt: new Date("2026-11-23T00:05:00Z") })
      .where(eq(foodLogItems.userId, u.userId));
    const t = await targets(await u.get(TODAY));
    expect(t).toMatchObject({
      targetKcal: 2240,
      status: "adjusted",
      intake: { answer: null, fromLogs: null },
    });
  });

  it("reads the week again when a day is logged after the check-in: the logs' 'more' holds it", async () => {
    const { db, u } = await loggedWeek(3000, 3);
    expect(await targets(await u.get(TODAY))).toMatchObject({
      targetKcal: 2240,
      status: "adjusted",
    });
    // Saturday's dinner, forgotten, logged on Monday morning: 4 days now, all over the target.
    await db.insert(foodLogItems).values({
      id: crypto.randomUUID(),
      userId: u.userId,
      day: "2026-11-21",
      loggedAt: new Date("2026-11-21T12:00:00Z"),
      name: "Cơm nhà",
      quantity: 1,
      kcal: 3000,
      proteinG: 30,
      estimate: false,
    });
    const t = await targets(await u.get(TODAY));
    expect(t).toMatchObject({
      targetKcal: 2360,
      status: "intake_off",
      intake: { answer: null, fromLogs: { answer: "more", days: 4 } },
    });
    // A typed answer still wins, and stays.
    expect(await targets(await u.put("/api/intake", { answer: "about" }))).toMatchObject({
      targetKcal: 2240,
      status: "adjusted",
    });
    expect(await targets(await u.get(TODAY))).toMatchObject({ status: "adjusted" });
  });

  it("does not judge a week with 3 logged days", async () => {
    const { u } = await loggedWeek(3000, 3);
    const t = await targets(await u.get(TODAY));
    expect(t).toMatchObject({ targetKcal: 2240, status: "adjusted" });
    expect(t.intake?.fromLogs).toBeNull();
  });
});

describe("days marked ill or away", () => {
  it("marks and clears today, and Hôm nay's targets carry the mark", async () => {
    const { u } = await member();
    const sick = await targets(await u.put("/api/day-flag", { kind: "sick" }));
    expect(sick.dayFlag).toBe("sick");
    expect((await targets(await u.get(TODAY))).dayFlag).toBe("sick");
    expect((await targets(await u.put("/api/day-flag", { kind: null }))).dayFlag).toBeNull();
    expect((await u.put("/api/day-flag", { kind: "holiday" })).status).toBe(422);
  });

  it("leaves flagged days' weigh-ins out of the weekly check-in", async () => {
    const env = await setupApp(START);
    const u = await authed(env.app, env.db, env.clock);
    await u.put("/api/profile", USER_A);
    for (const monday of ["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23"]) {
      if (monday !== "2026-11-02") await seedDays(env.db, u.userId, addDays(monday, -7), 7);
      if (monday === "2026-11-23")
        // Away the whole last week: too few usable weigh-ins left in the last 7 days.
        await env.db.insert(dayFlags).values(
          Array.from({ length: 7 }, (_, i) => ({
            userId: u.userId,
            day: addDays("2026-11-16", i),
            kind: "travel" as const,
          })),
        );
      env.clock.now = new Date(`${monday}T01:00:00Z`);
      await u.get(TODAY);
    }
    const t = await targets(await u.get(TODAY));
    // Without the flags this week adjusts 2360 → 2240 (adjustedOn1123).
    expect(t.targetKcal).toBe(2360);
    expect(t.status).not.toBe("adjusted");
  });
});

describe("PUT /api/intake", () => {
  it("holds this week's change after an off-target answer about last week, and a later answer restores it", async () => {
    const { db, u } = await adjustedOn1123();
    expect((await targets(await u.get(TODAY))).intake).toEqual({
      week: "2026-11-16",
      answer: null,
      fromLogs: null,
    });

    const more = await targets(await u.put("/api/intake", { answer: "more" }));
    expect(more).toMatchObject({
      targetKcal: 2360,
      status: "intake_off",
      weekChange: null,
      undoable: false,
      intake: { week: "2026-11-16", answer: "more" },
    });
    expect(more.reasons).toContainEqual({
      ruleId: "checkin.intake",
      params: { intake: "nhiều hơn" },
    });

    const about = await targets(await u.put("/api/intake", { answer: "about" }));
    expect(about).toMatchObject({ targetKcal: 2240, status: "adjusted", undoable: true });
    const weekly = (await targetRows(db, u.userId)).filter(
      (r) => r.kind === "weekly" && r.weekStart === "2026-11-23",
    );
    expect(weekly).toHaveLength(1);
    expect(weekly[0]?.inputs.intake).toBe("about");
  });

  it("leaves the off-target week out of the next window", async () => {
    const { db, clock, u } = await adjustedOn1123();
    const off = await targets(await u.put("/api/intake", { answer: "more" }));
    expect(off.status).toBe("intake_off");
    // gainer-undereats: Tiến độ named "weigh more" while the answer, not the weigh-ins, held it.
    const held = async () =>
      ((await (await u.get("/api/progress")).json()) as { projectionHeld: string | null })
        .projectionHeld;
    expect(await held()).toBe("intake");
    await seedDays(db, u.userId, "2026-11-23", 7);
    clock.now = new Date("2026-11-30T01:00:00Z");
    const t = await targets(await u.get(TODAY));
    expect(t).toMatchObject({ targetKcal: 2360, status: "calibrating" });
    // The hold names the off-target week, not "getting to know your body".
    expect(t.reasons).toContainEqual({
      ruleId: "checkin.calibrating",
      // Its 3 settling days are left out too, while its water drains (cutter-steady).
      params: { readyFrom: "2026-12-14", offWeek: "2026-11-16" },
    });
    expect(await held()).toBe("intake");
  });

  it("asks only once this week has a weekly row, and never redoes an undone change", async () => {
    const fresh = await member();
    expect((await targets(await fresh.u.get(TODAY))).intake).toBeNull();
    const early = await fresh.u.put("/api/intake", { answer: "less" });
    expect(early.status).toBe(409);
    expect(await early.json()).toMatchObject({ message: "Chưa có tuần nào để hỏi" });
    expect((await fresh.u.put("/api/intake", { answer: "nope" })).status).toBe(422);

    const { db, u } = await adjustedOn1123();
    await targets(await u.post("/api/targets/undo", {}));
    const t = await targets(await u.put("/api/intake", { answer: "more" }));
    expect(t.targetKcal).toBe(2360);
    expect(t.weekChange).toMatchObject({ undone: true });
    expect(t.intake?.answer).toBe("more");
    const [row] = (await targetRows(db, u.userId)).filter(
      (r) => r.kind === "weekly" && r.weekStart === "2026-11-23",
    );
    expect(row?.status).toBe("adjusted");
    expect(row?.undoneAt).not.toBeNull();
  });

  it("only stores an answer given after a goal change", async () => {
    const { db, clock, u } = await adjustedOn1123();
    clock.now = new Date("2026-11-25T03:00:00Z");
    await u.put("/api/profile", recomp);
    const t = await targets(await u.put("/api/intake", { answer: "more" }));
    expect(t).toMatchObject({
      targetKcal: 2680,
      status: "calibrating",
      intake: { week: "2026-11-16", answer: "more" },
    });
    const [row] = (await targetRows(db, u.userId)).filter(
      (r) => r.kind === "weekly" && r.weekStart === "2026-11-23",
    );
    expect(row).toMatchObject({ status: "adjusted", targetKcal: 2240 });
    const reports = await db.select().from(intakeReports).where(eq(intakeReports.userId, u.userId));
    expect(reports.map((r) => r.weekStart)).toEqual(["2026-11-16"]);
  });
});

describe("POST /api/waist", () => {
  it("stores one waist per local day and asks before a jump of more than 3 cm within 35 days", async () => {
    const { db, clock, u } = await member();
    const waist = async (body: object) => {
      const res = await u.post("/api/waist", body);
      expect(res.status).toBe(200);
      return res.json();
    };
    const logs = () => db.select().from(waistLogs).where(eq(waistLogs.userId, u.userId));

    expect(await waist({ cm: 88 })).toEqual({ saved: true, waist: { day: "2026-11-02", cm: 88 } });
    clock.now = new Date("2026-11-10T01:00:00Z");
    expect(await waist({ cm: 84.5 })).toEqual({
      saved: false,
      previous: { day: "2026-11-02", cm: 88 },
    });
    expect(await logs()).toHaveLength(1);
    expect(await waist({ cm: 84.5, confirm: true })).toEqual({
      saved: true,
      waist: { day: "2026-11-10", cm: 84.5 },
    });
    expect(await waist({ cm: 85 })).toEqual({ saved: true, waist: { day: "2026-11-10", cm: 85 } });
    const rows = await logs();
    expect(rows.filter((r) => r.day === "2026-11-10").map((r) => r.cm)).toEqual([85]);
    expect(rows).toHaveLength(2);
  });

  it("stores a waist without a profile: no baseline to confirm against, no 409 (plan Task 8)", async () => {
    const { db, u } = await member(START, null);
    const res = await u.post("/api/waist", { cm: 88 });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ saved: true, waist: { day: "2026-11-02", cm: 88 } });
    const logs = await db.select().from(waistLogs).where(eq(waistLogs.userId, u.userId));
    expect(logs.map((l) => l.cm)).toEqual([88]);
  });

  it("rejects a waist outside 40–200 cm, a tape no adult reads", async () => {
    const { u } = await member();
    for (const cm of [10, 39.9, 200.5, 300]) {
      const res = await u.post("/api/waist", { cm });
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual({
        error: "invalid",
        message: "Vòng eo phải từ 40 đến 200 cm",
      });
    }
    // Nhập số đo and Hồ sơ hold the same range, the neck its own.
    const measured = await u.post("/api/measurements", {
      entries: [{ site: "waist", readings: [10], confirm: true }],
    });
    expect(measured.status).toBe(422);
    for (const over of [{ waistCm: 10 }, { neckCm: 10 }, { neckCm: 300 }]) {
      const res = await u.put("/api/profile", { ...USER_A, ...over });
      expect(res.status, JSON.stringify(over)).toBe(422);
    }
  });

  it("uses the newest waist log for the lean check", async () => {
    const { db, u } = await member(START, { ...USER_A, weightKg: 68, waistCm: 90 });
    const before = await targets(await u.get(TODAY));
    expect(before.targetKcal).toBe(2240);
    expect(before.macros).toMatchObject({ proteinG: 136, proteinGPerKg: 2 });

    const asked = await u.post("/api/waist", { cm: 85 });
    expect(await asked.json()).toEqual({ saved: false, previous: { day: null, cm: 90 } });
    expect((await u.post("/api/waist", { cm: 85, confirm: true })).status).toBe(200);
    const after = await targets(await u.get(TODAY));
    expect(after.macros).toMatchObject({ proteinG: 163, proteinGPerKg: 2.4 });
    const [profile] = await db.select().from(profiles).where(eq(profiles.userId, u.userId));
    expect(profile?.waistCm).toBe(90);
  });
});

describe("route guards", () => {
  const routes: Array<[string, string, unknown]> = [
    ["GET", TODAY, undefined],
    ["POST", "/api/targets/undo", {}],
    ["POST", "/api/weigh-ins", { kg: 80 }],
    ["DELETE", "/api/weigh-ins/2026-11-02", undefined],
    ["PUT", "/api/intake", { answer: "less" }],
    ["POST", "/api/waist", { cm: 88 }],
  ];

  it("guards the routes", async () => {
    const { app, db, clock } = await setupApp(START);
    for (const [method, path, body] of routes) {
      const res = await app.request(path, {
        method,
        headers: { "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      expect(res.status, `${method} ${path}`).toBe(401);
    }

    const u = await authed(app, db, clock);
    expect((await u.get(TODAY)).status).toBe(409);
    expect((await u.post("/api/weigh-ins", { kg: 80 })).status).toBe(409);
    expect((await u.del("/api/weigh-ins/2026-11-02", undefined)).status).toBe(409);
    const intake = await u.put("/api/intake", { answer: "less" });
    expect(intake.status).toBe(409);
    expect(await intake.json()).toMatchObject({ message: "Cần điền hồ sơ trước" });

    await u.put("/api/profile", USER_A);
    await u.post("/api/screening", {
      answers: { ...screeningAnswers, age: 17 },
      attestedClearance: false,
    });
    for (const [method, path, body] of routes) {
      const res =
        method === "GET"
          ? await u.get(path)
          : await (method === "PUT" ? u.put : method === "DELETE" ? u.del : u.post)(path, body);
      expect(res.status, `${method} ${path}`).toBe(403);
      expect(await res.json()).toEqual({ error: "blocked" });
    }
  });
});
