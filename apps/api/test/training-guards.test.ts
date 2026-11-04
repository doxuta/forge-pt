import { EQUIPMENT } from "@forge/content";
import { programs, sessions } from "@forge/db";
import {
  buildSession,
  type PlannedSession,
  type SessionDetail,
  type SyncResult,
  type WeekOverview,
} from "@forge/engine";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { Stats } from "../src/routes/progress.ts";
import { loadEngineInputs } from "../src/training/assemble.ts";
import { authed, setupApp } from "./utils.ts";

// What a phone clock set wrong, a session left open, a reopen, a lighter last set, an undone swap,
// pain on every lift and a mid-week deload do to the plan and to Tuần (demo-scenario findings).

const PROFILE = {
  sex: "male",
  birthYear: 1998,
  heightCm: 172,
  weightKg: 70,
  waistCm: null,
  neckCm: null,
  jobActivity: "sedentary",
  goal: "recomp",
  ratePctPerWeek: 0,
  level: "intermediate",
  daysPerWeek: 4,
  minutesPerSession: 60,
  preferredTime: null,
  gymHasAc: true,
};

/** Vietnam local `hh:mm` on `day`. */
const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+07:00`);
const iso = (d: Date) => d.toISOString();
type Next = { slotKey: string; plan: PlannedSession };
type Set = {
  kg: number | null;
  reps?: number;
  pain?: number;
  exerciseId?: string;
  swappedFrom?: string;
};

async function lifter(start: Date, declared: unknown[] = []) {
  const env = await setupApp(start);
  const u = await authed(env.app, env.db, env.clock);
  expect((await u.put("/api/profile", PROFILE)).status).toBe(200);
  await u.put("/api/equipment", { equipmentIds: EQUIPMENT.map((q) => q.id) });
  if (declared.length)
    expect((await u.put("/api/declared-loads", { items: declared })).status).toBe(200);
  expect((await u.post("/api/program", {})).status).toBe(200);
  const sync = async (...ops: unknown[]) =>
    (await (await u.post("/api/sync", { ops })).json()) as SyncResult;
  const json = async <T>(path: string) => (await (await u.get(path)).json()) as T;
  const next = () => json<Next>("/api/sessions/next");
  const inputs = () => loadEngineInputs(env.db, u.userId, env.clock.now);
  const setOp = (sessionId: string, exerciseId: string, i: number, v: Set, when: Date) => ({
    op: "set.log",
    id: crypto.randomUUID(),
    sessionId,
    exerciseId: v.exerciseId ?? exerciseId,
    setIndex: i,
    loadKg: v.kg,
    reps: v.reps ?? 8,
    rir: 2,
    pain: v.pain ?? null,
    painKind: v.pain ? "acute" : null,
    isWarmup: false,
    completedAt: iso(when),
    swappedFrom: v.swappedFrom ?? null,
  });
  /**
   * Starts the next session at `start`, logs each planned set (2 minutes apart, the clock moving
   * with them) through `load`, and taps "Kết thúc" at `end` unless it is null.
   */
  async function train(
    start: Date,
    end: Date | null,
    load: (exerciseId: string, i: number, planned: number | null) => Set | null = (_e, _i, p) => ({
      kg: p ?? 40,
    }),
    finish: { feeling?: string; jointPain?: boolean } = {},
  ) {
    env.clock.now = start;
    const n = await next();
    const id = crypto.randomUUID();
    const ops: unknown[] = [
      {
        op: "session.start",
        id,
        slotKey: n.slotKey,
        templateKey: "ul4",
        plan: n.plan,
        startedAt: iso(start),
      },
    ];
    let t = start.getTime();
    for (const ex of n.plan.exercises)
      for (const [i, s] of ex.sets.entries()) {
        const v = load(ex.exerciseId, i, s.loadKg);
        if (!v) continue;
        t += 120_000;
        ops.push(setOp(id, ex.exerciseId, i, v, new Date(t)));
      }
    env.clock.now = new Date(t);
    const res = await sync(...ops);
    expect(res.rejected).toEqual([]);
    if (end) {
      env.clock.now = end;
      const done = await sync({
        op: "session.finish",
        id,
        finishedAt: iso(end),
        srpe: 7,
        feeling: finish.feeling ?? "ok",
        jointPain: finish.jointPain ?? false,
      });
      expect(done.applied).toBe(1);
    }
    return { id, n, lastSetAt: new Date(t) };
  }
  return { env, u, sync, json, next, inputs, setOp, train };
}

const startOp = (id: string, n: Next, startedAt: Date) => ({
  op: "session.start",
  id,
  slotKey: n.slotKey,
  templateKey: "ul4",
  plan: n.plan,
  startedAt: iso(startedAt),
});

describe("times a phone sends", () => {
  it("takes a clock up to an hour ahead as now, refuses one further ahead, and never stores minutes below 0", async () => {
    const L = await lifter(at("2026-11-02", "18:00"));
    const n = await L.next();
    const fast = crypto.randomUUID();
    const year = crypto.randomUUID();
    const r = await L.sync(
      startOp(fast, n, at("2026-11-02", "18:30")),
      startOp(year, n, at("2027-11-02", "18:00")),
      L.setOp(fast, "barbell-bench-press", 0, { kg: 40, pain: 6 }, at("2099-01-01", "00:00")),
      L.setOp(fast, "barbell-bench-press", 0, { kg: 40 }, at("2026-11-02", "18:20")),
    );
    expect(r.rejected.map((x) => [x.op, x.error])).toEqual([
      ["session.start", "invalid"],
      ["set.log", "invalid"],
    ]);
    const d = await L.json<SessionDetail>(`/api/sessions/${fast}`);
    expect(d.startedAt).toBe(iso(at("2026-11-02", "18:00")));
    expect(d.logs[0]?.completedAt).toBe(iso(at("2026-11-02", "18:00")));

    // "Kết thúc" from a clock years behind: the session ends as it started, never at -3,598,442.
    L.env.clock.now = at("2026-11-02", "18:40");
    const f = { op: "session.finish", id: fast, srpe: 6, feeling: "ok", jointPain: false };
    expect((await L.sync({ ...f, finishedAt: iso(at("2020-01-01", "00:00")) })).applied).toBe(1);
    const week = await L.json<WeekOverview>("/api/week");
    expect(week.sessions.find((s) => s.id === fast)?.minutes).toBe(0);
    const stats = await L.json<Stats>("/api/stats");
    expect(stats.days.find((x) => x.day === "2026-11-02")?.minutes).toBe(0);
  });

  it("counts a same-day reopen's pause out of the minutes (07:00–08:00, reopened 20:00, done 20:05)", async () => {
    const L = await lifter(at("2026-11-02", "06:00"));
    const s = await L.train(at("2026-11-02", "07:00"), at("2026-11-02", "08:00"));
    L.env.clock.now = at("2026-11-02", "20:00");
    const reopen = { op: "session.reopen", id: s.id, at: iso(at("2026-11-02", "20:00")) };
    expect((await L.sync(reopen)).applied).toBe(1);
    L.env.clock.now = at("2026-11-02", "20:05");
    const done = await L.sync({
      op: "session.finish",
      id: s.id,
      finishedAt: iso(at("2026-11-02", "20:05")),
      srpe: 7,
      feeling: "ok",
      jointPain: false,
    });
    expect(done.applied).toBe(1);
    const week = await L.json<WeekOverview>("/api/week");
    expect(week.sessions.find((x) => x.id === s.id)?.minutes).toBe(65);
    const stats = await L.json<Stats>("/api/stats");
    expect(stats.days.find((x) => x.day === "2026-11-02")?.minutes).toBe(65);
    const d = await L.json<SessionDetail>(`/api/sessions/${s.id}`);
    expect(d.startedAt).toBe(iso(at("2026-11-02", "07:00")));
    expect(d.pausedMs).toBe(12 * 3_600_000);
  });

  it("ends a session left open overnight with its last set, not at the next morning's tap", async () => {
    const L = await lifter(at("2026-11-02", "06:00"));
    const s = await L.train(at("2026-11-02", "18:00"), null);
    // A pain picked after the last set goes with "Kết thúc", dated at the tap: still the last set's.
    L.env.clock.now = at("2026-11-03", "09:00");
    const pain = {
      ...L.setOp(s.id, "barbell-bench-press", 0, { kg: null, reps: 0, pain: 4 }, L.env.clock.now),
      isWarmup: true,
      rir: null,
    };
    const end = {
      op: "session.finish",
      id: s.id,
      finishedAt: iso(L.env.clock.now),
      srpe: 7,
      feeling: "ok",
      jointPain: false,
    };
    expect((await L.sync(pain, end)).applied).toBe(2);
    const d = await L.json<SessionDetail>(`/api/sessions/${s.id}`);
    expect(d.finishedAt).toBe(iso(new Date(s.lastSetAt.getTime() + 5 * 60_000)));
    const minutes =
      Math.round((s.lastSetAt.getTime() - at("2026-11-02", "18:00").getTime()) / 60_000) + 5;
    expect(minutes).toBeLessThan(120);
    const week = await L.json<WeekOverview>("/api/week");
    expect(week.sessions.find((x) => x.id === s.id)?.minutes).toBe(minutes);
  });
});

describe("a session its phone lost", () => {
  it("is closed by the next day's start: abandoned at its last set, or gone with nothing logged", async () => {
    const L = await lifter(at("2026-11-02", "06:00"));
    const lost = await L.train(at("2026-11-02", "18:00"), null);
    const empty = crypto.randomUUID();
    L.env.clock.now = at("2026-11-02", "18:50");
    expect((await L.sync(startOp(empty, await L.next(), at("2026-11-02", "18:50")))).applied).toBe(
      1,
    );
    // Same day: both stay, a phone may still be on them.
    expect((await L.json<SessionDetail>(`/api/sessions/${lost.id}`)).status).toBe("in_progress");

    L.env.clock.now = at("2026-11-03", "18:00");
    const today = crypto.randomUUID();
    expect((await L.sync(startOp(today, await L.next(), at("2026-11-03", "18:00")))).applied).toBe(
      1,
    );
    const d = await L.json<SessionDetail>(`/api/sessions/${lost.id}`);
    expect(d.status).toBe("abandoned");
    expect(d.finishedAt).toBe(iso(lost.lastSetAt));
    expect((await L.u.get(`/api/sessions/${empty}`)).status).toBe(404);
    // Its sets now count for the records.
    const { records } = await L.json<{ records: unknown[] }>("/api/records");
    expect(records.length).toBeGreaterThan(0);
    expect((await L.json<SessionDetail>(`/api/sessions/${today}`)).status).toBe("in_progress");
  });
});

describe("the load the next session holds", () => {
  const declared = [{ exerciseId: "barbell-bench-press", loadKg: 60, reps: 8 }];
  const bench = (first: "light" | "heavy") =>
    async function run() {
      const L = await lifter(at("2026-11-02", "06:00"), declared);
      let planned = 0;
      await L.train(at("2026-11-02", "18:00"), at("2026-11-02", "19:00"), (ex, i, p) => {
        if (ex !== "barbell-bench-press") return { kg: p ?? 40 };
        planned = p as number;
        const light = first === "light" ? i === 0 : i === 2;
        return { kg: light ? Math.round(planned * 0.72) : planned };
      });
      const { input } = await L.inputs();
      return { planned, held: input.lastPerformance.get("barbell-bench-press")?.loadKg };
    };

  it("is the load most working sets were done at, not a lighter last set (62,5 → 45 was)", async () => {
    const { planned, held } = await bench("heavy")();
    expect(planned).toBeGreaterThan(0);
    expect(held).toBe(planned);
  });

  it("does not depend on the order the sets were logged", async () => {
    const { planned, held } = await bench("light")();
    expect(held).toBe(planned);
  });
});

describe("a swap undone in the session", () => {
  it("is no swap: the item keeps the planned lift", async () => {
    const L = await lifter(at("2026-11-02", "06:00"));
    const s = await L.train(at("2026-11-02", "18:00"), at("2026-11-02", "19:00"), (ex, i, p) =>
      ex === "barbell-bench-press"
        ? i < 2
          ? { kg: 25, exerciseId: "incline-barbell-bench-press", swappedFrom: ex }
          : { kg: 60 }
        : { kg: p ?? 40 },
    );
    expect(s.n.slotKey).toBe("upper_a");
    const { lastExerciseForItem, input } = await L.inputs();
    expect(lastExerciseForItem.get("upper_a:0")).toBe("barbell-bench-press");
    expect(input.lastExerciseForItem.get("upper_a:0")).not.toBe("incline-barbell-bench-press");
  });
});

describe("pain on every lift of a slot", () => {
  it("offers the next slot that still has one, and an empty plan only when none has", async () => {
    const L = await lifter(at("2026-11-02", "06:00"));
    const lower = (pain: boolean) => (_e: string, _i: number, p: number | null) => ({
      kg: p ?? 30,
      ...(pain && { pain: 6 }),
    });
    expect((await L.train(at("2026-11-02", "18:00"), at("2026-11-02", "19:00"))).n.slotKey).toBe(
      "upper_a",
    );
    const legs = await L.train(at("2026-11-03", "18:00"), at("2026-11-03", "19:00"), lower(true));
    expect(legs.n.slotKey).toBe("lower_a");
    await L.train(at("2026-11-05", "18:00"), at("2026-11-05", "19:00"));
    L.env.clock.now = at("2026-11-06", "17:00");
    const n = await L.next();
    // lower_b was "0 bài · khoảng 5 phút"; the upper day comes instead.
    expect(n.slotKey).toBe("upper_a");
    expect(n.plan.exercises.length).toBeGreaterThan(0);
    expect(n.plan.reasons.map((r) => r.ruleId)).toContain("pain.skip_muscle");

    // Pain on every set of three sessions: whatever is offered is never an empty plan unless no
    // slot has a lift left (then Hôm nay shows a rest day, with no Bắt đầu).
    const all = await lifter(at("2026-11-02", "06:00"));
    for (const d of ["2026-11-02", "2026-11-03", "2026-11-05"])
      await all.train(at(d, "18:00"), at(d, "19:00"), lower(true));
    all.env.clock.now = at("2026-11-06", "17:00");
    const rest = await all.next();
    const { input } = await all.inputs();
    const left = ["upper_a", "lower_a", "upper_b", "lower_b"].filter(
      (slotKey) => buildSession({ ...input, slotKey }).exercises.length > 0,
    );
    expect(rest.plan.exercises.length > 0).toBe(left.length > 0);
  });
});

describe("a reactive deload", () => {
  const deloadPlan = (rule: string, slotKey: string): PlannedSession =>
    ({
      templateKey: "ul4",
      slotKey,
      nameVi: "",
      exercises: [],
      estimatedMinutes: 30,
      deload: true,
      reasons: [{ ruleId: rule }],
    }) as PlannedSession;

  async function deloadOn(day: string, rule: string) {
    const L = await lifter(at("2026-11-02", "06:00"));
    const [program] = await L.env.db
      .select({ id: programs.id })
      .from(programs)
      .where(eq(programs.userId, L.u.userId));
    await L.env.db.insert(sessions).values({
      id: crypto.randomUUID(),
      userId: L.u.userId,
      programId: program!.id,
      templateKey: "ul4",
      slotKey: "lower_b",
      status: "done",
      plan: deloadPlan(rule, "lower_b"),
      startedAt: at(day, "18:00"),
      finishedAt: at(day, "19:00"),
      srpe: 5,
      deload: true,
    });
    const reasonOn = async (d: string) => {
      L.env.clock.now = at(d, "17:00");
      return (await L.inputs()).input.deloadReason;
    };
    return reasonOn;
  }

  it("found on a Friday lasts into the next week, not that one session", async () => {
    const reasonOn = await deloadOn("2026-11-06", "deload.reactive");
    expect(await reasonOn("2026-11-07")).toBe("deload.reactive");
    expect(await reasonOn("2026-11-09")).toBe("deload.reactive");
    expect(await reasonOn("2026-11-12")).toBe("deload.reactive");
    expect(await reasonOn("2026-11-16")).toBeNull();
  });

  it("found on a Monday, and a scheduled one, stay their own week", async () => {
    const monday = await deloadOn("2026-11-09", "deload.reactive");
    expect(await monday("2026-11-15")).toBe("deload.reactive");
    expect(await monday("2026-11-16")).toBeNull();
    const scheduled = await deloadOn("2026-11-11", "deload.scheduled");
    expect(await scheduled("2026-11-15")).toBe("deload.scheduled");
    expect(await scheduled("2026-11-16")).toBeNull();
  });
});

describe("a row dated ahead of the clock", () => {
  const NOW = at("2026-11-04", "18:00");
  const AHEAD = at("2026-11-06", "18:00");

  it("does not move the rotation", async () => {
    const s = await lifter(NOW);
    const { slotKey, plan } = await s.next();
    const id = crypto.randomUUID();
    s.env.clock.now = AHEAD;
    await s.sync(
      {
        op: "session.start",
        id,
        slotKey,
        templateKey: plan.templateKey,
        plan,
        startedAt: iso(AHEAD),
      },
      {
        op: "session.finish",
        id,
        finishedAt: iso(new Date(AHEAD.getTime() + 3_600_000)),
        srpe: 7,
        feeling: "ok",
        jointPain: false,
      },
    );
    expect((await s.next()).slotKey).not.toBe(slotKey);
    s.env.clock.now = NOW;
    expect((await s.next()).slotKey).toBe(slotKey);
  });

  it("flags no pain until its time comes", async () => {
    const s = await lifter(NOW);
    const { slotKey, plan } = await s.next();
    const exerciseId = plan.exercises[0]?.exerciseId ?? "";
    const id = crypto.randomUUID();
    s.env.clock.now = AHEAD;
    await s.sync(
      {
        op: "session.start",
        id,
        slotKey,
        templateKey: plan.templateKey,
        plan,
        startedAt: iso(AHEAD),
      },
      s.setOp(id, exerciseId, 0, { kg: 40, pain: 8 }, AHEAD),
    );
    const flags = async () => [...(await s.inputs()).input.painFlags];
    expect(await flags()).not.toEqual([]);
    s.env.clock.now = NOW;
    expect(await flags()).toEqual([]);
  });
});
