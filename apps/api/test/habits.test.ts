import { EQUIPMENT } from "@forge/content";
import type { HabitStatus, PlannedSession, WeekStreak } from "@forge/engine";
import { describe, expect, it } from "vitest";
import { USER_A } from "./part2-fixtures.ts";
import { authed, setupApp } from "./utils.ts";

type Env = Awaited<ReturnType<typeof setupApp>>;
type Member = Awaited<ReturnType<typeof authed>>;
type Stats = WeekStreak & { habit: HabitStatus | null };
type IfThen = { ifText: string; thenText: string };
type Plans = { action: IfThen | null; coping: IfThen | null };

const plan: PlannedSession = {
  templateKey: "ul4",
  slotKey: "lower_a",
  nameVi: "Thân dưới A",
  exercises: [],
  estimatedMinutes: 60,
  deload: false,
  reasons: [],
};

async function member(env: Env, name: string, withProgram = true) {
  const u = await authed(env.app, env.db, env.clock, name);
  await u.put("/api/profile", USER_A);
  if (withProgram) {
    await u.put("/api/equipment", { equipmentIds: EQUIPMENT.map((q) => q.id) });
    expect((await u.post("/api/program", {})).status).toBe(200);
  }
  return u;
}

/** Syncs a session started at `startedAt` and leaves it done, abandoned or open; `sets` logged first. */
async function train(u: Member, startedAt: string, end: "done" | "abandoned" | "open", sets = 0) {
  const id = crypto.randomUUID();
  const ops: unknown[] = [
    {
      op: "session.start",
      id,
      slotKey: plan.slotKey,
      templateKey: plan.templateKey,
      plan,
      startedAt,
    },
    ...Array.from({ length: sets }, (_, i) => ({
      op: "set.log",
      id: crypto.randomUUID(),
      sessionId: id,
      exerciseId: "barbell-back-squat",
      setIndex: i,
      loadKg: 60,
      reps: 8,
      rir: 2,
      pain: null,
      isWarmup: false,
      completedAt: new Date(Date.parse(startedAt) + (i + 1) * 180_000).toISOString(),
      swappedFrom: null,
    })),
  ];
  if (end === "done")
    ops.push({
      op: "session.finish",
      id,
      finishedAt: startedAt,
      srpe: 7,
      feeling: "ok",
      jointPain: false,
    });
  // An emergency stop: a cancel ("user") with nothing logged leaves no session to look at.
  if (end === "abandoned")
    ops.push({ op: "session.abandon", id, at: startedAt, reason: "emergency" });
  expect((await u.post("/api/sync", { ops })).status).toBe(200);
}

const stats = async (u: Member) => {
  const res = await u.get("/api/stats");
  expect(res.status).toBe(200);
  return (await res.json()) as Stats;
};

describe("GET /api/stats habit", () => {
  it("adds the never-miss-twice state to /api/stats", async () => {
    // H11: the program starts Monday 2026-10-26, so `since` is 10-27.
    const env = await setupApp(new Date("2026-10-26T03:00:00Z"));
    const u = await member(env, "A");
    env.clock.now = new Date("2026-11-06T02:00:00Z"); // Friday 09:00 +07
    await train(u, "2026-11-02T03:00:00.000Z", "done");

    const once: HabitStatus = {
      expectedToday: true,
      trainedToday: false,
      missState: "once",
      reasons: [{ ruleId: "habit.missed_once" }, { ruleId: "habit.minimum_session" }],
    };
    expect((await stats(u)).habit).toEqual(once);

    // An abandoned session is not a training day.
    await train(u, "2026-11-05T03:00:00.000Z", "abandoned");
    expect((await stats(u)).habit).toEqual(once);

    // A session in progress today counts for the habit, not for the weekly streak.
    await train(u, "2026-11-06T01:00:00.000Z", "open");
    const s = await stats(u);
    expect(s.habit).toEqual({ ...once, expectedToday: false, trainedToday: true });
    expect(s.thisWeekDone).toBe(1);

    const fresh = await member(env, "B", false);
    const none = await stats(fresh);
    expect(none.habit).toBeNull();
    expect(none.weekTarget).toBe(3);
  });

  // Audit 2026-11-11, finding 11: Tuesday's session, left open overnight, was "not trained" on
  // Wednesday, so the reminder said "Hôm nay là ngày tập" as if Tuesday had been missed.
  it("counts a session still open from an earlier day once a set was logged in it", async () => {
    const habitOn = async (tuesday: "done" | "open", sets: number) => {
      const env = await setupApp(new Date("2026-10-26T03:00:00Z"));
      const u = await member(env, "A");
      // Five days a week: after Monday alone, Wednesday is a day to train; after Tuesday too, not yet.
      expect((await u.put("/api/profile", { ...USER_A, daysPerWeek: 5 })).status).toBe(200);
      env.clock.now = new Date("2026-11-10T14:00:00Z"); // Tuesday 21:00 +07
      await train(u, "2026-11-09T13:00:00.000Z", "done");
      await train(u, "2026-11-10T13:00:00.000Z", tuesday, sets);
      env.clock.now = new Date("2026-11-11T02:00:00Z"); // Wednesday 09:00 +07
      return (await stats(u)).habit;
    };
    const finished = await habitOn("done", 2);
    expect(await habitOn("open", 2)).toEqual(finished);
    // Opened to look at the plan, nothing lifted: that day is still not a training day.
    expect(await habitOn("open", 0)).not.toEqual(finished);
  });

  it("never expects a day in a week the streak already counts as met", async () => {
    const env = await setupApp(new Date("2026-10-26T03:00:00Z"));
    const u = await member(env, "A");
    // Two done sessions on Monday 11-02 and one on Tuesday: 3 of 3 for weekStreak. Synced after.
    env.clock.now = new Date("2026-11-03T12:00:00Z");
    for (const at of [
      "2026-11-02T00:00:00.000Z",
      "2026-11-02T11:00:00.000Z",
      "2026-11-03T11:00:00.000Z",
    ])
      await train(u, at, "done");
    for (const day of ["2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07", "2026-11-08"]) {
      env.clock.now = new Date(`${day}T02:00:00Z`); // 09:00 +07
      const s = await stats(u);
      expect(s.thisWeekDone, day).toBeGreaterThanOrEqual(s.weekTarget);
      expect(s.habit, day).toMatchObject({ expectedToday: false, missState: "none" });
    }
  });

  it("expects nothing after a week the streak lowers to 0 for a trip", async () => {
    const env = await setupApp(new Date("2026-11-02T03:00:00Z"));
    const u = await member(env, "A");
    // Synced after: a start over an hour ahead of the server's clock is refused.
    env.clock.now = new Date("2026-11-07T12:00:00Z");
    for (const day of ["2026-11-03", "2026-11-04", "2026-11-06", "2026-11-07"])
      await train(u, `${day}T11:00:00.000Z`, "done");
    // Away Mon 11-09 to Sat 11-14, home on Sunday without a flag.
    for (const date of ["09", "10", "11", "12", "13", "14"]) {
      env.clock.now = new Date(`2026-11-${date}T01:00:00Z`);
      expect((await u.put("/api/day-flag", { kind: "travel" })).status).toBe(200);
    }
    for (const day of ["2026-11-15", "2026-11-16", "2026-11-17"]) {
      env.clock.now = new Date(`${day}T02:00:00Z`); // 09:00 +07, nothing trained since the trip
      const s = await stats(u);
      expect(s.streakWeeks, day).toBe(1);
      expect(s.habit, day).toMatchObject({
        expectedToday: day === "2026-11-17",
        missState: "none",
      });
    }
  });
});

