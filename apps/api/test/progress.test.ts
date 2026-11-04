import { EQUIPMENT, exerciseById } from "@forge/content";
import {
  dayFlags,
  energyTargets,
  programs,
  sessions,
  setLogs,
  waistLogs,
  weighIns,
} from "@forge/db";
import {
  addDays,
  bestOf,
  type FoodDay,
  type PersonalBest,
  type PlannedSession,
  type ProgressView,
  type Reason,
  type WeekStreak,
} from "@forge/engine";
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { Stats } from "../src/routes/progress.ts";
import { adjustedOn1123, seedDays, USER_A } from "./part2-fixtures.ts";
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
    // "user" now cancels a mistaken session outright; an emergency stop is what stays abandoned.
    ops.push({ op: "session.abandon", id: S, at: startedAt, reason: "emergency" });
  const res = await u.post("/api/sync", { ops });
  expect(res.status).toBe(200);
}

/** A done session written straight into the table, from `startedAt` to `finishedAt`. */
async function doneSession(env: Env, u: Member, startedAt: Date, finishedAt = startedAt) {
  const [program] = await env.db
    .select({ id: programs.id })
    .from(programs)
    .where(eq(programs.userId, u.userId));
  await env.db.insert(sessions).values({
    id: crypto.randomUUID(),
    userId: u.userId,
    programId: program!.id,
    templateKey: plan.templateKey,
    slotKey: plan.slotKey,
    status: "done",
    plan,
    startedAt,
    finishedAt,
  });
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
      planned: 4,
      lastWeeks: [
        { week: "2026-09-21", done: 0 },
        { week: "2026-09-28", done: 0 },
        { week: "2026-10-05", done: 0 },
        { week: "2026-10-12", done: 0 },
        { week: "2026-10-19", done: 3 },
        { week: "2026-10-26", done: 1 },
      ],
      habit: expect.objectContaining({ missState: expect.any(String) }),
      days: expect.any(Array),
      measureDue: true,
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
      planned: 4,
      lastWeeks: expect.any(Array),
      habit: expect.objectContaining({ missState: expect.any(String) }),
      days: expect.any(Array),
      measureDue: true,
    });
  });

  it("adds up this week's minutes per day, Monday first: finished sessions and sports", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    await train(u, day("10-23"), "done"); // last week
    const S = crypto.randomUUID();
    const ops = [
      // Tuesday 18:00–18:52 (+07)
      {
        op: "session.start",
        id: S,
        slotKey: "lower_a",
        templateKey: "ul4",
        plan,
        startedAt: "2026-10-27T11:00:00.000Z",
      },
      {
        op: "session.finish",
        id: S,
        finishedAt: "2026-10-27T11:52:00.000Z",
        srpe: 7,
        feeling: "ok",
        jointPain: false,
      },
      // Monday: 90 minutes of football at 19:00, and 20 minutes of running at 06:30 (+07)
      {
        op: "sport.log",
        id: crypto.randomUUID(),
        kind: "football",
        startedAt: "2026-10-26T12:00:00.000Z",
        durationMin: 90,
        srpe: 8,
        outdoor: true,
      },
      {
        op: "sport.log",
        id: crypto.randomUUID(),
        kind: "run",
        startedAt: "2026-10-25T23:30:00.000Z",
        durationMin: 20,
        srpe: 5,
        outdoor: true,
      },
    ];
    expect((await u.post("/api/sync", { ops })).status).toBe(200);
    await train(u, day("10-28"), "open"); // not finished: no minutes yet
    const { days } = (await (await u.get("/api/stats")).json()) as Stats;
    expect(days).toEqual(
      [110, 52, 0, 0, 0, 0, 0].map((minutes, i) => ({ day: addDays("2026-10-26", i), minutes })),
    );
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

  it("keeps the streak through a week marked away, which no longer counts as missed", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    // 3 sessions the week of 12/10, then 1 in a week away (19–25/10) on a 4-day plan.
    for (const d of ["10-12", "10-14", "10-16", "10-20"])
      await doneSession(env, u, new Date(day(d)));
    const streak = async () => ((await (await u.get("/api/stats")).json()) as Stats).streakWeeks;
    expect(await streak()).toBe(0);
    await env.db.insert(dayFlags).values(
      Array.from({ length: 7 }, (_, i) => ({
        userId: u.userId,
        day: addDays("2026-10-19", i),
        kind: "travel" as const,
      })),
    );
    // The week of 12/10, and the one away: its one session is all a week marked through needs.
    expect(await streak()).toBe(2);
  });
});

const progress = async (u: Pick<Member, "get">) => {
  const res = await u.get("/api/progress");
  expect(res.status).toBe(200);
  return (await res.json()) as ProgressView;
};
const ruleIds = (v: ProgressView) => v.reasons.map((r: Reason) => r.ruleId);
const reasonOf = (v: ProgressView, ruleId: string) => v.reasons.find((r) => r.ruleId === ruleId);

