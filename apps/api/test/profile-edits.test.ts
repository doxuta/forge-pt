import { EQUIPMENT } from "@forge/content";
import { profiles, programs } from "@forge/db";
import {
  addDays,
  type PlannedSession,
  type ProgressView,
  type Reason,
  type TodayTargets,
} from "@forge/engine";
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { contextOf } from "../src/ai/assistant.ts";
import { loadEngineInputs } from "../src/training/assemble.ts";
import { authed, setupApp } from "./utils.ts";

// What a change after onboarding does: answering the health questions again, new training days,
// a small correction in Hồ sơ, and how Tiến độ reads a plan the safety caps changed.

const START = "2026-11-02"; // Monday
const at = (day: string, hhmm = "07:00") => new Date(`${day}T${hhmm}:00+07:00`);

const BASE = {
  sex: "male",
  birthYear: 1998,
  heightCm: 172,
  weightKg: 70,
  waistCm: 82,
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
const WOMAN = { ...BASE, sex: "female", heightCm: 160, weightKg: 68, waistCm: 80 };
const ANS = {
  age: 28,
  exercisesRegularly: true,
  knownDisease: false,
  symptoms: false,
  pregnantOrBreastfeeding: false,
  insulinOrSulfonylurea: false,
  kidneyDisease: false,
};

type Env = Awaited<ReturnType<typeof setupApp>>;
type U = Awaited<ReturnType<typeof authed>>;

async function onboard(env: Env, profile = {}, answers = {}) {
  const u = await authed(env.app, env.db, env.clock);
  await u.post("/api/screening", { answers: { ...ANS, ...answers }, attestedClearance: false });
  expect((await u.put("/api/profile", { ...BASE, ...profile })).status).toBe(200);
  await u.put("/api/equipment", { equipmentIds: EQUIPMENT.map((q) => q.id) });
  expect((await u.post("/api/program", {})).status).toBe(200);
  return u;
}

const today = async (u: U) => (await (await u.get("/api/targets/today")).json()) as TodayTargets;
const rate = (t: { reasons: Reason[] }) => t.reasons.find((r) => r.ruleId === "energy.rate");
const nextPlan = async (u: U) =>
  (
    (await (await u.get("/api/sessions/next")).json()) as {
      slotKey: string;
      plan: PlannedSession;
    }
  ).plan;

/** Weighs in each morning, opening Hôm nay after, so each Monday's check-in runs as in real use. */
async function weighDaily(env: Env, u: U, days: number, kg: (i: number) => number) {
  for (let i = 0; i < days; i++) {
    env.clock.now = at(addDays(START, i), "06:30");
    expect((await u.post("/api/weigh-ins", { kg: Math.round(kg(i) * 100) / 100 })).status).toBe(
      200,
    );
    env.clock.now = at(addDays(START, i));
    await u.get("/api/targets/today");
  }
}

async function train(env: Env, u: U, day: string) {
  env.clock.now = at(day, "18:00");
  const res = await u.get("/api/sessions/next");
  const next = (await res.json()) as { slotKey: string; plan: PlannedSession };
  const id = crypto.randomUUID();
  const iso = (d: Date) => d.toISOString();
  let minute = 1;
  const ops: unknown[] = [
    {
      op: "session.start",
      id,
      slotKey: next.slotKey,
      templateKey: next.plan.templateKey,
      plan: next.plan,
      startedAt: iso(at(day, "18:00")),
    },
    ...next.plan.exercises.flatMap((ex) =>
      ex.sets.map((s, k) => ({
        op: "set.log",
        id: crypto.randomUUID(),
        sessionId: id,
        exerciseId: ex.exerciseId,
        setIndex: k,
        loadKg: s.loadKg ?? 40,
        reps: s.targetReps[1],
        rir: s.targetRir ?? 2,
        pain: null,
        isWarmup: false,
        completedAt: iso(new Date(at(day, "18:00").getTime() + minute++ * 120_000)),
        swappedFrom: null,
      })),
    ),
    {
      op: "session.finish",
      id,
      finishedAt: iso(at(day, "19:10")),
      srpe: 7,
      feeling: "ok",
      jointPain: false,
    },
  ];
  env.clock.now = at(day, "19:15");
  expect((await u.post("/api/sync", { ops })).status).toBe(200);
  return next.plan;
}

describe("answering the health questions again", () => {
  it("returns the newest answers, or null before any", async () => {
    const env = await setupApp(at(START));
    const u = await authed(env.app, env.db, env.clock);
    expect(await (await u.get("/api/screening/latest")).json()).toEqual({ screening: null });
    await u.post("/api/screening", {
      answers: { ...ANS, knownDisease: true },
      attestedClearance: false,
    });
    env.clock.now = at(START, "08:00");
    await u.post("/api/screening", {
      answers: { ...ANS, knownDisease: true },
      attestedClearance: true,
    });
    expect(await (await u.get("/api/screening/latest")).json()).toEqual({
      screening: {
        answers: { ...ANS, knownDisease: true },
        status: "clear",
        limits: expect.objectContaining({ moderateOnly: false }),
        attested: true,
      },
    });
  });

  it("lifts the pregnancy freeze the day it ends: a real cut, a new calibration, no stale pause", async () => {
    const env = await setupApp(at(START));
    const u = await onboard(env, WOMAN, { pregnantOrBreastfeeding: true });
    const frozen = await today(u);
    expect(frozen.status).toBe("paused_screening");
    expect(frozen.targetKcal).toBe(Math.round(frozen.maintenanceKcal / 10) * 10);

    env.clock.now = at("2026-11-11");
    await u.post("/api/screening", { answers: ANS, attestedClearance: false });
    const after = await today(u);
    expect(after.status).toBe("calibrating");
    expect(after.targetKcal).toBeLessThan(frozen.targetKcal);
    expect(rate(after)?.params?.direction).toBe("giảm");
  });

  it("starts the freeze the day it is reported, and leaves the row alone when no target limit moved", async () => {
    const env = await setupApp(at(START));
    const u = await onboard(env, WOMAN);
    const cut = await today(u);
    env.clock.now = at("2026-11-05");
    await u.post("/api/screening", {
      answers: { ...ANS, kidneyDisease: true },
      attestedClearance: false,
    });
    // Only protein reads this answer, on every request: the calibration stays as it was.
    expect((await today(u)).reasons.find((r) => r.ruleId === "checkin.calibrating")).toEqual(
      cut.reasons.find((r) => r.ruleId === "checkin.calibrating"),
    );
    env.clock.now = at("2026-11-06");
    await u.post("/api/screening", {
      answers: { ...ANS, pregnantOrBreastfeeding: true },
      attestedClearance: false,
    });
    const paused = await today(u);
    expect(paused.status).toBe("paused_screening");
    expect(paused.targetKcal).toBeGreaterThan(cut.targetKcal);
  });

  it("a doctor's clearance lifts moderate intensity for the next session", async () => {
    const env = await setupApp(at(START));
    const u = await onboard(env, {}, { knownDisease: true });
    const moderate = async () =>
      (await loadEngineInputs(env.db, u.userId, env.clock.now)).input.moderateOnly;
    expect(await moderate()).toBe(true);
    env.clock.now = at(START, "08:00");
    const answers = { ...ANS, knownDisease: true };
    await u.post("/api/screening", { answers, attestedClearance: true });
    expect(await moderate()).toBe(false);
  });

  it("pregnant on a gain goal: no surplus promised, none handed out by a mid-week change", async () => {
    const env = await setupApp(at(START));
    const gain = { ...WOMAN, goal: "gain", ratePctPerWeek: 0.5 };
    const u = await onboard(env, gain, { pregnantOrBreastfeeding: true });
    const first = await today(u);
    expect(first.targetKcal).toBe(Math.round(first.maintenanceKcal / 10) * 10);
    expect(rate(first)).toEqual({ ruleId: "energy.rate" });

    env.clock.now = at("2026-11-04");
    await u.put("/api/profile", { ...gain, goal: "recomp", ratePctPerWeek: 0 });
    await u.get("/api/targets/today");
    env.clock.now = at("2026-11-05");
    await u.put("/api/profile", { ...gain, ratePctPerWeek: 0.25 });
    const changed = await today(u);
    expect(changed.targetKcal).toBe(first.targetKcal);
    expect(changed.status).toBe("paused_screening");
  });
});

describe("new training days", () => {
  it("switches the program with the profile, and repairs a user already out of step", async () => {
    const env = await setupApp(at(START));
    const u = await onboard(env);
    expect((await nextPlan(u)).templateKey).toBe("ul4");
    await u.put("/api/profile", { ...BASE, daysPerWeek: 5 });
    expect((await nextPlan(u)).templateKey).toBe("ulppl5");
    const active = () =>
      env.db
        .select()
        .from(programs)
        .where(and(eq(programs.userId, u.userId), eq(programs.active, true)));
    expect(await active()).toHaveLength(1);
    const [before] = await active();
    // Nothing to switch: an unrelated save keeps the program and its start.
    env.clock.now = at(START, "08:00");
    await u.put("/api/profile", { ...BASE, daysPerWeek: 5, minutesPerSession: 75 });
    expect((await active())[0]?.id).toBe(before?.id);

    // A profile that says 5 over a plan of 4, as a failed POST left it: the next Lưu repairs it.
    await env.db.update(programs).set({ templateKey: "ul4" }).where(eq(programs.userId, u.userId));
    await u.put("/api/profile", { ...BASE, daysPerWeek: 5, minutesPerSession: 75 });
    expect((await nextPlan(u)).templateKey).toBe("ulppl5");
  });

  it("does not start a program during onboarding: the profile comes first", async () => {
    const env = await setupApp(at(START));
    const u = await authed(env.app, env.db, env.clock);
    await u.post("/api/screening", { answers: ANS, attestedClearance: false });
    await u.put("/api/profile", BASE);
    expect(await env.db.select().from(programs).where(eq(programs.userId, u.userId))).toEqual([]);
  });

  it("keeps the fatigue so far: 4 to 5 days in week 4 does not push the deload out", {
    timeout: 120_000,
  }, async () => {
    const env = await setupApp(at(START));
    const steady = await onboard(env, { level: "advanced" });
    const switcher = await onboard(env, { level: "advanced" });
    const firstDeload: Record<string, string | undefined> = {};
    const train4 = new Set([1, 2, 4, 5]);
    const train5 = new Set([1, 2, 3, 5, 6]);
    for (let i = 0; i < 8 * 7; i++) {
      const day = addDays(START, i);
      const wd = new Date(`${day}T00:00:00Z`).getUTCDay();
      if (i === 21) {
        env.clock.now = at(day);
        await switcher.put("/api/profile", { ...BASE, level: "advanced", daysPerWeek: 5 });
      }
      if (train4.has(wd) && (await train(env, steady, day)).deload) firstDeload.steady ??= day;
      if ((i >= 21 ? train5 : train4).has(wd) && (await train(env, switcher, day)).deload)
        firstDeload.switcher ??= day;
    }
    expect(firstDeload).toEqual({ steady: "2026-12-07", switcher: "2026-12-07" });
  });
});

describe("a correction in Hồ sơ", () => {
  it("a 1 cm height fix on day 18 keeps the first adjustment on its Monday", {
    timeout: 60_000,
  }, async () => {
    const env = await setupApp(at(START));
    const u = await onboard(env);
    await today(u);
    const statuses: Record<string, string> = {};
    for (let i = 0; i < 22; i++) {
      const day = addDays(START, i);
      env.clock.now = at(day, "06:30");
      await u.post("/api/weigh-ins", { kg: Math.round((70 - (0.2 * i) / 7) * 10) / 10 });
      env.clock.now = at(day);
      if (i === 17) await u.put("/api/profile", { ...BASE, heightCm: 173 });
      statuses[day] = (await today(u)).status;
    }
    expect(statuses["2026-11-16"]).toBe("calibrating");
    expect(statuses["2026-11-23"]).not.toBe("calibrating");
  });

  it("a move past the large-change line starts a new calibration", async () => {
    const env = await setupApp(at(START));
    const u = await onboard(env);
    await today(u);
    env.clock.now = at("2026-11-19");
    await u.put("/api/profile", { ...BASE, jobActivity: "heavy" });
    const t = await today(u);
    expect(t.status).toBe("calibrating");
    expect(t.reasons.find((r) => r.ruleId === "checkin.calibrating")?.params?.readyFrom).toBe(
      "2026-12-14",
    );
  });

  it("refuses a height and weight no adult has, and keeps real class III obesity", async () => {
    const env = await setupApp(at(START));
    const u = await authed(env.app, env.db, env.clock);
    for (const pair of [
      { heightCm: 250, weightKg: 30 },
      { heightCm: 100, weightKg: 250 },
      { heightCm: 250, weightKg: 50 },
    ]) {
      const r = await u.put("/api/profile", { ...BASE, ...pair });
      expect(r.status, JSON.stringify(pair)).toBe(422);
      expect(await r.json()).toMatchObject({ error: "invalid", message: expect.any(String) });
    }
    expect((await u.put("/api/profile", { ...BASE, heightCm: 180, weightKg: 250 })).status).toBe(
      200,
    );
  });
});

describe("Tiến độ reads the plan the user is really on", () => {
  const progress = async (u: U) => (await (await u.get("/api/progress")).json()) as ProgressView;

  it("no loss expected of a pregnant user held at maintenance", { timeout: 60_000 }, async () => {
    const env = await setupApp(at(START));
    const u = await onboard(env, WOMAN, { pregnantOrBreastfeeding: true });
    await weighDaily(env, u, 36, () => 68);
    const p = await progress(u);
    expect(p.verdict.kind).toBe("held");
    expect(p.verdict.expectedChange).toBe(0);
    expect(p.ratePctPerWeek).toBe(0);
  });

  it("no loss expected of a cut held under BMI 20", { timeout: 60_000 }, async () => {
    const env = await setupApp(at(START));
    const u = await onboard(env, { ...WOMAN, heightCm: 165, weightKg: 52, waistCm: 66 });
    await weighDaily(env, u, 36, () => 52);
    expect((await progress(u)).verdict.kind).toBe("held");
  });

  it("an insulin user on the capped 0.25 %/week is on track", { timeout: 60_000 }, async () => {
    const env = await setupApp(at(START));
    const u = await onboard(
      env,
      { heightCm: 175, weightKg: 90, waistCm: 98, ratePctPerWeek: 1 },
      { insulinOrSulfonylurea: true },
    );
    await weighDaily(env, u, 36, (i) => 90 - (0.225 * i) / 7);
    const p = await progress(u);
    expect(p.verdict.kind).toBe("fat_loss");
    expect(p.verdict.expectedChange).toBeCloseTo(-0.9, 0);
    expect(p.ratePctPerWeek).toBe(0.25);
  });

  it("an advanced gainer capped at 0.25 %/week is gaining, and the assistant hears the capped rate", {
    timeout: 60_000,
  }, async () => {
    const env = await setupApp(at(START));
    const u = await onboard(env, { goal: "gain", ratePctPerWeek: 0.5, level: "advanced" });
    await weighDaily(env, u, 36, (i) => 70 + (0.175 * i) / 7);
    const p = await progress(u);
    expect(p.verdict.kind).toBe("gain_unknown");
    expect(p.ratePctPerWeek).toBe(0.25);
    const ctx = await contextOf(env.db, u.userId, env.clock.now, undefined);
    expect(ctx).toContain("khoảng 0,25% cân nặng mỗi tuần");
  });
});

describe("a stored row outside today's ranges", () => {
  /** Onboarded under BASE, then the row set as an older rule let it be saved. */
  const withStored = async (old: Partial<typeof profiles.$inferInsert>) => {
    const env = await setupApp(at(START));
    const u = await authed(env.app, env.db, env.clock);
    await u.put("/api/profile", BASE);
    await env.db.update(profiles).set(old).where(eq(profiles.userId, u.userId));
    const { profile } = (await (await u.get("/api/profile")).json()) as {
      profile: Record<string, unknown>;
    };
    return { u, profile };
  };
  const saved = async (r: Response) => {
    expect(r.status, await r.clone().text()).toBe(200);
    return ((await r.json()) as { profile: Record<string, unknown> }).profile;
  };

  it("keeps saving other fields over a neck, a waist or a body pair the new rules refuse", async () => {
    for (const old of [
      { neckCm: 75 },
      { waistCm: 30 },
      { heightCm: 150, weightKg: 240 },
      { neckCm: 15, waistCm: 250, heightCm: 100, weightKg: 150 },
    ]) {
      const { u, profile } = await withStored(old);
      const after = await saved(
        await u.put("/api/profile", { ...profile, goal: "gain", ratePctPerWeek: 0.25 }),
      );
      expect(after).toMatchObject({ ...old, goal: "gain" });
    }
  });

  it("lets the height change while a start weight Hồ sơ no longer shows stays impossible", async () => {
    const { u, profile } = await withStored({ heightCm: 150, weightKg: 240 });
    const after = await saved(await u.put("/api/profile", { ...profile, heightCm: 152 }));
    expect(after).toMatchObject({ heightCm: 152, weightKg: 240 });
  });

  it("still judges what is being changed", async () => {
    const neck = await withStored({ neckCm: 75 });
    expect((await neck.u.put("/api/profile", { ...neck.profile, neckCm: 74 })).status).toBe(422);
    // Cleared is a change the rules allow.
    expect(
      (await saved(await neck.u.put("/api/profile", { ...neck.profile, neckCm: null }))).neckCm,
    ).toBe(null);

    const pair = await withStored({ heightCm: 150, weightKg: 240 });
    expect((await pair.u.put("/api/profile", { ...pair.profile, weightKg: 241 })).status).toBe(422);

    // A fine row cannot be edited into a body no one has, by either number.
    const fine = await withStored({ goal: "lose" });
    expect(
      (await fine.u.put("/api/profile", { ...fine.profile, heightCm: 100, weightKg: 150 })).status,
    ).toBe(422);
    expect(
      (await fine.u.put("/api/profile", { ...fine.profile, weightKg: 240, heightCm: 150 })).status,
    ).toBe(422);
    const tall = await withStored({ heightCm: 150, weightKg: 200 });
    expect((await tall.u.put("/api/profile", { ...tall.profile, heightCm: 130 })).status).toBe(422);
  });
});
