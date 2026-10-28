import { EQUIPMENT, exerciseById } from "@forge/content";
import { bestOf, type PersonalBest, type PlannedSession, type WeekStreak } from "@forge/engine";
import { describe, expect, it } from "vitest";
import { authed, setupApp } from "./utils.ts";

const profile = {
  sex: "male",
  birthYear: 2003,
  heightCm: 172.5,
  weightKg: 68.4,
  waistCm: 80,
  neckCm: null,
  jobActivity: "sedentary",
  goal: "recomp",
  ratePctPerWeek: 0,
  level: "intermediate",
  daysPerWeek: 4,
  minutesPerSession: 60,
  preferredTime: "18:30",
  gymHasAc: true,
};

const plan: PlannedSession = {
  templateKey: "ul4",
  slotKey: "lower_a",
  nameVi: "Thân dưới A",
  exercises: [],
  estimatedMinutes: 60,
  deload: false,
  reasons: [],
};

// 2026-10-28 is a Wednesday in Vietnam; the week started Monday 2026-10-26.
const NOW = new Date("2026-10-28T05:00:00Z");
const day = (d: string) => `2026-${d}T03:00:00.000Z`;

type Env = Awaited<ReturnType<typeof setupApp>>;

async function member(env: Env, name = "Tài", withProfile = true) {
  const u = await authed(env.app, env.db, env.clock, name);
  if (withProfile) {
    await u.put("/api/profile", profile);
    await u.put("/api/equipment", { equipmentIds: EQUIPMENT.map((q) => q.id) });
    await u.post("/api/program", {});
  }
  return u;
}

type Member = Awaited<ReturnType<typeof member>>;

/** Starts a session at `startedAt`, logs `sets` ([load, reps, rir, warmup?]) and ends it as `end`. */
async function train(
  u: Member,
  startedAt: string,
  end: "done" | "abandoned" | "open",
  sets: Array<[number, number, number, boolean?]> = [],
  exerciseId = "barbell-back-squat",
) {
  const S = crypto.randomUUID();
  const ops: unknown[] = [
    {
      op: "session.start",
      id: S,
      slotKey: plan.slotKey,
      templateKey: plan.templateKey,
      plan,
      startedAt,
    },
    ...sets.map(([loadKg, reps, rir, isWarmup], setIndex) => ({
      op: "set.log",
      id: crypto.randomUUID(),
      sessionId: S,
      exerciseId,
      setIndex,
      loadKg,
      reps,
      rir,
      pain: null,
      isWarmup: isWarmup ?? false,
      completedAt: startedAt,
      swappedFrom: null,
    })),
  ];
  if (end === "done")
    ops.push({
      op: "session.finish",
      id: S,
      finishedAt: startedAt,
      srpe: 7,
      feeling: "ok",
      jointPain: false,
    });
  if (end === "abandoned")
    ops.push({ op: "session.abandon", id: S, at: startedAt, reason: "user" });
  const res = await u.post("/api/sync", { ops });
  expect(res.status).toBe(200);
}

const records = async (u: Member) =>
  ((await (await u.get("/api/records")).json()) as { records: PersonalBest[] }).records;

describe("GET /api/records", () => {
  it("answers 401 without a session", async () => {
    const env = await setupApp(NOW);
    expect((await env.app.request("/api/records")).status).toBe(401);
    expect((await env.app.request("/api/stats")).status).toBe(401);
  });

  it("returns what bestOf computes for the synced working sets, warm-ups excluded", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    await train(u, day("10-26"), "done", [
      [60, 10, 5, true],
      [100, 5, 2],
      [90, 8, 1],
    ]);
    const set = (loadKg: number, reps: number, rir: number) => ({
      id: "x",
      sessionId: "x",
      exerciseId: "barbell-back-squat",
      setIndex: 0,
      loadKg,
      reps,
      rir,
      pain: null,
      isWarmup: false,
      completedAt: day("10-26"),
    });
    const expected = bestOf(exerciseById("barbell-back-squat")!, [set(100, 5, 2), set(90, 8, 1)]);
    expect(await records(u)).toEqual([expected]);
    expect(expected?.kind).toBe("e1rm");
  });

  it("counts sets of abandoned sessions but not of unfinished ones", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    await train(u, day("10-25"), "abandoned", [[80, 5, 2]]);
    await train(u, day("10-26"), "open", [[200, 5, 0]]);
    const list = await records(u);
    expect(list).toHaveLength(1);
    expect(list[0]?.value).toBeCloseTo(80 * (1 + 7 / 30));
  });

  it("never shows another user's records", async () => {
    const env = await setupApp(NOW);
    const a = await member(env, "A");
    const b = await member(env, "B");
    await train(a, day("10-26"), "done", [[100, 5, 2]]);
    expect(await records(b)).toEqual([]);
    expect(await records(a)).toHaveLength(1);
  });
});

describe("GET /api/stats", () => {
  it("counts 3 done sessions last week plus 1 this week against a 4-day plan as a 1-week streak", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    for (const d of ["10-19", "10-21", "10-23"]) await train(u, day(d), "done");
    await train(u, day("10-26"), "done");
    const res = await u.get("/api/stats");
    expect(res.status).toBe(200);
    expect((await res.json()) as WeekStreak).toEqual({
      streakWeeks: 1,
      thisWeekDone: 1,
      weekTarget: 3,
      totalDone: 4,
    });
  });

  it("ignores abandoned and unfinished sessions", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    await train(u, day("10-26"), "abandoned");
    await train(u, day("10-27"), "open");
    expect(await (await u.get("/api/stats")).json()).toEqual({
      streakWeeks: 0,
      thisWeekDone: 0,
      weekTarget: 3,
      totalDone: 0,
    });
  });

  it("does not count another user's sessions", async () => {
    const env = await setupApp(NOW);
    const a = await member(env, "A");
    const b = await member(env, "B");
    await train(a, day("10-26"), "done");
    expect(((await (await b.get("/api/stats")).json()) as WeekStreak).totalDone).toBe(0);
  });

  it("answers 409 without a profile", async () => {
    const env = await setupApp(NOW);
    const u = await member(env, "Mới", false);
    expect((await u.get("/api/stats")).status).toBe(409);
  });
});
