import { EQUIPMENT, exerciseById } from "@forge/content";
import {
  addDays,
  isFlexion,
  isPlannedSession,
  type PlannedSession,
  type WeekOverview,
} from "@forge/engine";
import { describe, expect, it } from "vitest";
import { authed, setupApp } from "./utils.ts";

// The 2- and 3-day programmes through the real path (round 3, idea 2): the offer on Tuần này after
// two thin weeks, the switch through the profile, and a full-body programme in use.

const START = "2026-11-02"; // Monday
const OWNER = {
  sex: "male",
  birthYear: 2002,
  heightCm: 173,
  weightKg: 55.5,
  waistCm: null,
  neckCm: null,
  jobActivity: "sedentary",
  goal: "gain",
  ratePctPerWeek: 0.25,
  level: "intermediate",
  daysPerWeek: 4,
  minutesPerSession: 60,
  preferredTime: "20:00",
  gymHasAc: null,
};
/** Vietnam local time `hh:mm` on `day`. */
const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+07:00`);
type Next = { slotKey: string; plan: PlannedSession };

async function user(daysPerWeek: number) {
  const env = await setupApp(at(START, "07:00"));
  const u = await authed(env.app, env.db, env.clock);
  expect((await u.put("/api/profile", { ...OWNER, daysPerWeek })).status).toBe(200);
  await u.put("/api/equipment", { equipmentIds: EQUIPMENT.map((q) => q.id) });
  expect((await u.post("/api/program", {})).status).toBe(200);
  const json = async <T>(path: string) => {
    const res = await u.get(path);
    expect(res.status, path).toBe(200);
    return (await res.json()) as T;
  };
  const sync = async (ops: unknown[]) => {
    const res = await u.post("/api/sync", { ops });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { rejected: unknown[] }).rejected).toEqual([]);
  };
  /** Asks for the next session at 18:00 on `day` and trains it as planned, top of each range. */
  const train = async (day: string, hhmm = "18:00"): Promise<Next> => {
    env.clock.now = at(day, hhmm);
    const next = await json<Next>("/api/sessions/next");
    const id = crypto.randomUUID();
    const started = at(day, hhmm);
    let minute = 1;
    await sync([
      {
        op: "session.start",
        id,
        slotKey: next.slotKey,
        templateKey: next.plan.templateKey,
        plan: next.plan,
        startedAt: started.toISOString(),
      },
      ...next.plan.exercises.flatMap((ex) =>
        ex.sets.map((s, k) => ({
          op: "set.log",
          id: crypto.randomUUID(),
          sessionId: id,
          exerciseId: ex.exerciseId,
          setIndex: k,
          loadKg: exerciseById(ex.exerciseId)?.loadType === "bodyweight" ? null : (s.loadKg ?? 40),
          reps: s.targetReps[1],
          rir: s.targetRir ?? 2,
          pain: null,
          isWarmup: false,
          completedAt: new Date(started.getTime() + minute++ * 120_000).toISOString(),
          swappedFrom: null,
        })),
      ),
      {
        op: "session.finish",
        id,
        finishedAt: new Date(started.getTime() + 65 * 60_000).toISOString(),
        srpe: 7,
        feeling: "ok",
        jointPain: false,
      },
    ]);
    return next;
  };
  const week = (day: string, hhmm = "12:00") => {
    env.clock.now = at(day, hhmm);
    return json<WeekOverview>("/api/week");
  };
  return { ...env, u, json, sync, train, week };
}

const patterns = (p: PlannedSession) => p.exercises.map((e) => exerciseById(e.exerciseId)?.pattern);
const mainOf = (p: PlannedSession) => p.exercises.find((e) => e.role === "main");

describe("the offer of a programme with fewer days", () => {
  it("the owner's weeks, 3 then 0 sessions of 4: offers 2 days, and the switch goes through the profile", async () => {
    const { u, train, week, json } = await user(4);
    for (const d of [0, 2, 4]) await train(addDays(START, d));
    // In the second week the first is not yet one of two complete weeks on the plan: nothing.
    expect((await week("2026-11-11")).programme).toBeUndefined();
    // Wednesday of the third week: both weeks are in.
    const offered = await week("2026-11-18");
    expect(offered.templateKey).toBe("ul4");
    expect(offered.programme).toEqual({
      days: 2,
      planned: 4,
      weeks: [
        { weekStart: "2026-11-02", done: 3 },
        { weekStart: "2026-11-09", done: 0 },
      ],
    });
    // Asking changes nothing: the plan is still his.
    expect(
      (await json<{ profile: { daysPerWeek: number } }>("/api/profile")).profile,
    ).toMatchObject({ daysPerWeek: 4 });

    // "Đổi sang 2 buổi": the profile save, which switches the programme with it.
    expect((await u.put("/api/profile", { ...OWNER, daysPerWeek: 2 })).status).toBe(200);
    const after = await week("2026-11-18", "12:05");
    expect(after.programme).toBeUndefined();
    expect(after).toMatchObject({ templateKey: "fb2", templateSlots: 2, weekTarget: 1 });
    expect(after.sessions.map((s) => [s.nameVi, s.status])).toEqual([
      ["Toàn thân A", "planned"],
      ["Toàn thân B", "planned"],
    ]);
    for (const s of after.sessions) expect(s.minutes).toBeLessThanOrEqual(60);
    // Under "nên 10–16" on purpose: every major muscle is planned, none at 10.
    for (const m of ["chest", "lats", "quads", "hamstrings", "glutes", "side_delts"] as const) {
      const row = after.volume.find((v) => v.muscle === m);
      expect(row?.planned, m).toBeGreaterThanOrEqual(5);
      expect(row?.planned, m).toBeLessThan(10);
      expect(row?.min, m).toBe(10);
    }
    const next = await json<Next>("/api/sessions/next");
    expect(next.slotKey).toBe("full_a");
    expect(next.plan.templateKey).toBe("fb2");
    expect(isPlannedSession(next.plan)).toBe(true);
    expect(next.plan.estimatedMinutes).toBeLessThanOrEqual(60);
    // The lifts he knows keep their loads: the bench of week one is not calibrated again.
    const bench = next.plan.exercises.find((e) => e.exerciseId === "barbell-bench-press");
    expect(bench?.sets[0]?.loadKg).toBeGreaterThan(0);
    // The week after, the new plan is two days old in the window: still nothing to offer.
    expect((await week("2026-11-25")).programme).toBeUndefined();
  }, 120_000);

  it("says nothing when the thin week was a sick one, and nothing to a week on plan", async () => {
    const sick = await user(4);
    for (const d of [0, 2, 4]) await sick.train(addDays(START, d));
    for (const d of [7, 8, 9]) {
      sick.clock.now = at(addDays(START, d), "08:00");
      expect((await sick.u.put("/api/day-flag", { kind: "sick" })).status).toBe(200);
    }
    expect((await sick.week("2026-11-18")).programme).toBeUndefined();

    const steady = await user(4);
    for (const d of [0, 2, 4, 7, 9]) await steady.train(addDays(START, d));
    // 5 of 8: over half.
    expect((await steady.week("2026-11-18")).programme).toBeUndefined();
  }, 120_000);

  it("offers 3 days to a 5-day plan that held 3 and 2 sessions", async () => {
    const { train, week } = await user(5);
    for (const d of [0, 2, 4, 7, 9]) await train(addDays(START, d));
    expect((await week("2026-11-18")).programme).toMatchObject({ days: 3, planned: 5 });
  }, 120_000);
});

describe("a full-body programme in use", () => {
  it("fb2 rotates A and B, steps the loads up, spaces jumps and flexion, and rests the legs after sport", async () => {
    const { train, week, json, sync, clock } = await user(2);
    const a1 = await train(START); // Monday
    expect(a1.slotKey).toBe("full_a");
    expect(a1.plan.nameVi).toBe("Toàn thân A");
    expect(patterns(a1.plan)[0]).toBe("plyometric");
    expect(a1.plan.estimatedMinutes).toBeLessThanOrEqual(60);

    // The next day: B, with no jumps (48 h) and no second flexion lift (48 h).
    const b1 = await train(addDays(START, 1));
    expect(b1.slotKey).toBe("full_b");
    expect(patterns(b1.plan)).not.toContain("plyometric");
    expect(b1.plan.reasons.map((r) => r.ruleId)).toContain("plyo.skipped");
    const core = (p: PlannedSession) =>
      p.exercises.map((e) => exerciseById(e.exerciseId)).find((e) => e?.pattern === "core");
    expect(core(a1.plan)).toBeDefined();
    expect(core(b1.plan)).toBeDefined();
    if (isFlexion(core(a1.plan) as NonNullable<ReturnType<typeof core>>))
      expect(isFlexion(core(b1.plan) as NonNullable<ReturnType<typeof core>>)).toBe(false);

    // The second Monday: football until 18:30, the gym at 20:00. Session A stays, without its leg
    // lifts.
    const sport = addDays(START, 7);
    clock.now = at(sport, "19:00");
    await sync([
      {
        op: "sport.log",
        id: crypto.randomUUID(),
        kind: "football",
        startedAt: at(sport, "17:00").toISOString(),
        durationMin: 90,
        srpe: 7,
        outdoor: true,
      },
    ]);
    // Tuần này plans the week as it will run: A now, and A again, since it keeps its turn.
    const planned = (await week(sport, "19:30")).sessions.filter((s) => s.status === "planned");
    expect(planned.map((s) => s.slotKey)).toEqual(["full_a", "full_a"]);
    expect(planned.map((s) => exerciseById(s.firstExerciseId ?? "")?.pattern)).toEqual([
      "horizontal_push",
      "plyometric",
    ]);
    const rested = await train(sport, "20:00");
    expect(rested.slotKey).toBe("full_a");
    for (const p of ["squat", "hinge", "lunge", "plyometric"])
      expect(patterns(rested.plan)).not.toContain(p);
    expect(patterns(rested.plan)).toContain("horizontal_push");
    expect(patterns(rested.plan)).toContain("horizontal_pull");
    // Said once, by the plan and the queue alike.
    expect(rested.plan.reasons.filter((r) => r.ruleId === "sport.no_heavy_lower")).toEqual([
      { ruleId: "sport.no_heavy_lower", params: { skipped: "full_a", hours: 1 } },
    ]);

    // Wednesday: A again, whole this time, and its squat has the load of the first Monday's.
    const a2 = await train(addDays(START, 9));
    expect(a2.slotKey).toBe("full_a");
    expect(a2.plan.reasons.map((r) => r.ruleId)).not.toContain("sport.no_heavy_lower");
    const squat = (p: PlannedSession) => mainOf(p)?.sets[0]?.loadKg ?? 0;
    expect(mainOf(a2.plan)?.exerciseId).toBe(mainOf(a1.plan)?.exerciseId);
    expect(squat(a2.plan)).toBeGreaterThan(0);
    const b2 = await train(addDays(START, 11));
    expect(b2.slotKey).toBe("full_b");
    const a3 = await train(addDays(START, 14));
    expect(a3.slotKey).toBe("full_a");
    expect(squat(a3.plan)).toBeGreaterThan(squat(a2.plan));
    for (const s of [a2, b2, a3]) {
      expect(s.plan.estimatedMinutes).toBeLessThanOrEqual(60);
      expect(isPlannedSession(s.plan)).toBe(true);
      expect(s.plan.deload).toBe(false);
    }

    // The week screen of a 2-day plan: 1 of 2 keeps the streak, and nothing is offered.
    const w = await week(addDays(START, 15));
    expect(w).toMatchObject({ templateKey: "fb2", templateSlots: 2, weekTarget: 1 });
    expect(w.programme).toBeUndefined();
    expect(w.sessions.map((s) => [s.slotKey, s.status])).toEqual([
      ["full_a", "done"],
      ["full_b", "planned"],
    ]);
    // Tiến độ and Hôm nay's counts read the same plan without a hitch.
    for (const path of ["/api/progress", "/api/stats", "/api/sessions/today", "/api/records"])
      await json(path);
  }, 120_000);

  it("fb3 rotates A, B, C and back to A", async () => {
    const { train, week } = await user(3);
    const slots: string[] = [];
    for (const d of [0, 2, 4, 7]) {
      const s = await train(addDays(START, d));
      slots.push(s.slotKey);
      expect(s.plan.templateKey).toBe("fb3");
      expect(s.plan.estimatedMinutes).toBeLessThanOrEqual(60);
    }
    expect(slots).toEqual(["full_a", "full_b", "full_c", "full_a"]);
    expect(await week(addDays(START, 8))).toMatchObject({
      templateKey: "fb3",
      templateSlots: 3,
      weekTarget: 2,
    });
  }, 120_000);
});
