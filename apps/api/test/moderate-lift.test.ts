import { EQUIPMENT } from "@forge/content";
import { sessions, setLogs } from "@forge/db";
import { addDays, type PlannedSession } from "@forge/engine";
import { describe, expect, it } from "vitest";
import { authed, setupApp } from "./utils.ts";

const PROFILE = {
  sex: "male",
  birthYear: 1975,
  heightCm: 172,
  weightKg: 75,
  waistCm: 80,
  neckCm: null,
  jobActivity: "sedentary",
  goal: "lose",
  ratePctPerWeek: 0.5,
  level: "novice",
  daysPerWeek: 4,
  minutesPerSession: 60,
  preferredTime: "18:30",
  gymHasAc: true,
};
const ANSWERS = {
  age: 51,
  knownDisease: true,
  symptoms: false,
  pregnantOrBreastfeeding: false,
  insulinOrSulfonylurea: false,
  kidneyDisease: false,
};
const START = "2026-11-02"; // Monday
const at = (day: string) => new Date(`${day}T18:00:00+07:00`);

/** A user on the plan, on a fake clock, finishing whatever the app plans. */
async function user(exercisesRegularly: boolean, attestedClearance: boolean) {
  const env = await setupApp(at(START));
  const u = await authed(env.app, env.db, env.clock);
  const res = await u.post("/api/screening", {
    answers: { ...ANSWERS, exercisesRegularly },
    attestedClearance,
  });
  expect(res.status).toBe(200);
  await u.put("/api/profile", PROFILE);
  await u.put("/api/equipment", { equipmentIds: EQUIPMENT.map((q) => q.id) });
  const { programId } = (await (await u.post("/api/program", {})).json()) as { programId: string };
  const next = async (day: string) => {
    env.clock.now = at(day);
    return ((await (await u.get("/api/sessions/next")).json()) as { plan: PlannedSession }).plan;
  };
  const liftedOn = async (day: string) => {
    env.clock.now = at(day);
    return ((await (await u.get("/api/sessions/next")).json()) as { moderateLifted: boolean })
      .moderateLifted;
  };
  const train = async (day: string, pain: number | null = null) => {
    const plan = await next(day);
    const id = crypto.randomUUID();
    await env.db.insert(sessions).values({
      id,
      userId: u.userId,
      programId,
      templateKey: plan.templateKey,
      slotKey: plan.slotKey,
      status: "done",
      plan,
      deload: plan.deload,
      startedAt: at(day),
      finishedAt: new Date(at(day).getTime() + 3_600_000),
    });
    const rows = plan.exercises.flatMap((e) =>
      e.sets.map((s, i) => ({
        id: crypto.randomUUID(),
        userId: u.userId,
        sessionId: id,
        exerciseId: e.exerciseId,
        setIndex: i,
        loadKg: e.role === "plyo" ? null : (s.loadKg ?? 30),
        reps: s.targetReps[0],
        rir: s.targetRir,
        pain: i === 0 ? pain : null,
        isWarmup: false,
        completedAt: at(day),
        swappedFrom: null,
      })),
    );
    await env.db.insert(setLogs).values(rows);
    return plan;
  };
  return { next, train, liftedOn };
}

const said = (p: PlannedSession) => p.reasons.some((r) => r.ruleId === "screening.moderate_lifted");
const hardest = (p: PlannedSession) =>
  Math.min(...p.exercises.flatMap((e) => e.sets.flatMap((s) => s.targetRir ?? [])));
/** Monday and Thursday of week `w` (0 = START's). */
const days = (w: number) => [addDays(START, 7 * w), addDays(START, 7 * w + 3)];

describe("the cleared non-exerciser's moderate limit", () => {
  it("ends after 8 regular weeks, says so once, comes back with new pain", {
    timeout: 300_000,
  }, async () => {
    const { next, train, liftedOn } = await user(false, true);
    const before: PlannedSession[] = [];
    for (let w = 0; w < 8; w++) for (const d of days(w)) before.push(await train(d));
    for (const p of before) {
      expect(hardest(p)).toBeGreaterThanOrEqual(3);
      expect(p.exercises.some((e) => e.role === "plyo")).toBe(false);
      expect(said(p)).toBe(false);
    }

    // Monday of week 9: 8 whole weeks in. Asking twice says it twice; a finished session ends it.
    const monday = days(8)[0] as string;
    expect(await liftedOn(addDays(monday, -1))).toBe(false);
    expect(await liftedOn(monday)).toBe(true);
    expect(said(await next(monday))).toBe(true);
    expect(said(await next(monday))).toBe(true);
    const after: PlannedSession[] = [await train(monday)];
    for (const d of [days(8)[1] as string, ...days(9), ...days(10)]) after.push(await train(d));
    expect(after.slice(1).filter(said)).toEqual([]);
    expect(Math.min(...after.map(hardest))).toBeLessThan(3);
    expect(after.some((p) => p.exercises.some((e) => e.role === "plyo"))).toBe(true);

    // New pain: moderate again for 14 days, then said again, once.
    const painDay = days(11)[0] as string;
    await train(painDay, 6);
    const held = await next(addDays(painDay, 3));
    expect(hardest(held)).toBeGreaterThanOrEqual(3);
    expect(said(held)).toBe(false);
    await train(addDays(painDay, 3));
    expect(hardest(await next(addDays(painDay, 13)))).toBeGreaterThanOrEqual(3);
    const back = addDays(painDay, 14);
    expect(said(await train(back))).toBe(true);
    expect(said(await next(addDays(back, 3)))).toBe(false);
  });

  it("stays for a regular exerciser with a known disease and no clearance", {
    timeout: 300_000,
  }, async () => {
    const { next, train } = await user(true, false);
    for (let w = 0; w < 9; w++) for (const d of days(w)) await train(d);
    for (const d of days(9)) {
      const p = await next(d);
      expect(hardest(p)).toBeGreaterThanOrEqual(3);
      expect(said(p)).toBe(false);
    }
  });
});