describe("GET /api/progress", () => {
  it("logs last night's sleep across midnight and rewrites it on a second log", async () => {
    const env = await setupApp(new Date("2026-11-02T01:00:00Z"));
    const u = await authed(env.app, env.db, env.clock);
    await u.put("/api/profile", USER_A);
    const first = await u.post("/api/sleep", { bedTime: "23:30", wakeTime: "06:15" });
    expect(await first.json()).toEqual({
      sleep: { day: "2026-11-02", bedTime: "23:30", wakeTime: "06:15", minutes: 405 },
    });
    await u.post("/api/sleep", { bedTime: "22:45", wakeTime: "06:15" });
    expect((await progress(u)).sleep).toEqual([
      { day: "2026-11-02", bedTime: "22:45", wakeTime: "06:15", minutes: 450 },
    ]);
    for (const bad of [
      { bedTime: "24:00", wakeTime: "06:00" },
      { bedTime: "23:00", wakeTime: "23:10" },
      { bedTime: "6h", wakeTime: "07:00" },
    ])
      expect((await u.post("/api/sleep", bad)).status).toBe(422);
  });

  it("gives one month of daily food for the calendar, oldest first, up to today", async () => {
    const env = await setupApp(new Date("2026-11-02T12:00:00Z"));
    const u = await authed(env.app, env.db, env.clock);
    await u.put("/api/profile", USER_A);
    await progress(u); // targets start on 2026-11-02
    for (const day of ["2026-11-02", "2026-11-04"]) {
      env.clock.now = new Date(`${day}T12:00:00Z`);
      const op = {
        op: "food.log",
        id: crypto.randomUUID(),
        loggedAt: env.clock.now.toISOString(),
        day,
        foodId: null,
        name: "Cơm nhà",
        size: null,
        quantity: 1,
        kcal: 1800,
        proteinG: 150,
      };
      expect((await u.post("/api/sync", { ops: [op] })).status).toBe(200);
    }
    env.clock.now = new Date("2026-11-05T12:00:00Z");
    const month = async (m: string) => {
      const res = await u.get(`/api/progress/food-month?month=${m}`);
      return { status: res.status, body: (await res.json()) as { days: FoodDay[] } };
    };
    const { status, body } = await month("2026-11");
    expect(status).toBe(200);
    // From the first day with a target to today, nothing after today.
    expect(body.days.map((d) => d.day)).toEqual([
      "2026-11-02",
      "2026-11-03",
      "2026-11-04",
      "2026-11-05",
    ]);
    expect(body.days.map((d) => d.kcal)).toEqual([1800, null, 1800, null]);
    // A month before any target and one after today are empty; a malformed month is refused.
    expect((await month("2026-10")).body.days).toEqual([]);
    expect((await month("2026-12")).body.days).toEqual([]);
    expect((await month("2026-13")).status).toBe(422);
    expect((await month("tháng 11")).status).toBe(422);
  });

  it("counts meals logged for the days before onboarding, which Bữa ăn lists, against the first target", async () => {
    const env = await setupApp(new Date("2026-11-04T05:00:00Z")); // Wed 12:00, first day in Forge
    const u = await authed(env.app, env.db, env.clock);
    await u.put("/api/profile", USER_A);
    const first = await progress(u);
    const meal = (day: string) => ({
      op: "food.log",
      id: crypto.randomUUID(),
      loggedAt: new Date(`${day}T12:00:00+07:00`).toISOString(),
      day,
      foodId: null,
      name: "Cơm nhà",
      size: null,
      quantity: 1,
      kcal: 2000,
      proteinG: 120,
    });
    const back = ["2026-11-03", "2026-11-02", "2026-11-01", "2026-10-31"];
    const res = await u.post("/api/sync", { ops: back.map(meal) });
    expect(await res.json()).toMatchObject({ applied: 4, rejected: [] });
    expect((await u.get("/api/food/day?day=2026-11-01")).status).toBe(200);

    const v = await progress(u);
    expect(v.weekCheck.foodDaysLogged).toBe(4);
    expect(v.foodDays.map((d) => d.day)).toEqual(["2026-11-04", ...back]);
    expect(v.foodDays[1]).toMatchObject({
      kcal: 2000,
      targetKcal: first.foodDays[0].targetKcal,
      targetProteinG: first.foodDays[0].targetProteinG,
    });
    const month = async (m: string) =>
      ((await (await u.get(`/api/progress/food-month?month=${m}`)).json()) as { days: FoodDay[] })
        .days;
    expect((await month("2026-11")).map((d) => [d.day, d.kcal])).toEqual([
      ["2026-11-01", 2000],
      ["2026-11-02", 2000],
      ["2026-11-03", 2000],
      ["2026-11-04", null],
    ]);
    // A day with no meal before the first target stays out.
    expect((await month("2026-10")).map((d) => d.day)).toEqual(["2026-10-31"]);
  });

  it("checks the 7 days before today: food from 4 logged days, sessions, sleep from 3 nights", async () => {
    const env = await setupApp(new Date("2026-11-02T12:00:00Z"));
    const u = await authed(env.app, env.db, env.clock);
    await u.put("/api/profile", USER_A);
    await progress(u); // start row from 2026-11-02
    for (let i = 0; i < 4; i++) {
      env.clock.now = new Date(`${addDays("2026-11-02", i)}T12:00:00Z`);
      const at = env.clock.now.toISOString();
      const ops = [
        {
          op: "food.log",
          id: crypto.randomUUID(),
          loggedAt: at,
          day: addDays("2026-11-02", i),
          foodId: null,
          name: "Cơm nhà",
          size: null,
          quantity: 1,
          kcal: 1800,
          proteinG: 150,
        },
      ];
      expect((await u.post("/api/sync", { ops })).status).toBe(200);
      expect((await u.post("/api/sleep", { bedTime: "00:30", wakeTime: "06:00" })).status).toBe(
        200,
      );
    }
    env.clock.now = new Date("2026-11-06T12:00:00Z");
    const v = await progress(u);
    const target = v.foodDays[0].targetKcal;
    expect(v.weekCheck).toEqual({
      flaggedDays: 0,
      steps: { avg: null, prevAvg: null, diffKcal: null },
      foodDaysLogged: 4,
      kcal: { mark: "low", avg: 1800, target },
      protein: { mark: "ok", avg: 150, target: v.foodDays[0].targetProteinG },
      // No program yet: nothing is planned, so nothing is short.
      sessions: { mark: "unknown", done: 0, planned: 4, newProgram: true },
      sleep: { mark: "low", nights: 4, avgMinutes: 330 },
      checkinStatus: "calibrating",
    });
  });

  it("reads the kidney limit into the week's protein: a ceiling, never low", async () => {
    const env = await setupApp(new Date("2026-11-02T12:00:00Z"));
    const u = await authed(env.app, env.db, env.clock);
    const answers = {
      age: 30,
      exercisesRegularly: true,
      knownDisease: false,
      symptoms: false,
      pregnantOrBreastfeeding: false,
      insulinOrSulfonylurea: false,
      kidneyDisease: true,
    };
    const screened = await u.post("/api/screening", { answers, attestedClearance: false });
    expect(screened.status).toBeLessThan(300);
    await u.put("/api/profile", USER_A);
    await progress(u);
    for (let i = 0; i < 4; i++) {
      env.clock.now = new Date(`${addDays("2026-11-02", i)}T12:00:00Z`);
      const ops = [
        {
          op: "food.log",
          id: crypto.randomUUID(),
          loggedAt: env.clock.now.toISOString(),
          day: addDays("2026-11-02", i),
          foodId: null,
          name: "Cơm nhà",
          size: null,
          quantity: 1,
          kcal: 1800,
          proteinG: 20,
        },
      ];
      expect((await u.post("/api/sync", { ops })).status).toBe(200);
    }
    env.clock.now = new Date("2026-11-06T12:00:00Z");
    expect((await progress(u)).weekCheck.protein).toMatchObject({
      mark: "ok",
      avg: 20,
      ceiling: true,
    });
  });

  it("adds a logged sport's kcal to its own day's target only", async () => {
    const env = await setupApp(new Date("2026-11-03T14:00:00Z")); // Tue 21:00 +07
    const u = await authed(env.app, env.db, env.clock);
    await u.put("/api/profile", USER_A); // 80 kg
    await u.get("/api/targets/today"); // start row from Tuesday
    env.clock.now = new Date("2026-11-04T14:00:00Z"); // Wed 21:00
    const before = (await (await u.get("/api/targets/today")).json()) as {
      sportKcal: number;
      targetKcal: number;
    };
    expect(before.sportKcal).toBe(0);
    const ops = [
      {
        op: "sport.log",
        id: crypto.randomUUID(),
        kind: "football",
        startedAt: "2026-11-04T11:00:00.000Z", // Wed 18:00 +07
        durationMin: 90,
        srpe: 5,
        outdoor: true,
      },
    ];
    expect((await u.post("/api/sync", { ops })).status).toBe(200);
    const after = await (await u.get("/api/targets/today")).json();
    // Casual football 7 MET: 6 × 80 kg × 1.5 h = 720 kcal on top; the base target is unchanged.
    expect(after).toMatchObject({ sportKcal: 720, targetKcal: before.targetKcal });
    const v = await progress(u);
    expect(v.foodDays.map((d) => [d.day, d.targetKcal])).toEqual([
      ["2026-11-04", before.targetKcal + 720],
      ["2026-11-03", before.targetKcal],
    ]);
  });

  it("reads steps against the week before and counts flagged days", async () => {
    const env = await setupApp(new Date("2026-11-02T12:00:00Z"));
    const u = await authed(env.app, env.db, env.clock);
    await u.put("/api/profile", USER_A); // 80 kg
    expect((await u.post("/api/steps", { steps: 9000 })).status).toBe(200);
    expect((await u.post("/api/steps", { steps: 100001 })).status).toBe(422);
    env.clock.now = new Date("2026-11-08T12:00:00Z");
    await u.put("/api/day-flag", { kind: "sick" });
    env.clock.now = new Date("2026-11-09T12:00:00Z");
    await u.post("/api/steps", { steps: 4000 });
    const v = await progress(u);
    // 5,000 fewer steps at 80 kg: 5 × 0.38 × 80 = 152 → 150 kcal a day.
    expect(v.weekCheck.steps).toEqual({ avg: 4000, prevAvg: 9000, diffKcal: -150 });
    expect(v.weekCheck.flaggedDays).toBe(1);
    expect(v.weekCheck.sessions.mark).toBe("unknown");
  });

  it("refuses a sport dated ahead of now or older than a week", async () => {
    const env = await setupApp(new Date("2026-11-04T14:00:00Z"));
    const u = await authed(env.app, env.db, env.clock);
    await u.put("/api/profile", USER_A);
    const sport = (startedAt: string) => ({
      op: "sport.log",
      id: crypto.randomUUID(),
      kind: "football",
      startedAt,
      durationMin: 90,
      srpe: 5,
      outdoor: true,
    });
    const res = await u.post("/api/sync", {
      ops: [sport("2026-11-05T11:00:00.000Z"), sport("2026-10-20T11:00:00.000Z")],
    });
    const body = (await res.json()) as { applied: number; rejected: unknown[] };
    expect(body.applied).toBe(0);
    expect(body.rejected).toHaveLength(2);
    expect(
      ((await (await u.get("/api/targets/today")).json()) as { sportKcal: number }).sportKcal,
    ).toBe(0);
  });

  it("keeps an earlier day's own target after a goal change", async () => {
    const env = await setupApp(new Date("2026-11-02T12:00:00Z"));
    const u = await authed(env.app, env.db, env.clock);
    await u.put("/api/profile", USER_A); // lose
    const monday = (await progress(u)).foodDays[0];
    env.clock.now = new Date("2026-11-04T01:00:00Z");
    expect((await u.put("/api/profile", { ...USER_A, goal: "gain" })).status).toBe(200);
    const v = await progress(u);
    const wednesday = v.foodDays[0];
    expect(wednesday.day).toBe("2026-11-04");
    expect(wednesday.targetKcal).toBeGreaterThan(monday.targetKcal);
    expect(v.foodDays.map((d) => [d.day, d.targetKcal])).toEqual([
      ["2026-11-04", wednesday.targetKcal],
      ["2026-11-03", monday.targetKcal],
      ["2026-11-02", monday.targetKcal],
    ]);
  });

  it("lists each day's food against that day's targets, newest first, from the first target", async () => {
    const env = await setupApp(new Date("2026-11-02T12:00:00Z")); // Mon 19:00 +07
    const u = await authed(env.app, env.db, env.clock);
    await u.put("/api/profile", USER_A);
    const line = (kcal: number, proteinG: number, at: string) => ({
      op: "food.log",
      id: crypto.randomUUID(),
      loggedAt: at,
      day: new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(at)),
      foodId: null,
      name: "Cơm nhà",
      size: null,
      quantity: 1,
      kcal,
      proteinG,
    });
    const first = await progress(u); // writes the start row (effective 2026-11-02)
    const target = {
      kcal: first.foodDays[0].targetKcal,
      proteinG: first.foodDays[0].targetProteinG,
    };
    const sync = async (ops: unknown[]) => {
      const res = await u.post("/api/sync", { ops });
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ rejected: [] });
    };
    await sync([
      line(600, 30.4, "2026-11-02T04:00:00.000Z"),
      line(500, 20, "2026-11-02T11:00:00.000Z"),
    ]);
    env.clock.now = new Date("2026-11-04T01:00:00Z"); // Wed: Tue has no log
    await sync([line(400, 15, "2026-11-04T00:30:00.000Z")]);
    const v = await progress(u);
    expect(v.foodDays).toEqual([
      {
        day: "2026-11-04",
        kcal: 400,
        proteinG: 15,
        approx: false,
        targetKcal: target.kcal,
        targetProteinG: target.proteinG,
      },
      {
        day: "2026-11-03",
        kcal: null,
        proteinG: null,
        approx: false,
        targetKcal: target.kcal,
        targetProteinG: target.proteinG,
      },
      {
        day: "2026-11-02",
        kcal: 1100,
        proteinG: 50.4,
        approx: false,
        targetKcal: target.kcal,
        targetProteinG: target.proteinG,
      },
    ]);
  });

  it("counts a session past midnight on the day it started, in Tuần qua and the week", async () => {
    // Monday 2026-11-09 08:00 +07: the session ran Sunday 23:30 to Monday 00:40.
    const env = await setupApp(new Date("2026-11-09T01:00:00Z"));
    const u = await member(env);
    await doneSession(
      env,
      u,
      new Date("2026-11-08T23:30:00+07:00"),
      new Date("2026-11-09T00:40:00+07:00"),
    );
    expect((await progress(u)).weekCheck.sessions.done).toBe(1);
    const stats = (await (await u.get("/api/stats")).json()) as Stats;
    expect(stats.lastWeeks.at(-2)).toEqual({ week: "2026-11-02", done: 1 });
    expect(stats.thisWeekDone).toBe(0);
  });

  it("judges a new goal only from the switch on: unclear for its first 28 days", {
    timeout: 120_000,
  }, async () => {
    // scratchpad sim/goalflip.ts: 40 mornings of a cut, then a switch to gain on day N.
    const env = await setupApp(new Date("2026-11-02T01:00:00Z"));
    const u = await authed(env.app, env.db, env.clock);
    await u.put("/api/profile", USER_A); // lose 0.5 %/week
    await progress(u); // the start row, 2026-11-02
    const weigh = (day: string, kg: number) =>
      env.db.insert(weighIns).values({ userId: u.userId, day, kg, status: "ok" });
    for (let i = 0; i < 40; i++) {
      const today = addDays("2026-11-02", i);
      await weigh(today, Math.round((80 - 0.08 * i) * 100) / 100);
      // Opened every Monday: the weekly rows keep the lose goal, and the login stays alive.
      env.clock.now = new Date(`${today}T01:00:00Z`);
      if (i % 7 === 0) await progress(u);
      // A body edit while the check-in still calibrates is filed as a goal change too, with the
      // same goal: not a switch.
      if (i === 10) {
        expect((await u.put("/api/profile", { ...USER_A, jobActivity: "light" })).status).toBe(200);
        const rebased = await env.db
          .select({ goal: energyTargets.goal })
          .from(energyTargets)
          .where(and(eq(energyTargets.userId, u.userId), eq(energyTargets.kind, "goal_change")));
        expect(rebased).toEqual([{ goal: "lose" }]);
      }
      // Under 21 days after that edit, the cut is still read across it.
      if (i === 25)
        expect((await progress(u)).verdict).toMatchObject({
          kind: "fat_loss",
          weightChange: expect.any(Number),
        });
    }
    const N = addDays("2026-11-02", 40);
    env.clock.now = new Date(`${addDays(N, -1)}T01:00:00Z`);
    expect((await progress(u)).verdict.kind).toBe("fat_loss");
    env.clock.now = new Date(`${N}T01:00:00Z`);
    const bulk = { ...USER_A, goal: "gain", ratePctPerWeek: 0.25 };
    expect((await u.put("/api/profile", bulk)).status).toBe(200);
    // Read by the gain goal, those four cut weeks would say "not gaining" from day N on.
    for (let k = 0; k <= 28; k++) {
      const today = addDays(N, k);
      env.clock.now = new Date(`${today}T01:00:00Z`);
      await weigh(today, Math.round((76.8 + 0.03 * k) * 100) / 100);
      const { verdict } = await progress(u);
      if (k <= 27) expect(verdict.kind, today).toBe("unclear");
      // Three weeks past the settling week the check-in skips too: the window opens on time.
      else expect(verdict.weightChange, today).not.toBeNull();
    }
  });

  it("restarts the verdict at a new rate, and reads an advanced lifter at the capped rate", async () => {
    const env = await setupApp(new Date("2026-11-02T01:00:00Z"));
    const u = await authed(env.app, env.db, env.clock);
    const bulk = { ...USER_A, level: "advanced", goal: "gain", ratePctPerWeek: 0.5 };
    expect((await u.put("/api/profile", bulk)).status).toBe(200);
    const weigh = (day: string, kg: number) =>
      env.db.insert(weighIns).values({ userId: u.userId, day, kg, status: "ok" });
    let kg = 80;
    for (let i = 0; i < 29; i++, kg += 0.2 / 7) {
      const day = addDays("2026-11-02", i);
      env.clock.now = new Date(`${day}T01:00:00Z`);
      await weigh(day, Math.round(kg * 100) / 100);
    }
    // 0.25 % of 80 kg over the four weeks, not the 0.5 % stored.
    const capped = await progress(u);
    const held = capped.verdict;
    expect(held.weightChange).not.toBeNull();
    expect(held.expectedChange).toBeLessThan(1);
    expect(capped.ratePctPerWeek).toBe(0.25);
    // A new rate on the same goal: the weeks before it are not read by it.
    const slower = { ...bulk, ratePctPerWeek: 0.15 };
    expect((await u.put("/api/profile", slower)).status).toBe(200);
    expect((await progress(u)).verdict.kind).toBe("unclear");
  });

  it("answers 401 without a session", async () => {
    const env = await setupApp(NOW);
    expect((await env.app.request("/api/progress")).status).toBe(401);
  });

  it("answers a new user with body numbers and no trend or projection", async () => {
    const env = await setupApp(new Date("2026-11-02T01:00:00Z"));
    const u = await authed(env.app, env.db, env.clock);
    await u.put("/api/profile", USER_A);
    const v = await progress(u);
    expect(v.weighIns).toEqual([]);
    expect(v.trend).toEqual([]);
    expect(v.rateKgPerWeek).toBeNull();
    expect(v.projection).toBeNull();
    expect(v.body).toEqual({
      bmi: 26.1,
      bmiBand: "obese",
      heightCm: 175,
      whtr: 0.5,
      waistCm: 88,
      waistDay: null,
    });
    expect(v.waist).toEqual([]);
    expect(v.lifts).toEqual([]);
    expect(v.reasons).toContainEqual({ ruleId: "progress.cut_expectation", params: { rate: 0.5 } });
    expect(v.reasons).toContainEqual({ ruleId: "body.waist", params: { cm: 88 } });
    expect(ruleIds(v)).not.toContain("progress.lean_gain_range");
    expect(ruleIds(v)).not.toContain("weight.trend");
    expect(ruleIds(v)).not.toContain("progress.weight_band");
  });

  it("LOW-BMI: shows BMI 19.96 as 19,9 in the low band, never as 20,0 or underweight", async () => {
    const env = await setupApp(new Date("2026-11-02T01:00:00Z"));
    const u = await authed(env.app, env.db, env.clock);
    // 150 cm, 44.9 kg: BMI 19.955, which rounding would show as 20.0 while the cut is held.
    await u.put("/api/profile", { ...USER_A, heightCm: 150, weightKg: 44.9, waistCm: 66 });
    const v = await progress(u);
    expect(v.body).toMatchObject({ bmi: 19.9, bmiBand: "low" });
    expect(v.reasons).toContainEqual({
      ruleId: "body.measures",
      params: { bmi: 19.9, whtr: 0.44 },
    });
  });

  it("cuts the waist-to-height ratio like BMI: 0,4994 shows 0,49, as lean as the engine reads it", async () => {
    const env = await setupApp(new Date("2026-11-02T01:00:00Z"));
    const u = await authed(env.app, env.db, env.clock);
    await u.put("/api/profile", { ...USER_A, heightCm: 158, weightKg: 52, waistCm: 78.9 });
    expect((await progress(u)).body).toMatchObject({ whtr: 0.49 });
    // BMI exactly 25 by hand (64 / 1,6²) is 25,0 and obese, not 24,9.
    await u.put("/api/profile", { ...USER_A, heightCm: 160, weightKg: 64, waistCm: 80 });
    expect((await progress(u)).body).toMatchObject({ bmi: 25, bmiBand: "obese", whtr: 0.5 });
  });

  it("reads the newest waist log and lists every log", async () => {
    const env = await setupApp(new Date("2026-11-23T01:00:00Z"));
    const u = await authed(env.app, env.db, env.clock);
    await u.put("/api/profile", USER_A);
    await env.db.insert(waistLogs).values([
      { userId: u.userId, day: "2026-11-20", cm: 86.5 },
      { userId: u.userId, day: "2026-11-02", cm: 88 },
    ]);
    const v = await progress(u);
    expect(v.body).toMatchObject({ whtr: 0.49, waistCm: 86.5, waistDay: "2026-11-20" });
    expect(v.waist).toEqual([
      { day: "2026-11-02", cm: 88 },
      { day: "2026-11-20", cm: 86.5 },
    ]);
    expect(v.reasons).toContainEqual({ ruleId: "body.waist", params: { cm: 86.5 } });
  });

  it("tells Tuần của bạn this Monday's target change while it stands", async () => {
    const { u } = await adjustedOn1123();
    expect((await progress(u)).weekCheck.targetChange).toEqual({ fromKcal: 2360, toKcal: 2240 });
    // Undone, the old target is back: no change to name.
    expect((await u.post("/api/targets/undo", {})).status).toBe(200);
    expect((await progress(u)).weekCheck).not.toHaveProperty("targetChange");
  });

  it("projects a band only after the first estimate", async () => {
    const { u } = await adjustedOn1123();
    const v = await progress(u);
    expect(v.projection?.map((p) => p.weeks)).toEqual([4, 8, 12]);
    expect(Math.abs((v.projection?.[1]?.mid ?? 0) - 76.6)).toBeLessThanOrEqual(0.1);
    const band = reasonOf(v, "progress.weight_band");
    expect(band?.params).toEqual({
      weeks: 8,
      low: v.projection?.[1]?.low,
      high: v.projection?.[1]?.high,
    });
    expect(ruleIds(v)).toContain("weight.trend");
    expect(v.trend.at(-1)?.day).toBe("2026-11-22");
    expect(v.rateKgPerWeek).not.toBeNull();
    // Every weigh-in from 11-02 to 11-22 is inside the 84-day window.
    expect(v.weighIns).toHaveLength(21);

    // Same user story stopped at 11-16: still calibrating.
    const env = await setupApp(new Date("2026-11-02T01:00:00Z"));
    const w = await authed(env.app, env.db, env.clock);
    await w.put("/api/profile", USER_A);
    for (const monday of ["2026-11-02", "2026-11-09", "2026-11-16"]) {
      if (monday !== "2026-11-02") await seedDays(env.db, w.userId, addDays(monday, -7), 7);
      env.clock.now = new Date(`${monday}T01:00:00Z`);
      await w.get("/api/targets/today");
    }
    const early = await progress(w);
    expect(early.projection).toBeNull();
    // Only the weigh-ins are missing: no held reason to give.
    expect(early.projectionHeld).toBeNull();
    expect(ruleIds(early)).not.toContain("progress.weight_band");
  });

  it("says the target is held by the health questions when there is no projection for that", async () => {
    const env = await setupApp(new Date("2026-11-02T01:00:00Z"));
    const u = await authed(env.app, env.db, env.clock);
    await u.put("/api/profile", USER_A);
    await u.post("/api/screening", {
      answers: {
        age: 30,
        exercisesRegularly: true,
        knownDisease: false,
        symptoms: false,
        pregnantOrBreastfeeding: true,
        insulinOrSulfonylurea: false,
        kidneyDisease: false,
      },
      attestedClearance: false,
    });
    const v = await progress(u);
    expect(v.projection).toBeNull();
    expect(v.projectionHeld).toBe("screening");
  });

  it("keeps weigh-ins and trend points inside the last 84 days", async () => {
    const env = await setupApp(new Date("2027-03-01T01:00:00Z"));
    const u = await authed(env.app, env.db, env.clock);
    await u.put("/api/profile", USER_A);
    await seedDays(env.db, u.userId, "2026-11-02", 120);
    const v = await progress(u);
    const from = addDays("2027-03-01", -83);
    expect(v.weighIns.length).toBeGreaterThan(0);
    expect(v.weighIns.every((w) => w.day >= from)).toBe(true);
    expect(v.weighIns[0]?.day).toBe(from);
    expect(v.trend[0]?.day).toBe(from);
  });

  it("shows a lift's e1RM trend and its next target", async () => {
    const env = await setupApp(new Date("2026-11-01T01:00:00Z"));
    const u = await authed(env.app, env.db, env.clock);
    await u.put("/api/profile", USER_A);
    await u.put("/api/equipment", { equipmentIds: EQUIPMENT.map((q) => q.id) });
    const { programId } = (await (await u.post("/api/program", {})).json()) as {
      programId: string;
    };
    const BENCH = "barbell-bench-press";
    const plan = (slotKey: string): PlannedSession => ({
      templateKey: "ul4",
      slotKey,
      nameVi: slotKey,
      exercises:
        slotKey === "upper_a"
          ? [
              {
                itemKey: "upper_a:0",
                exerciseId: BENCH,
                role: "main",
                sets: [{ targetReps: [6, 10], targetRir: 2, loadKg: 60 }],
                restSec: 180,
                substitutes: [],
                reasons: [],
              },
            ]
          : [],
      estimatedMinutes: 60,
      deload: false,
      reasons: [],
    });
    const days = ["2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05"];
    const slotKeys = ["upper_a", "lower_a", "upper_b", "lower_b"];
    for (const [i, slotKey] of slotKeys.entries()) {
      const id = crypto.randomUUID();
      const startedAt = new Date(`${days[i]}T03:00:00Z`);
      await env.db.insert(sessions).values({
        id,
        userId: u.userId,
        programId,
        templateKey: "ul4",
        slotKey,
        status: "done",
        plan: plan(slotKey),
        startedAt,
        finishedAt: new Date(startedAt.getTime() + 3_600_000),
      });
      if (slotKey === "upper_a")
        await env.db.insert(setLogs).values(
          [
            [BENCH, 60],
            [BENCH, 60],
            ["barbell-row", 80],
          ].map(([exerciseId, loadKg], setIndex) => ({
            id: crypto.randomUUID(),
            userId: u.userId,
            sessionId: id,
            exerciseId: exerciseId as string,
            setIndex,
            loadKg: loadKg as number,
            reps: 8,
            rir: 2,
            pain: null,
            isWarmup: false,
            completedAt: new Date(startedAt.getTime() + (setIndex + 1) * 60_000),
            swappedFrom: null,
          })),
        );
    }
    env.clock.now = new Date("2026-11-06T01:00:00Z");
    const v = await progress(u);
    const bench = v.lifts.find((l) => l.exerciseId === BENCH);
    expect(bench).toBeDefined();
    expect(v.lifts.map((l) => l.exerciseId)).not.toContain("barbell-row");
    expect(bench?.nameVi).toBe(exerciseById(BENCH)?.nameVi);
    expect(bench?.points).toEqual([{ day: "2026-11-02", e1rm: 80 }]);
    expect(bench?.next).not.toBeNull();
    expect(bench?.next?.reps).toHaveLength(2);
    expect(Array.isArray(bench?.next?.reasons)).toBe(true);
    expect(bench?.reason).toEqual({
      ruleId: "progress.e1rm_trend",
      params: { exercise: exerciseById(BENCH)?.nameVi, e1rm: 80 },
    });
    expect(v.reasons).toContainEqual({
      ruleId: "progress.strength_range",
      params: { level: "intermediate", range: "1–4%" },
    });
  });

  it("lists the main lifts in the template's order, whatever order they were done in", async () => {
    const env = await setupApp(new Date("2026-11-01T01:00:00Z"));
    const u = await authed(env.app, env.db, env.clock);
    await u.put("/api/profile", USER_A);
    await u.put("/api/equipment", { equipmentIds: EQUIPMENT.map((q) => q.id) });
    const { programId } = (await (await u.post("/api/program", {})).json()) as {
      programId: string;
    };
    // Each slot's first item is its main lift; insertion order is the template's.
    const MAIN: Record<string, string> = {
      upper_a: "barbell-bench-press",
      lower_a: "barbell-back-squat",
      upper_b: "barbell-row",
      lower_b: "romanian-deadlift",
    };
    for (const [i, slotKey] of ["lower_a", "upper_b", "lower_b", "upper_a"].entries()) {
      const id = crypto.randomUUID();
      const exerciseId = MAIN[slotKey] as string;
      const startedAt = new Date(`2026-11-0${i + 2}T03:00:00Z`);
      await env.db.insert(sessions).values({
        id,
        userId: u.userId,
        programId,
        templateKey: "ul4",
        slotKey,
        status: "done",
        plan: {
          templateKey: "ul4",
          slotKey,
          nameVi: slotKey,
          exercises: [
            {
              itemKey: `${slotKey}:0`,
              exerciseId,
              role: "main",
              sets: [{ targetReps: [6, 10], targetRir: 2, loadKg: 60 }],
              restSec: 180,
              substitutes: [],
              reasons: [],
            },
          ],
          estimatedMinutes: 60,
          deload: false,
          reasons: [],
        },
        startedAt,
        finishedAt: new Date(startedAt.getTime() + 3_600_000),
      });
      await env.db.insert(setLogs).values({
        id: crypto.randomUUID(),
        userId: u.userId,
        sessionId: id,
        exerciseId,
        setIndex: 0,
        loadKg: 60,
        reps: 8,
        rir: 2,
        pain: null,
        isWarmup: false,
        completedAt: new Date(startedAt.getTime() + 60_000),
        swappedFrom: null,
      });
    }
    env.clock.now = new Date("2026-11-06T01:00:00Z");
    const v = await progress(u);
    expect(v.lifts.map((l) => l.exerciseId)).toEqual(Object.values(MAIN));
  });

  it("keeps a main lift's logged points after a mid-session swap (RB-5)", async () => {
    const env = await setupApp(new Date("2026-11-01T01:00:00Z"));
    const u = await authed(env.app, env.db, env.clock);
    await u.put("/api/profile", USER_A);
    await u.put("/api/equipment", { equipmentIds: EQUIPMENT.map((q) => q.id) });
    const { programId } = (await (await u.post("/api/program", {})).json()) as {
      programId: string;
    };
    const BENCH = "barbell-bench-press";
    const id = crypto.randomUUID();
    const startedAt = new Date("2026-11-02T03:00:00Z");
    await env.db.insert(sessions).values({
      id,
      userId: u.userId,
      programId,
      templateKey: "ul4",
      slotKey: "upper_a",
      status: "done",
      plan: {
        templateKey: "ul4",
        slotKey: "upper_a",
        nameVi: "upper_a",
        exercises: [
          {
            itemKey: "upper_a:0",
            exerciseId: BENCH,
            role: "main",
            sets: [{ targetReps: [6, 10], targetRir: 2, loadKg: 62.5 }],
            restSec: 180,
            substitutes: [],
            reasons: [],
          },
        ],
        estimatedMinutes: 60,
        deload: false,
        reasons: [],
      },
      startedAt,
      finishedAt: new Date(startedAt.getTime() + 3_600_000),
    });
    // Two bench sets, then the third swapped to dips (bodyweight, not e1RM-eligible).
    await env.db.insert(setLogs).values(
      (
        [
          [BENCH, 62.5, null],
          [BENCH, 62.5, null],
          ["chest-dip", null, BENCH],
        ] as const
      ).map(([exerciseId, loadKg, swappedFrom], setIndex) => ({
        id: crypto.randomUUID(),
        userId: u.userId,
        sessionId: id,
        exerciseId,
        setIndex,
        loadKg,
        reps: 8,
        rir: 2,
        pain: null,
        isWarmup: false,
        completedAt: new Date(startedAt.getTime() + (setIndex + 1) * 60_000),
        swappedFrom,
      })),
    );
    env.clock.now = new Date("2026-11-06T01:00:00Z");
    const v = await progress(u);
    expect(v.lifts.find((l) => l.exerciseId === BENCH)?.points).toEqual([
      { day: "2026-11-02", e1rm: expect.closeTo(83.3, 1) },
    ]);
    expect(v.lifts.map((l) => l.exerciseId)).not.toContain("chest-dip");
  });

  it("marks the point of a lift Forge lightened on purpose, and the verdict skips it", async () => {
    const env = await setupApp(new Date("2026-11-01T01:00:00Z"));
    const u = await authed(env.app, env.db, env.clock);
    await u.put("/api/profile", USER_A);
    await u.put("/api/equipment", { equipmentIds: EQUIPMENT.map((q) => q.id) });
    const { programId } = (await (await u.post("/api/program", {})).json()) as {
      programId: string;
    };
    const SQUAT = "barbell-back-squat";
    // Two sessions as planned, then the comeback after a break at 0.9 of the load, then the ramp's
    // next session: same eased load, the break named only on the session.
    const ramp = { ruleId: "break.return", params: { days: 16, loadFactor: 0.9 } } as const;
    const done = [
      ["2026-11-02", 45, [], []],
      ["2026-11-04", 45, [], []],
      ["2026-11-06", 40, [ramp], [ramp]],
      ["2026-11-07", 40, [], [ramp]],
    ] as const;
    for (const [d, loadKg, reasons, planReasons] of done) {
      const id = crypto.randomUUID();
      const startedAt = new Date(`${d}T11:00:00Z`);
      await env.db.insert(sessions).values({
        id,
        userId: u.userId,
        programId,
        templateKey: "ul4",
        slotKey: "lower_a",
        status: "done",
        plan: {
          templateKey: "ul4",
          slotKey: "lower_a",
          nameVi: "lower_a",
          exercises: [
            {
              itemKey: "lower_a:0",
              exerciseId: SQUAT,
              role: "main",
              sets: [{ targetReps: [6, 10], targetRir: 2, loadKg }],
              restSec: 180,
              substitutes: [],
              reasons: [...reasons],
            },
          ],
          estimatedMinutes: 60,
          deload: false,
          reasons: [...planReasons],
        },
        startedAt,
        finishedAt: new Date(startedAt.getTime() + 3_600_000),
      });
      await env.db.insert(setLogs).values({
        id: crypto.randomUUID(),
        userId: u.userId,
        sessionId: id,
        exerciseId: SQUAT,
        setIndex: 0,
        loadKg,
        reps: 8,
        rir: 2,
        pain: null,
        isWarmup: false,
        completedAt: new Date(startedAt.getTime() + 60_000),
        swappedFrom: null,
      });
    }
    env.clock.now = new Date("2026-11-08T01:00:00Z");
    const points = (await progress(u)).lifts.find((l) => l.exerciseId === SQUAT)?.points;
    expect(points?.map((p) => [p.day, p.eased ?? false])).toEqual([
      ["2026-11-02", false],
      ["2026-11-04", false],
      ["2026-11-06", true],
      ["2026-11-07", true],
    ]);
  });

  it("never judges the days before the first program as missed sessions", async () => {
    // Onboarded Monday 2026-11-02 08:00 +07, trained Mon, Tue, Thu and Fri at 18:00.
    const env = await setupApp(new Date("2026-11-02T01:00:00Z"));
    const u = await member(env);
    const marks: string[] = [];
    for (let i = 0; i < 7; i++) {
      const d = addDays("2026-11-02", i);
      env.clock.now = new Date(`${d}T01:00:00Z`);
      marks.push((await progress(u)).weekCheck.sessions.mark);
      if ([0, 1, 3, 4].includes(i)) await doneSession(env, u, new Date(`${d}T11:00:00Z`));
    }
    // Day 1 and 2: too early to tell; then on pace every morning of the first week.
    expect(marks).toEqual(["unknown", "unknown", "ok", "ok", "ok", "ok", "ok"]);
    // A new program (days per week changed) on Sunday does not restart the count.
    await u.post("/api/program", {});
    env.clock.now = new Date("2026-11-09T01:00:00Z");
    expect((await progress(u)).weekCheck.sessions).toEqual({ mark: "ok", done: 4, planned: 4 });
  });

  it("paces a program started Wednesday night from its own days", async () => {
    const env = await setupApp(new Date("2026-11-04T13:00:00Z")); // Wed 20:00 +07
    const u = await member(env);
    expect((await progress(u)).weekCheck.sessions).toEqual({
      mark: "unknown",
      done: 0,
      planned: 0,
      daysInPlan: 0,
    });
    for (const d of ["2026-11-05", "2026-11-07"])
      await doneSession(env, u, new Date(`${d}T11:00:00Z`));
    env.clock.now = new Date("2026-11-09T01:00:00Z"); // Monday: Wed to Sun are plan days
    expect((await progress(u)).weekCheck.sessions).toEqual({
      mark: "ok",
      done: 2,
      planned: 2,
      daysInPlan: 5,
    });
  });

  it("explains lean gain only for a gain goal", async () => {
    const env = await setupApp(new Date("2026-11-02T01:00:00Z"));
    const u = await authed(env.app, env.db, env.clock);
    await u.put("/api/profile", { ...USER_A, goal: "gain", ratePctPerWeek: 0.25 });
    const v = await progress(u);
    expect(v.reasons).toContainEqual({
      ruleId: "progress.lean_gain_range",
      params: { rate: 0.25 },
    });
    expect(ruleIds(v)).not.toContain("progress.cut_expectation");
  });

  it("uses the capped rate", async () => {
    const env = await setupApp(new Date("2026-11-02T01:00:00Z"));
    const u = await authed(env.app, env.db, env.clock);
    await u.put("/api/profile", {
      ...USER_A,
      goal: "gain",
      ratePctPerWeek: 0.5,
      level: "advanced",
    });
    const v = await progress(u);
    expect(v.reasons).toContainEqual({
      ruleId: "progress.lean_gain_range",
      params: { rate: 0.25 },
    });
    expect(v.level).toBe("advanced");
  });
});
