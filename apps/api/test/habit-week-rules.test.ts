import { EQUIPMENT } from "@forge/content";
import { sleepLogs } from "@forge/db";
import type { PlannedSession, ProgressView, SportEntry, TodayTargets } from "@forge/engine";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { Stats } from "../src/routes/progress.ts";
import { authed, setupApp } from "./utils.ts";

// What the weekly screens judge and what a logged sport or sleep may do, through the real routes.

const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+07:00`);

const PROFILE = {
  sex: "male",
  birthYear: 1995,
  heightCm: 172,
  weightKg: 70,
  waistCm: null,
  neckCm: null,
  jobActivity: "sedentary",
  goal: "gain",
  ratePctPerWeek: 0.25,
  level: "novice",
  daysPerWeek: 4,
  minutesPerSession: 60,
  preferredTime: null,
  gymHasAc: null,
};

async function onboard(day: string, name = "habits") {
  const env = await setupApp(at(day, "07:00"));
  const u = await authed(env.app, env.db, env.clock, name);
  expect((await u.put("/api/profile", PROFILE)).status).toBe(200);
  await u.put("/api/equipment", { equipmentIds: EQUIPMENT.map((q) => q.id) });
  expect((await u.post("/api/program", {})).status).toBe(200);
  const json = async <T>(path: string) => (await (await u.get(path)).json()) as T;
  const sync = async (ops: unknown[]) =>
    (await (await u.post("/api/sync", { ops })).json()) as {
      applied: number;
      duplicates: number;
      rejected: Array<{ op: string; error: string }>;
    };
  const train = async (day: string, hhmm = "18:00") => {
    env.clock.now = at(day, hhmm);
    const next = await json<{ slotKey: string; plan: PlannedSession }>("/api/sessions/next");
    const id = crypto.randomUUID();
    const start = at(day, hhmm);
    const r = await sync([
      {
        op: "session.start",
        id,
        slotKey: next.slotKey,
        templateKey: next.plan.templateKey,
        plan: next.plan,
        startedAt: start.toISOString(),
      },
      {
        op: "session.finish",
        id,
        finishedAt: new Date(start.getTime() + 50 * 60_000).toISOString(),
        srpe: 7,
        feeling: "ok",
        jointPain: false,
      },
    ]);
    expect(r.rejected).toEqual([]);
  };
  return { env, u, json, sync, train };
}

const sessionsOf = async (x: Awaited<ReturnType<typeof onboard>>) =>
  (await x.json<ProgressView>("/api/progress")).weekCheck.sessions;

describe("Tuần qua's sessions row", () => {
  it("judges no day before the first program, then only the days it covers", async () => {
    const x = await onboard("2026-11-02");
    const on = async (day: string) => {
      x.env.clock.now = at(day, "09:00");
      return sessionsOf(x);
    };
    expect(await on("2026-11-02")).toEqual({
      mark: "unknown",
      done: 0,
      planned: 4,
      newProgram: true,
    });
    expect((await on("2026-11-05")).mark).toBe("unknown"); // T+3
    expect((await on("2026-11-07")).mark).toBe("low"); // T+5: 4 days of a 4-day plan, nothing done
    expect(await on("2026-11-10")).toEqual({ mark: "low", done: 0, planned: 4 }); // T+8
  });

  it("praises a first session already in a new program's first days", async () => {
    const x = await onboard("2026-11-02");
    await x.train("2026-11-03");
    x.env.clock.now = at("2026-11-05", "09:00");
    expect(await sessionsOf(x)).toMatchObject({ mark: "ok", done: 1 });
  });

  it("does not start over when the schedule changes later", async () => {
    const x = await onboard("2026-10-15");
    x.env.clock.now = at("2026-11-02", "07:00");
    expect((await x.u.put("/api/profile", { ...PROFILE, daysPerWeek: 5 })).status).toBe(200);
    expect((await x.u.post("/api/program", {})).status).toBe(200);
    x.env.clock.now = at("2026-11-03", "07:00");
    // The week before the change is still read at its own plan, and still short.
    expect(await sessionsOf(x)).toEqual({ mark: "low", done: 0, planned: 4 });
    x.env.clock.now = at("2026-11-12", "07:00");
    expect(await sessionsOf(x)).toEqual({ mark: "low", done: 0, planned: 5 });
  });

  it("takes a day's share off the week for a sick day, not the whole week", async () => {
    const x = await onboard("2026-10-05");
    x.env.clock.now = at("2026-10-27", "08:00");
    expect((await x.u.put("/api/day-flag", { kind: "sick" })).status).toBe(200);
    x.env.clock.now = at("2026-11-02", "09:00");
    expect(await sessionsOf(x)).toEqual({ mark: "low", done: 0, planned: 4 });
    expect((await x.json<ProgressView>("/api/progress")).weekCheck.flaggedDays).toBe(1);
  });

  it("agrees with the streak on two sessions in one day", async () => {
    const x = await onboard("2026-10-18");
    for (const [d, h] of [
      ["2026-10-26", "07:00"],
      ["2026-10-26", "18:00"],
      ["2026-10-28", "07:00"],
      ["2026-10-28", "18:00"],
    ] as const)
      await x.train(d, h);
    x.env.clock.now = at("2026-11-02", "09:00");
    const stats = await x.json<Stats>("/api/stats");
    expect(stats.streakWeeks).toBe(1);
    expect(await sessionsOf(x)).toEqual({ mark: "ok", done: 4, planned: 4 });
  });
});

describe("the week streak across a schedule change", () => {
  it("keeps the weeks earned on the plan of their time, and gives none retroactively", async () => {
    const x = await onboard("2026-10-04");
    for (const m of ["2026-10-05", "2026-10-12", "2026-10-19", "2026-10-26"])
      for (const d of [0, 2, 4])
        await x.train(new Date(Date.parse(m) + d * 86_400_000).toISOString().slice(0, 10));
    x.env.clock.now = at("2026-11-02", "09:00");
    const switchTo = async (daysPerWeek: number) => {
      expect((await x.u.put("/api/profile", { ...PROFILE, daysPerWeek })).status).toBe(200);
      expect((await x.u.post("/api/program", {})).status).toBe(200);
      return x.json<Stats>("/api/stats");
    };
    expect((await x.json<Stats>("/api/stats")).streakWeeks).toBe(4);
    expect(await switchTo(5)).toMatchObject({ streakWeeks: 4, weekTarget: 4, planned: 5 });

    // On 5 from the start, 3 a week was never met: moving down to 4 today does not change that.
    const y = await onboard("2026-10-04", "five");
    expect((await y.u.put("/api/profile", { ...PROFILE, daysPerWeek: 5 })).status).toBe(200);
    expect((await y.u.post("/api/program", {})).status).toBe(200);
    for (const m of ["2026-10-05", "2026-10-12"])
      for (const d of [0, 2, 4])
        await y.train(new Date(Date.parse(m) + d * 86_400_000).toISOString().slice(0, 10));
    y.env.clock.now = at("2026-10-26", "09:00");
    expect((await y.json<Stats>("/api/stats")).streakWeeks).toBe(0);
    expect((await y.u.put("/api/profile", { ...PROFILE, daysPerWeek: 4 })).status).toBe(200);
    expect((await y.u.post("/api/program", {})).status).toBe(200);
    expect((await y.json<Stats>("/api/stats")).streakWeeks).toBe(0);
  });

  it("counts a week away that was trained, and it reads met on both screens", async () => {
    const x = await onboard("2026-10-11");
    for (const d of ["2026-10-12", "2026-10-14", "2026-10-16", "2026-10-19", "2026-10-21"])
      await x.train(d);
    await x.train("2026-10-23");
    for (const d of ["2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29"]) await x.train(d);
    x.env.clock.now = at("2026-10-30", "09:00");
    for (const day of ["2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29", "2026-10-30"])
      expect((await x.u.put("/api/day-flag", { kind: "travel", day })).status).toBe(200);
    x.env.clock.now = at("2026-11-02", "09:00");
    expect((await x.json<Stats>("/api/stats")).streakWeeks).toBe(3);
  });
});

describe("the habit pace after a sick stretch", () => {
  it("stops asking once the lowered target is met, and is not a double miss", async () => {
    const a = await onboard("2026-10-18", "a");
    for (const d of ["2026-10-19", "2026-10-21", "2026-10-23"]) await a.train(d);
    a.env.clock.now = at("2026-10-29", "08:00");
    for (const day of ["2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29"])
      await a.u.put("/api/day-flag", { kind: "sick", day });
    const b = await onboard("2026-10-18", "b");
    for (const d of ["2026-10-19", "2026-10-21", "2026-10-23"]) await b.train(d);
    b.env.clock.now = at("2026-10-29", "08:00");
    for (const day of ["2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29"])
      await b.u.put("/api/day-flag", { kind: "sick", day });

    await a.train("2026-10-30");
    a.env.clock.now = at("2026-10-31", "09:00");
    const sat = await a.json<Stats>("/api/stats");
    expect(sat.streakWeeks).toBe(2);
    expect(sat.habit?.expectedToday).toBe(false);

    b.env.clock.now = at("2026-11-01", "09:00");
    const sun = await b.json<Stats>("/api/stats");
    expect(sun.habit).toMatchObject({ missState: "once", expectedToday: true });
  });
});

describe("a logged sport", () => {
  const sport = (startedAt: Date, durationMin = 600, kind = "football") => ({
    op: "sport.log",
    id: crypto.randomUUID(),
    kind,
    startedAt: startedAt.toISOString(),
    durationMin,
    srpe: 7,
    outdoor: true,
  });

  it("can be taken back: targets, minutes and the list all forget it", async () => {
    const x = await onboard("2026-11-04");
    x.env.clock.now = at("2026-11-04", "20:00");
    const base = await x.json<TodayTargets>("/api/targets/today");
    const typo = sport(at("2026-11-04", "08:00"));
    expect(await x.sync([typo])).toMatchObject({ applied: 1, rejected: [] });
    expect((await x.json<TodayTargets>("/api/targets/today")).sportKcal).toBeGreaterThan(5000);
    const { sports } = await x.json<{ sports: SportEntry[] }>("/api/sports");
    expect(sports).toEqual([
      {
        id: typo.id,
        kind: "football",
        startedAt: typo.startedAt,
        durationMin: 600,
      },
    ]);

    const del = { op: "sport.delete", id: typo.id };
    expect(await x.sync([del])).toMatchObject({ applied: 1, rejected: [] });
    expect(await x.json<TodayTargets>("/api/targets/today")).toMatchObject({
      sportKcal: 0,
      targetKcal: base.targetKcal,
    });
    const stats = await x.json<Stats>("/api/stats");
    expect(stats.days.find((d) => d.day === "2026-11-04")?.minutes).toBe(0);
    expect((await x.json<{ sports: SportEntry[] }>("/api/sports")).sports).toEqual([]);

    // A retry finds it gone; the right number can then take the same hours.
    expect(await x.sync([del])).toMatchObject({ applied: 0, duplicates: 1, rejected: [] });
    expect(await x.sync([sport(at("2026-11-04", "08:00"), 60)])).toMatchObject({ applied: 1 });
  });

  it("belongs to its owner: another user cannot delete it", async () => {
    const x = await onboard("2026-11-04");
    x.env.clock.now = at("2026-11-04", "20:00");
    const mine = sport(at("2026-11-04", "08:00"), 60);
    await x.sync([mine]);
    const other = await authed(x.env.app, x.env.db, x.env.clock, "other");
    await other.put("/api/profile", PROFILE);
    const res = await other.post("/api/sync", { ops: [{ op: "sport.delete", id: mine.id }] });
    expect(await res.json()).toMatchObject({
      rejected: [{ id: mine.id, op: "sport.delete", error: "forbidden" }],
    });
    expect((await x.json<{ sports: SportEntry[] }>("/api/sports")).sports).toHaveLength(1);
  });

  it("refuses a second one over the same hours, in a batch or later, and keeps a retry", async () => {
    const x = await onboard("2026-11-04");
    x.env.clock.now = at("2026-11-04", "20:00");
    const first = sport(at("2026-11-04", "07:00"));
    const r = await x.sync([
      first,
      sport(at("2026-11-04", "07:00")),
      sport(at("2026-11-04", "08:00"), 60, "run"),
    ]);
    expect(r.applied).toBe(1);
    expect(r.rejected.map((o) => o.error)).toEqual(["invalid", "invalid"]);
    // Its own retry stays a duplicate, not a clash with itself.
    expect(await x.sync([first])).toMatchObject({ duplicates: 1, rejected: [] });
    // Back to back is two matches.
    expect(await x.sync([sport(at("2026-11-04", "17:00"), 60)])).toMatchObject({ applied: 1 });
    expect(await x.sync([sport(at("2026-11-04", "18:00"), 60)])).toMatchObject({ applied: 1 });
    expect(
      (await x.json<Stats>("/api/stats")).days.find((d) => d.day === "2026-11-04")?.minutes,
    ).toBe(720);
  });
});

describe("POST /api/sleep", () => {
  const post = (x: Awaited<ReturnType<typeof onboard>>, bedTime: string, wakeTime: string) =>
    x.u.post("/api/sleep", { bedTime, wakeTime });

  it("files a wake time still to come under the night before", async () => {
    const x = await onboard("2026-11-04");
    x.env.clock.now = at("2026-11-04", "05:07");
    const res = await post(x, "23:00", "09:00");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ sleep: { day: "2026-11-03", minutes: 600 } });
    expect((await x.json<TodayTargets>("/api/targets/today")).sleepMinutes).toBeNull();
  });

  it("keeps this morning's within an hour of the clock, and leaves a night already logged", async () => {
    const x = await onboard("2026-11-04");
    x.env.clock.now = at("2026-11-04", "06:30");
    expect(await (await post(x, "23:15", "06:45")).json()).toMatchObject({
      sleep: { day: "2026-11-04" },
    });
    // Just after midnight with the day's night already logged: a wake time still to come is
    // refused, and never replaces it.
    x.env.clock.now = at("2026-11-05", "00:20");
    const typo = await post(x, "23:00", "09:00");
    expect(typo.status).toBe(422);
    expect(await typo.json()).toMatchObject({ message: "Giờ dậy chưa tới. Kiểm tra lại giờ dậy." });
    const nights = await x.env.db
      .select({ day: sleepLogs.day, wakeTime: sleepLogs.wakeTime })
      .from(sleepLogs)
      .where(eq(sleepLogs.userId, x.u.userId));
    expect(nights).toEqual([{ day: "2026-11-04", wakeTime: "06:45" }]);
    // A nap already over still rewrites today's row, as the sheet says it will.
    x.env.clock.now = at("2026-11-05", "14:00");
    expect(await (await post(x, "13:00", "13:40")).json()).toMatchObject({
      sleep: { day: "2026-11-05", minutes: 40 },
    });
  });
});