describe("/api/plans", () => {
  it("saves, trims and clears if-then plans", async () => {
    const env = await setupApp(new Date("2026-11-06T02:00:00Z"));
    const u = await member(env, "A", false);
    const put = async (body: unknown) => {
      const res = await u.put("/api/plans", body);
      return { status: res.status, json: (await res.json()) as Plans & { message?: string } };
    };

    const first = await put({
      action: { ifText: " 6:30 gửi xe xong ", thenText: "vào tập ngay" },
      coping: null,
    });
    expect(first.status).toBe(200);
    const saved: Plans = {
      action: { ifText: "6:30 gửi xe xong", thenText: "vào tập ngay" },
      coping: null,
    };
    expect(first.json).toEqual(saved);
    expect(await (await u.get("/api/plans")).json()).toEqual(saved);

    const stripped = await put({
      action: { ifText: "Nếu tan làm muộn", thenText: "thì tập 25 phút." },
      coping: null,
    });
    expect(stripped.json.action).toEqual({ ifText: "tan làm muộn", thenText: "tập 25 phút" });

    const invalid = { error: "invalid", message: "Mỗi ô dài 1–120 ký tự" };
    for (const thenText of ["", "thì .", "x".repeat(121)]) {
      const bad = await put({ action: { ifText: "tan làm", thenText }, coping: null });
      expect(bad.status).toBe(422);
      expect(bad.json).toEqual(invalid);
    }
    // A rejected PUT changes nothing.
    expect(((await (await u.get("/api/plans")).json()) as Plans).action?.ifText).toBe(
      "tan làm muộn",
    );
    expect(
      (await put({ action: { ifText: "x".repeat(120), thenText: "y" }, coping: null })).status,
    ).toBe(200);

    const coping = {
      ifText: "tối đó phải làm muộn",
      thenText: "sáng hôm sau tập buổi ngắn 25 phút",
    };
    const cleared = await put({ action: null, coping });
    expect(cleared.status).toBe(200);
    expect(cleared.json).toEqual({ action: null, coping });
    expect(await (await u.get("/api/plans")).json()).toEqual({ action: null, coping });

    // Only the matching word is stripped, on each side; "!" and "。" end a side too; NFD input works.
    const marks = await put({
      action: { ifText: "thì trời mưa!", thenText: "nếu được thì tập。" },
      coping: { ifText: "Nếu bận".normalize("NFD"), thenText: "Thì tập ngắn".normalize("NFD") },
    });
    expect(marks.json).toEqual({
      action: { ifText: "thì trời mưa", thenText: "nếu được thì tập" },
      coping: { ifText: "bận", thenText: "tập ngắn" },
    });
    for (const action of [
      { ifText: "", thenText: "tập" },
      { ifText: "nếu .", thenText: "tập" },
      { ifText: "tan làm" },
    ]) {
      const bad = await put({ action, coping: null });
      expect(bad.status, JSON.stringify(action)).toBe(422);
    }
    expect((await put({ action: null })).status).toBe(422);

    const other = await member(env, "B", false);
    expect(await (await other.get("/api/plans")).json()).toEqual({ action: null, coping: null });
    expect((await env.app.request("/api/plans")).status).toBe(401);
    const anonymous = await env.app.request("/api/plans", {
      method: "PUT",
      headers: { "content-type": "application/json", origin: "http://localhost:5173" },
      body: JSON.stringify({ action: null, coping: null }),
    });
    expect(anonymous.status).toBe(401);
  });
});
