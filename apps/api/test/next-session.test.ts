import { EQUIPMENT, exerciseById } from "@forge/content";
import { type Db, programs, sessions, setLogs, sleepLogs, sportSessions } from "@forge/db";
import {
  addDays,
  cutLoad,
  type Exercise,
  localDate,
  type PlannedExercise,
  type PlannedSession,
  type Readiness,
  type Reason,
  roundToIncrement,
  TEMPLATES,
  type WeekOverview,
  weekStartLocal,
} from "@forge/engine";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { authed, type Clock, setupApp } from "./utils.ts";

const DAY = 86_400_000;
const HOUR = 3_600_000;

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
  level: "intermediate" as "novice" | "intermediate" | "advanced",
  daysPerWeek: 4,
  minutesPerSession: 60,
  preferredTime: "18:30",
  gymHasAc: true,
};

/**
 * User with a 4-day profile, a full gym and an active program. The stall tests pass "novice": the
 * window mechanics are pinned on its rule (14 days, 3 sessions, +1 %); the trained levels' longer
 * windows (STALL in @forge/engine) have their own tests.
 */
async function ready(level: (typeof profile)["level"] = profile.level) {
  const { app, db, clock } = await setupApp();
  const u = await authed(app, db, clock);
  await u.put("/api/profile", { ...profile, level });
  await u.put("/api/equipment", { equipmentIds: EQUIPMENT.map((q) => q.id) });
  const res = await u.post("/api/program", {});
  const { programId } = (await res.json()) as { programId: string };
  const next = async (query = "") =>
    (await (await u.get(`/api/sessions/next${query}`)).json()) as {
      slotKey: string;
      plan: PlannedSession;
      readiness: Readiness | null;
    };
  return { app, db, clock, u, programId, next };
}

const ex = (
  itemKey: string,
  exerciseId: string,
  loadKg: number | null,
  targetReps: [number, number] = [6, 10],
  targetRir = 2,
  role: PlannedExercise["role"] = "secondary",
  setCount = 3,
): PlannedExercise => ({
  itemKey,
  exerciseId,
  role,
  sets: Array.from({ length: setCount }, () => ({ targetReps, targetRir, loadKg })),
  restSec: 120,
  substitutes: [],
  reasons: [],
});

const plan = (slotKey: string, exercises: PlannedExercise[] = [], reasons: Reason[] = []) =>
  ({
    templateKey: "ul4",
    slotKey,
    nameVi: slotKey,
    exercises,
    estimatedMinutes: 60,
    deload: false,
    reasons,
  }) satisfies PlannedSession;

type Log = {
  exerciseId: string;
  loadKg: number | null;
  reps: number;
  rir: number | null;
  swappedFrom?: string;
  pain?: number;
  painKind?: "acute" | "chronic";
  painSite?: "shoulder" | "elbow" | "unknown";
  isWarmup?: boolean;
};

/** Inserts a finished session (and its set logs) the way /api/sync would store it. */
async function seed(
  db: Db,
  userId: string,
  programId: string,
  at: Date,
  p: PlannedSession,
  logs: Log[] = [],
  deload = false,
) {
  const id = crypto.randomUUID();
  await db.insert(sessions).values({
    id,
    userId,
    programId,
    templateKey: p.templateKey,
    slotKey: p.slotKey,
    status: "done",
    plan: p,
    startedAt: at,
    finishedAt: new Date(at.getTime() + HOUR),
    deload,
  });
  if (logs.length)
    await db.insert(setLogs).values(
      logs.map((l, i) => ({
        id: crypto.randomUUID(),
        userId,
        sessionId: id,
        exerciseId: l.exerciseId,
        setIndex: i,
        loadKg: l.loadKg,
        reps: l.reps,
        rir: l.rir,
        pain: l.pain ?? null,
        painKind: l.painKind ?? null,
        painSite: l.painSite ?? null,
        isWarmup: l.isWarmup ?? false,
        completedAt: new Date(at.getTime() + (i + 1) * 60_000),
        swappedFrom: l.swappedFrom ?? null,
      })),
    );
}

/**
 * `weeks` trained weeks from the Monday `week0`: a session on Tuesday and one on Friday, half of
 * the 4-day plan, which is what the deload clock counts as a week trained.
 */
async function trainedWeeks(
  db: Db,
  userId: string,
  programId: string,
  week0: number,
  weeks: number,
  from = 0,
) {
  const cycle = ["upper_a", "lower_a", "upper_b", "lower_b"];
  for (let w = from; w < from + weeks; w++)
    for (const [i, d] of [1, 4].entries())
      await seed(
        db,
        userId,
        programId,
        new Date(week0 + (w * 7 + d) * DAY + 12 * HOUR),
        plan(cycle[(w * 2 + i) % 4] as string),
      );
}

const sets = (exerciseId: string, loadKg: number, reps: number, rir: number, n = 3): Log[] =>
  Array.from({ length: n }, () => ({ exerciseId, loadKg, reps, rir }));

const ago = (clock: Clock, days: number) => new Date(clock.now.getTime() - days * DAY);
const find = (p: PlannedSession, itemKey: string) =>
  p.exercises.find((e) => e.itemKey === itemKey) as PlannedExercise;

describe("next session", () => {
  it("gives a brand-new user upper_a with calibration prompts", async () => {
    const { u, next } = await ready();
    const body = await next();
    expect(body.slotKey).toBe("upper_a");
    expect(body.plan.exercises.find((e) => e.role === "main")?.sets[0]?.loadKg).toBeNull();
    expect((await next("?minutes=45")).plan.estimatedMinutes).toBeLessThanOrEqual(45);
    expect((await u.get("/api/sessions/next?minutes=abc")).status).toBe(422);
  });

  it("keeps the last real performance and holds it after a pain-only report", async () => {
    const { db, clock, u, programId, next } = await ready();
    const bench = "barbell-bench-press";
    // Every set at the top of the range: on its own this would add 2.5 kg.
    await seed(
      db,
      u.userId,
      programId,
      ago(clock, 3),
      plan("upper_a", [ex("upper_a:0", bench, 80, [6, 10], 2, "main")]),
      sets(bench, 80, 10, 2),
    );
    // A later session holds only a pain report on the bench (the lifter swapped away from it).
    await seed(db, u.userId, programId, ago(clock, 1), plan("lower_b"), [
      { exerciseId: bench, loadKg: null, reps: 0, rir: null, pain: 4, isWarmup: true },
    ]);
    const body = await next();
    expect(body.slotKey).toBe("upper_a");
    const main = find(body.plan, "upper_a:0");
    expect(main.exerciseId).toBe(bench);
    expect(main.sets[0]?.loadKg).toBe(80);
    expect(main.reasons).toContainEqual({ ruleId: "pain.light", params: { pain: 4 } });
  });

  it("holds a lift after new pain reported in a deload session", async () => {
    const { db, clock, u, programId, next } = await ready();
    const bench = "barbell-bench-press";
    // Every set at the top of the range: on its own this would add 2.5 kg.
    await seed(
      db,
      u.userId,
      programId,
      ago(clock, 12),
      plan("upper_a", [ex("upper_a:0", bench, 80, [6, 10], 2, "main")]),
      sets(bench, 80, 10, 2),
    );
    // New pain 6/10 on the bench in a deload session, past the 7-day flag by now. The deload's
    // light load stays out of progression, but its pain report must not.
    await seed(
      db,
      u.userId,
      programId,
      ago(clock, 9),
      plan("lower_b"),
      [
        {
          exerciseId: bench,
          loadKg: null,
          reps: 0,
          rir: null,
          pain: 6,
          painKind: "acute",
          isWarmup: true,
        },
      ],
      true,
    );
    const body = await next();
    expect(body.slotKey).toBe("upper_a");
    expect(body.plan.deload).toBe(false);
    const main = find(body.plan, "upper_a:0");
    expect(main.exerciseId).toBe(bench);
    expect(main.sets[0]?.loadKg).toBe(80);
    expect(main.reasons).toContainEqual({ ruleId: "pain.light", params: { pain: 6 } });
  });

  it("PAIN: long-standing pain keeps the lift 10 % lighter; acute pain swaps it out", async () => {
    const bench = "barbell-bench-press";
    const benchDay = async (painLog: Log) => {
      const env = await ready();
      await seed(
        env.db,
        env.u.userId,
        env.programId,
        ago(env.clock, 3),
        plan("upper_a", [ex("upper_a:0", bench, 80, [6, 10], 2, "main")]),
        [...sets(bench, 80, 10, 2), painLog],
      );
      // lower_a, upper_b and lower_b since, so the next session is upper_a again.
      for (const [d, slot] of [
        [2.5, "lower_a"],
        [2, "upper_b"],
        [1, "lower_b"],
      ] as const)
        await seed(env.db, env.u.userId, env.programId, ago(env.clock, d), plan(slot));
      return (await env.next()).plan;
    };
    const painLog = (pain: number, painKind: "acute" | "chronic"): Log => ({
      exerciseId: bench,
      loadKg: null,
      reps: 0,
      rir: null,
      pain,
      painKind,
      isWarmup: true,
    });
    const chronic = find(await benchDay(painLog(7, "chronic")), "upper_a:0");
    expect(chronic.exerciseId).toBe(bench);
    expect(chronic.sets[0]?.loadKg).toBe(70); // 80 x 0.9 = 72, down to the 2.5 kg step
    expect(chronic.reasons).toContainEqual({ ruleId: "pain.chronic", params: { pain: 7 } });
    // Acute pain, even mild: the chest is flagged and the bench gives way to a non-chest lift.
    const acute = await benchDay(painLog(3, "acute"));
    expect(acute.exercises.map((e) => e.exerciseId)).not.toContain(bench);
    expect(acute.reasons).toContainEqual({
      ruleId: "pain.skip_muscle",
      params: { muscle: "chest" },
    });
    // Long-standing pain stops being "tolerable" at 8 of 10: it is treated as new pain.
    const severe = await benchDay(painLog(8, "chronic"));
    expect(severe.exercises.map((e) => e.exerciseId)).not.toContain(bench);
    expect(severe.reasons).toContainEqual({
      ruleId: "pain.skip_muscle",
      params: { muscle: "chest" },
    });
  });

  it("PAIN: a slot pain leaves empty gives way to the next with work, on /week too", async () => {
    const { db, clock, u, programId, next } = await ready();
    const report = (painSite: "shoulder" | "elbow"): Log => ({
      exerciseId: "barbell-bench-press",
      loadKg: null,
      reps: 0,
      rir: null,
      pain: 7,
      painKind: "acute",
      painSite,
      isWarmup: true,
    });
    await seed(db, u.userId, programId, ago(clock, 1), plan("lower_b"), [
      report("shoulder"),
      report("elbow"),
    ]);
    const body = await next();
    expect(body.slotKey).toBe("lower_a");
    expect(body.plan.slotKey).toBe("lower_a");
    expect(body.plan.exercises.length).toBeGreaterThan(0);
    expect(body.plan.reasons).toContainEqual({
      ruleId: "pain.skip_joint",
      params: { joint: "shoulder" },
    });
    const week = (await (await u.get("/api/week")).json()) as WeekOverview;
    expect(week.sessions.find((x) => x.status === "planned")?.slotKey).toBe("lower_a");
    // The week over, the slot that was passed over comes back.
    clock.now = new Date(clock.now.getTime() + 8 * DAY);
    expect((await next()).slotKey).toBe("upper_a");
  });

  it("PAIN: a lift back from a joint's week holds its load the first time, not after", async () => {
    const { db, clock, u, programId, next } = await ready();
    const press = "overhead-press";
    const held = plan("upper_a", [ex("upper_a:4", press, 40, [6, 10], 2, "secondary")]);
    await seed(db, u.userId, programId, ago(clock, 12), held, sets(press, 40, 10, 2));
    await seed(db, u.userId, programId, ago(clock, 9), plan("lower_b"), [
      {
        exerciseId: "barbell-bench-press",
        loadKg: null,
        reps: 0,
        rir: null,
        pain: 7,
        painKind: "acute",
        painSite: "shoulder",
        isWarmup: true,
      },
    ]);
    const back = (await next()).plan.exercises.find((e) => e.exerciseId === press);
    expect(back?.sets[0]?.loadKg).toBe(40);
    expect(back?.reasons).toContainEqual({ ruleId: "pain.return", params: { joint: "shoulder" } });

    await seed(db, u.userId, programId, ago(clock, 1), held, sets(press, 40, 10, 2));
    await seed(db, u.userId, programId, ago(clock, 0.5), plan("lower_b"));
    const after = (await next()).plan.exercises.find((e) => e.exerciseId === press);
    expect(after?.sets[0]?.loadKg).toBeGreaterThan(40);
  });

  it("moves to lower_a after a finished upper_a", async () => {
    const { db, clock, u, programId, next } = await ready();
    await seed(
      db,
      u.userId,
      programId,
      ago(clock, 1),
      plan("upper_a", [ex("upper_a:0", "barbell-bench-press", 60, [6, 10], 2, "main")]),
      sets("barbell-bench-press", 60, 8, 2),
    );
    expect((await next()).slotKey).toBe("lower_a");
  });

  it("prefers an upper day 10h after football", async () => {
    const { db, clock, u, programId, next } = await ready();
    await seed(db, u.userId, programId, ago(clock, 2), plan("upper_a"));
    await db.insert(sportSessions).values({
      id: crypto.randomUUID(),
      userId: u.userId,
      kind: "football",
      startedAt: new Date(clock.now.getTime() - 10 * HOUR - 90 * 60_000),
      durationMin: 90,
      srpe: 7,
    });
    const body = await next();
    expect(body.slotKey).toBe("upper_b");
    expect(body.plan.reasons).toContainEqual({
      ruleId: "sport.no_heavy_lower",
      params: { skipped: "lower_a", hours: 10 },
    });
  });

  it("uses declared loads for the first prescription", async () => {
    const { u, next } = await ready();
    await u.put("/api/declared-loads", {
      items: [{ exerciseId: "barbell-bench-press", loadKg: 80, reps: 8 }],
    });
    const main = (await next()).plan.exercises.find((e) => e.role === "main");
    expect(main?.exerciseId).toBe("barbell-bench-press");
    expect(main?.sets[0]?.loadKg).toBe(82.5);
  });

  it("returns 403 for /api/sessions/next after a blocked screening", async () => {
    const { clock, u } = await ready();
    expect((await u.get("/api/sessions/next")).status).toBe(200);
    clock.now = new Date(clock.now.getTime() + 60_000);
    await u.post("/api/screening", {
      answers: {
        age: 15,
        exercisesRegularly: true,
        knownDisease: false,
        symptoms: false,
        pregnantOrBreastfeeding: false,
        insulinOrSulfonylurea: false,
        kidneyDisease: false,
      },
      attestedClearance: false,
    });
    const res = await u.get("/api/sessions/next");
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "blocked" });
    expect((await u.post("/api/program", {})).status).toBe(403);
  });

  it("keeps the whole local week as a deload and returns to normal the week after", async () => {
    const { db, clock, u, programId, next } = await ready();
    // Default clock is Wednesday 07:00 in Vietnam. Week 0 starts six local weeks before this one.
    const week0 = new Date(`${weekStartLocal(clock.now)}T00:00:00+07:00`).getTime() - 42 * DAY;
    await db
      .update(programs)
      .set({ startedAt: new Date(week0) })
      .where(eq(programs.id, programId));
    // Six trained weeks: Tuesday and Friday, half of the 4-day plan.
    await trainedWeeks(db, u.userId, programId, week0, 6);

    // Week 6: every session of the week is a deload, also after the first deload session is done.
    for (let i = 0; i < 4; i++) {
      const body = await next();
      expect(body.plan.deload).toBe(true);
      expect(body.plan.reasons).toContainEqual({ ruleId: "deload.scheduled" });
      await seed(db, u.userId, programId, clock.now, body.plan, [], true);
      clock.now = new Date(clock.now.getTime() + DAY); // Wed, Thu, Fri, Sat
    }

    clock.now = new Date(week0 + (7 * 7 + 1) * DAY + 10 * HOUR); // Tuesday of week 7
    const after = await next();
    expect(after.plan.deload).toBe(false);
    expect(after.plan.reasons.map((r) => r.ruleId)).not.toContain("deload.scheduled");
  });

  // Audit 2026-11-11, finding 4: the deload clock counts weeks trained, not the calendar.
  describe("the deload clock", () => {
    /** A user whose program started six local weeks before this one (now: Wednesday of week 6). */
    const sixWeeksIn = async () => {
      const r = await ready();
      const week0 = new Date(`${weekStartLocal(r.clock.now)}T00:00:00+07:00`).getTime() - 42 * DAY;
      await r.db
        .update(programs)
        .set({ startedAt: new Date(week0) })
        .where(eq(programs.id, r.programId));
      return { ...r, week0 };
    };
    const scheduled = async (r: { next: () => Promise<{ plan: PlannedSession }> }) => {
      const { plan: p } = await r.next();
      return p.deload || p.reasons.some((x) => x.ruleId === "deload.scheduled");
    };

    it("does not count a week with one session: six of them earn no deload (D1)", async () => {
      const r = await sixWeeksIn();
      const cycle = ["upper_a", "lower_a", "upper_b", "lower_b"];
      for (let w = 0; w < 6; w++)
        await seed(
          r.db,
          r.u.userId,
          r.programId,
          new Date(r.week0 + (w * 7 + 2) * DAY + 12 * HOUR),
          plan(cycle[w % 4] as string),
        );
      expect(await scheduled(r)).toBe(false);
    });

    it("never makes a first-ever session a deload, however old the program (D6)", async () => {
      const r = await sixWeeksIn();
      expect(await scheduled(r)).toBe(false);
    });

    it("takes 7 days off as the deload: back after 10 days, the week is a normal one (D2)", async () => {
      const r = await sixWeeksIn();
      await trainedWeeks(r.db, r.u.userId, r.programId, r.week0, 6);
      // Due on Wednesday of week 6 ...
      expect(await scheduled(r)).toBe(true);
      // ... but he trains nothing until the Monday after next: 10 days since Friday of week 5.
      r.clock.now = new Date(r.week0 + (7 * 7 + 0) * DAY + 13 * HOUR);
      expect(await scheduled(r)).toBe(false);
    });

    it("does not keep a skipped deload week waiting (D4)", async () => {
      const r = await sixWeeksIn();
      await trainedWeeks(r.db, r.u.userId, r.programId, r.week0, 6);
      // The whole of week 6 is skipped; he is back on Tuesday of week 7 and trains on.
      const tuesday = r.week0 + (7 * 7 + 1) * DAY + 12 * HOUR;
      await seed(r.db, r.u.userId, r.programId, new Date(tuesday), plan("upper_a"));
      r.clock.now = new Date(tuesday + 2 * DAY);
      expect(await scheduled(r)).toBe(false);
    });
  });

  it("keeps the return-from-break adjustment for the second session back", async () => {
    const { db, clock, u, programId, next } = await ready();
    const back = ago(clock, 10); // return date
    const before = new Date(back.getTime() - 30 * DAY); // last session before the 30-day gap
    await db
      .update(programs)
      .set({ startedAt: new Date(before.getTime() - HOUR) })
      .where(eq(programs.id, programId));
    // Pre-break upper_a: every lift holds (reps inside the range at the target RIR).
    const prev: Array<[number, string, number, [number, number], number]> = [
      [0, "barbell-bench-press", 80, [6, 10], 2],
      [1, "barbell-row", 62.5, [6, 10], 2],
      [2, "lat-pulldown", 55, [6, 10], 2],
      [3, "dumbbell-bench-press", 26, [6, 10], 2],
      [4, "overhead-press", 42.5, [6, 10], 2],
      [5, "dumbbell-lateral-raise", 10, [12, 25], 1],
      [6, "reverse-pec-deck", 35, [10, 20], 1],
    ];
    await seed(
      db,
      u.userId,
      programId,
      before,
      plan(
        "upper_a",
        prev.map(([i, id, kg, reps, rir]) => ex(`upper_a:${i}`, id, kg, reps, rir)),
      ),
      prev.flatMap(([, id, kg, reps, rir]) => sets(id, kg, reps[0] + 2, rir)),
    );
    // Back after 30 days: upper_a (only bench logged), then the rest of the cycle, all inside 14 days.
    await seed(
      db,
      u.userId,
      programId,
      back,
      plan(
        "upper_a",
        prev.map(([i, id, kg, reps, rir]) =>
          ex(`upper_a:${i}`, id, i === 0 ? 62.5 : kg, reps, rir + 1),
        ),
      ),
      sets("barbell-bench-press", 62.5, 8, 3),
    );
    for (const [d, slot] of [
      [2, "lower_a"],
      [4, "upper_b"],
      [6, "lower_b"],
    ] as const)
      await seed(db, u.userId, programId, new Date(back.getTime() + d * DAY), plan(slot));

    const body = await next();
    expect(body.slotKey).toBe("upper_a");
    const bench = find(body.plan, "upper_a:0");
    expect(bench.exerciseId).toBe("barbell-bench-press");
    expect(bench.sets.length).toBe(2); // 70% of 3
    expect(bench.sets[0]).toMatchObject({ loadKg: 62.5, targetRir: 3 }); // not 0.8x again (50)
    for (const [i, id, kg] of prev.slice(1)) {
      const e = find(body.plan, `upper_a:${i}`);
      expect(e.exerciseId).toBe(id);
      const inc = exerciseById(id)?.incrementKg as number;
      expect(e.sets[0]?.loadKg, id).toBe(roundToIncrement(kg * 0.8, inc, "down"));
    }
    expect(find(body.plan, "upper_a:1").sets[0]?.loadKg).toBe(50);
    expect(body.plan.reasons).toContainEqual({
      ruleId: "break.return",
      params: { days: 30, loadFactor: 0.8 },
    });
    expect(body.plan.reasons.filter((r) => r.ruleId.startsWith("deload."))).toEqual([]);
  });

  describe("after a break's ramp", () => {
    const bench = "barbell-bench-press";
    const benchOf = (p: PlannedSession) => p.exercises.find((e) => e.exerciseId === bench);
    /** Bench 80 kg, a break of `days`, then a ramp at `load` for `reps`: 4 sessions a week. */
    const ramp = async (days: number, load: number, reps: number, weeks = 1) => {
      const r = await ready();
      const { db, clock, u, programId } = r;
      const start = clock.now.getTime();
      const at = (d: number) => new Date(start + d * DAY);
      const session = (d: number, slotKey: string, e: PlannedExercise[], logs: Log[]) =>
        seed(db, u.userId, programId, at(d), plan(slotKey, e), logs);
      await session(
        -days,
        "upper_a",
        [ex("upper_a:0", bench, 80, [6, 10], 2, "main")],
        sets(bench, 80, 8, 2),
      );
      for (let w = 0; w < weeks; w++) {
        const a = ex("upper_a:0", bench, load, [6, 10], 3, "main");
        if (w === 0) {
          const loadFactor = days >= 28 ? 0.8 : 0.9;
          a.reasons = [{ ruleId: "break.return", params: { days, loadFactor, from: 80 } }];
        }
        await session(7 * w, "upper_a", [a], sets(bench, load, reps, 3));
        await session(7 * w + 1, "lower_a", [], []);
        await session(
          7 * w + 3,
          "upper_b",
          [ex("upper_b:1", bench, load, [6, 10], 3)],
          sets(bench, load, reps, 3),
        );
        await session(7 * w + 4, "lower_b", [], []);
      }
      return { ...r, at, session };
    };

    it("holds the eased load inside the ramp and goes back to the old load after it", async () => {
      const { clock, next, at } = await ramp(18, 72.5, 9);
      clock.now = at(6.5);
      expect(benchOf((await next()).plan)?.sets[0].loadKg).toBe(72.5);

      clock.now = at(7.5);
      const main = benchOf((await next()).plan);
      expect(main?.sets[0].loadKg).toBe(80);
      expect(main?.reasons).toContainEqual({
        ruleId: "progression.restore",
        params: { from: 72.5, to: 80 },
      });
    });

    it("keeps building by reps when the ramp came up short", async () => {
      const { clock, next, at } = await ramp(18, 72.5, 5);
      clock.now = at(7.5);
      const main = benchOf((await next()).plan);
      expect(main?.sets[0].loadKg).toBeLessThan(80);
      expect(main?.reasons.map((r) => r.ruleId)).not.toContain("progression.restore");
    });

    it("gives it once: a later load under the old one stands", async () => {
      const { clock, next, at, session } = await ramp(18, 72.5, 9);
      // The first session after the ramp, lifted at 72.5 kg again (the lifter's pick, or a cut).
      await session(
        8,
        "upper_a",
        [ex("upper_a:0", bench, 72.5, [6, 10], 2, "main")],
        sets(bench, 72.5, 8, 2),
      );
      await session(9, "lower_a", [], []);
      clock.now = at(10.5);
      expect(benchOf((await next()).plan)?.sets[0].loadKg).toBe(72.5);
    });

    it("waits out the 2-week ramp of a long break, with no stall read from it", async () => {
      const { clock, next, at } = await ramp(30, 62.5, 8, 2);
      clock.now = at(13.5);
      expect(benchOf((await next()).plan)?.sets[0].loadKg).toBe(62.5);
      clock.now = at(14.5);
      const main = benchOf((await next()).plan);
      expect(main?.sets[0].loadKg).toBe(80);
      expect(main?.reasons.map((r) => r.ruleId)).toContain("progression.restore");
    });
  });

  describe("back from days off, lift by lift", () => {
    const bench = "barbell-bench-press";
    const benchOf = (p: PlannedSession) => p.exercises.find((e) => e.exerciseId === bench);
    const mainOf = (p: PlannedSession) =>
      p.exercises.find((e) => e.role === "main") as PlannedExercise;
    type R = Awaited<ReturnType<typeof ready>>;
    const at = (r: R, daysAgo: number, slotKey: string, e: PlannedExercise[] = [], l: Log[] = []) =>
      seed(r.db, r.u.userId, r.programId, ago(r.clock, daysAgo), plan(slotKey, e), l);

    it("steps after 6 days off, holds from 7 to 13, and cuts from the load last lifted at 14", async () => {
      const r = await ready();
      const last = r.clock.now.getTime();
      // Every bench set at the top of the range: 82.5 kg is earned. Then the cycle's last slot.
      await seed(
        r.db,
        r.u.userId,
        r.programId,
        new Date(last - 2 * HOUR),
        plan("upper_a", [ex("upper_a:0", bench, 80, [6, 10], 2, "main")]),
        sets(bench, 80, 10, 2),
      );
      await seed(r.db, r.u.userId, r.programId, new Date(last), plan("lower_b"));
      const back = async (days: number) => {
        r.clock.now = new Date(last + days * DAY + HOUR);
        return benchOf((await r.next()).plan) as PlannedExercise;
      };

      const stepped = await back(6);
      expect(stepped.sets[0]).toMatchObject({ loadKg: 82.5, targetRir: 2 });
      expect(stepped.reasons.map((x) => x.ruleId)).toContain("progression.double");

      for (const days of [7, 13]) {
        const held = await back(days);
        expect(held.sets[0], `${days} days`).toMatchObject({ loadKg: 80, targetRir: 2 });
        expect(held.sets, `${days} days`).toHaveLength(stepped.sets.length);
        expect(held.reasons, `${days} days`).toContainEqual({
          ruleId: "break.return",
          params: { days, held: 80 },
        });
      }

      const eased = await back(14);
      expect(eased.sets[0]).toMatchObject({ loadKg: 70, targetRir: 3 }); // 80 × 0.9, down a step
      expect(eased.reasons).toContainEqual({
        ruleId: "break.return",
        params: { days: 14, loadFactor: 0.9, from: 80 },
      });
    });

    it("keeps stepping a lift trained once a week while the other days are trained", async () => {
      const r = await ready();
      await at(
        r,
        7.1,
        "upper_a",
        [ex("upper_a:0", bench, 80, [6, 10], 2, "main")],
        sets(bench, 80, 10, 2),
      );
      await at(r, 6, "lower_a");
      await at(r, 4, "upper_b");
      await at(r, 2, "lower_b");
      const main = benchOf((await r.next()).plan);
      expect(main?.sets[0].loadKg).toBe(82.5);
      expect(main?.reasons.map((x) => x.ruleId)).not.toContain("break.return");
    });

    it("keeps stepping a lift that comes up every 17 days on two sessions a week", async () => {
      const r = await ready();
      await at(
        r,
        17.1,
        "upper_a",
        [ex("upper_a:0", bench, 80, [6, 10], 2, "main")],
        sets(bench, 80, 10, 2),
      );
      await at(r, 13, "lower_a");
      await at(r, 9, "upper_b");
      await at(r, 4, "lower_b");
      const main = benchOf((await r.next()).plan);
      expect(main?.sets[0].loadKg).toBe(82.5);
      expect(main?.reasons.map((x) => x.ruleId)).not.toContain("break.return");
    });

    it("holds each lift the first time it comes up after a week off, not just the first session", async () => {
      const r = await ready();
      await at(r, 10.3, "upper_a");
      const squat = mainOf((await r.next()).plan).exerciseId; // lower_a's main lift
      await at(
        r,
        10.2,
        "lower_a",
        [ex("lower_a:0", squat, 60, [6, 10], 2, "main")],
        sets(squat, 60, 10, 2),
      );
      await at(r, 10.1, "upper_b");
      await at(r, 10, "lower_b");
      // 9 days with no session, then the upper day; the lower day is the second session back.
      await at(r, 1, "upper_a");
      const main = mainOf((await r.next()).plan);
      expect(main.exerciseId).toBe(squat);
      expect(main.sets[0]?.loadKg).toBe(60);
      expect(main.reasons).toContainEqual({
        ruleId: "break.return",
        params: { days: 10, held: 60 },
      });
    });

    it("eases a lift that first comes up after the session ramp is over (finding 1c)", async () => {
      const r = await ready();
      await at(r, 26, "upper_a");
      await at(r, 25, "lower_a");
      await at(r, 24, "upper_b");
      const lift = mainOf((await r.next()).plan).exerciseId; // lower_b's main lift
      await at(
        r,
        23,
        "lower_b",
        [ex("lower_b:0", lift, 60, [6, 10], 2, "main")],
        sets(lift, 60, 10, 2),
      );
      // 14 days off, three sessions, and lower_b comes up on the ninth day back.
      await at(r, 9, "upper_a");
      await at(r, 7, "lower_a");
      await at(r, 5, "upper_b");
      const body = await r.next();
      expect(body.slotKey).toBe("lower_b");
      const main = mainOf(body.plan);
      expect(main.exerciseId).toBe(lift);
      const eased = cutLoad(60, 0.1, exerciseById(lift) as Exercise);
      expect(eased).toBeLessThan(60);
      expect(main.sets[0]).toMatchObject({ loadKg: eased, targetRir: 3 });
      expect(main.reasons).toContainEqual({
        ruleId: "break.return",
        params: { days: 23, loadFactor: 0.9, from: 60 },
      });
    });

    it("counts each lift's own days off: one session does not reset the others (finding 1d)", async () => {
      const r = await ready();
      await at(r, 45, "upper_a");
      const squat = mainOf((await r.next()).plan).exerciseId; // lower_a's main lift
      const templateSets = TEMPLATES.ul4.slots.find((x) => x.key === "lower_a")?.items[0]?.sets
        .intermediate as number;
      await at(
        r,
        44.3,
        "lower_a",
        [ex("lower_a:0", squat, 60, [6, 10], 2, "main")],
        sets(squat, 60, 8, 2),
      );
      await at(r, 44.2, "upper_b");
      await at(r, 44.1, "lower_b");
      // 30 days off, one upper session, 14 more days off.
      await at(r, 14.1, "upper_a");
      const body = await r.next();
      expect(body.slotKey).toBe("lower_a");
      const main = mainOf(body.plan);
      expect(main.exerciseId).toBe(squat);
      expect(main.sets[0]?.loadKg).toBe(cutLoad(60, 0.2, exerciseById(squat) as Exercise));
      expect(main.sets).toHaveLength(Math.round(templateSets * 0.7));
      expect(main.reasons).toContainEqual({
        ruleId: "break.return",
        params: { days: 44, loadFactor: 0.8, from: 60 },
      });
    });

    it("only lightens a lift left out of the plan for two months of training: no sets cut", async () => {
      const r = await ready();
      await at(
        r,
        60,
        "upper_a",
        [ex("upper_a:0", bench, 80, [6, 10], 2, "main")],
        sets(bench, 80, 8, 2),
      );
      // Trained every 3 days since, without the bench.
      const cycle = ["lower_a", "upper_b", "lower_b", "upper_a"];
      for (let d = 57, i = 0; d > 0; d -= 3, i++) await at(r, d, cycle[i % 4] as string);
      const usual = TEMPLATES.ul4.slots.find((x) => x.key === "upper_a")?.items[0]?.sets
        .intermediate as number;
      const body = await r.next();
      const main = benchOf(body.plan);
      expect(main?.sets[0]).toMatchObject({ loadKg: 62.5, targetRir: 3 }); // 80 × 0.8, down a step
      expect(main?.sets).toHaveLength(usual);
      expect(main?.reasons).toContainEqual({
        ruleId: "break.return",
        params: { days: 60, loadFactor: 0.8, from: 80 },
      });
      expect(body.plan.reasons.map((x) => x.ruleId)).not.toContain("break.return");
    });

    it("goes back after the ramp to the load lifted before the break, not the step never lifted", async () => {
      const r = await ready();
      // Bench 80 kg at the top of the range (82.5 earned), 30 days off, a 2-week ramp at 62.5.
      await at(
        r,
        45,
        "upper_a",
        [ex("upper_a:0", bench, 80, [6, 10], 2, "main")],
        sets(bench, 80, 10, 2),
      );
      const ramp = ex("upper_a:0", bench, 62.5, [6, 10], 3, "main");
      ramp.reasons = [{ ruleId: "break.return", params: { days: 30, loadFactor: 0.8, from: 80 } }];
      await at(r, 15, "upper_a", [ramp], sets(bench, 62.5, 8, 3, 2));
      await at(
        r,
        8,
        "upper_a",
        [ex("upper_a:0", bench, 62.5, [6, 10], 3, "main")],
        sets(bench, 62.5, 8, 3, 2),
      );
      await at(r, 0.5, "lower_b");
      const main = benchOf((await r.next()).plan);
      expect(main?.sets[0]).toMatchObject({ loadKg: 80, targetRir: 2 });
      expect(main?.reasons).toContainEqual({
        ruleId: "progression.restore",
        params: { from: 62.5, to: 80 },
      });
    });
  });

  it("returns to lower_a after an upper_b done as a sport swap", async () => {
    const { db, clock, u, programId, next } = await ready();
    await seed(db, u.userId, programId, ago(clock, 3), plan("upper_a"));
    await seed(
      db,
      u.userId,
      programId,
      ago(clock, 2),
      plan(
        "upper_b",
        [],
        [{ ruleId: "sport.no_heavy_lower", params: { skipped: "lower_a", hours: 10 } }],
      ),
    );
    const body = await next();
    expect(body.slotKey).toBe("lower_a");
    expect(body.plan.reasons.map((r) => r.ruleId)).not.toContain("sport.no_heavy_lower");
  });

  // Audit 2026-11-11, finding 3: bench planned 3x6-10 at 62.5 kg; set 1 came hard (6 reps, RIR 0),
  // so the session player prefilled 60 kg for sets 2 and 3.
  describe("one bad day", () => {
    const bench = "barbell-bench-press";
    const planned = () => plan("upper_a", [ex("upper_a:0", bench, 62.5, [6, 10], 2, "main")]);
    const badDay: Log[] = [
      { exerciseId: bench, loadKg: 62.5, reps: 6, rir: 0 },
      ...sets(bench, 60, 8, 2, 2),
    ];
    const benchOf = (p: PlannedSession) =>
      p.exercises.find((e) => e.exerciseId === bench) as PlannedExercise;

    it("holds the planned load: a lowered second and third set are not next week's load", async () => {
      const { db, clock, u, programId, next } = await ready();
      await seed(db, u.userId, programId, ago(clock, 6), planned(), badDay);
      await seed(db, u.userId, programId, ago(clock, 1), plan("lower_b"));
      const main = benchOf((await next()).plan);
      expect(main.sets[0]?.loadKg).toBe(62.5);
      expect(main.reasons.map((r) => r.ruleId)).not.toContain("progression.decrease");
    });

    // Finding 9: the session was cut short after one set of 10 @RIR2. The next plan was 65 kg.
    it("earns no step from one set of a planned three, and does from two", async () => {
      for (const [done, next] of [
        [1, 62.5],
        [2, 65],
      ] as const) {
        const r = await ready();
        const { db, clock, u, programId } = r;
        await seed(
          db,
          u.userId,
          programId,
          ago(clock, 6),
          planned(),
          sets(bench, 62.5, 10, 2, done),
        );
        await seed(db, u.userId, programId, ago(clock, 1), plan("lower_b"));
        expect(benchOf((await r.next()).plan).sets[0]?.loadKg, `${done} set(s)`).toBe(next);
      }
    });

    it("lets the lower load stand once it happens two sessions running", async () => {
      const { db, clock, u, programId, next } = await ready();
      await seed(db, u.userId, programId, ago(clock, 6), planned(), badDay);
      await seed(db, u.userId, programId, ago(clock, 3), planned(), badDay);
      await seed(db, u.userId, programId, ago(clock, 1), plan("lower_b"));
      expect(benchOf((await next()).plan).sets[0]?.loadKg).toBe(60);
    });

    it("still follows a load the lifter raised for most sets, or lowered from the first set", async () => {
      for (const [logs, held] of [
        [[{ exerciseId: bench, loadKg: 62.5, reps: 8, rir: 3 }, ...sets(bench, 65, 8, 2, 2)], 65],
        [sets(bench, 60, 8, 2), 60],
      ] as const) {
        const { db, clock, u, programId, next } = await ready();
        await seed(db, u.userId, programId, ago(clock, 6), planned(), [...logs]);
        await seed(db, u.userId, programId, ago(clock, 1), plan("lower_b"));
        expect(benchOf((await next()).plan).sets[0]?.loadKg, String(held)).toBe(held);
      }
    });
  });

  it("carries the reps-first range across sessions", async () => {
    const { db, clock, u, programId, next } = await ready();
    const lateral = "dumbbell-lateral-raise";
    await seed(
      db,
      u.userId,
      programId,
      ago(clock, 6),
      plan("upper_a", [ex("upper_a:5", lateral, 8, [12, 25], 1, "accessory", 4)]),
      sets(lateral, 8, 25, 1, 4),
    );
    await seed(db, u.userId, programId, ago(clock, 5), plan("lower_a"));

    const ub = await next();
    expect(ub.slotKey).toBe("upper_b");
    const first = find(ub.plan, "upper_b:5");
    expect(first.exerciseId).toBe(lateral);
    expect(first.sets[0]).toMatchObject({ loadKg: 8, targetReps: [12, 26] });
    await seed(
      db,
      u.userId,
      programId,
      ago(clock, 4),
      ub.plan,
      sets(lateral, 8, 26, 1, first.sets.length),
    );
    await seed(db, u.userId, programId, ago(clock, 3), plan("lower_b"));

    const ua = await next();
    expect(ua.slotKey).toBe("upper_a");
    expect(find(ua.plan, "upper_a:5").sets[0]).toMatchObject({ loadKg: 8, targetReps: [12, 27] });
  });

  it("keeps a swapped exercise for the same item next time", async () => {
    const { db, clock, u, programId, next } = await ready();
    await seed(
      db,
      u.userId,
      programId,
      ago(clock, 4),
      plan("upper_a", [ex("upper_a:0", "barbell-bench-press", 60, [6, 10], 2, "main")]),
      sets("dumbbell-bench-press", 24, 8, 3).map((l) => ({
        ...l,
        swappedFrom: "barbell-bench-press",
      })),
    );
    for (const [d, slot] of [
      [3, "lower_a"],
      [2, "upper_b"],
      [1, "lower_b"],
    ] as const)
      await seed(db, u.userId, programId, ago(clock, d), plan(slot));
    const body = await next();
    expect(body.slotKey).toBe("upper_a");
    expect(find(body.plan, "upper_a:0").exerciseId).toBe("dumbbell-bench-press");
  });

  it("cuts a stalled main lift by 10% once", async () => {
    const { db, clock, u, programId, next } = await ready("novice");
    const day = (n: number) => new Date(clock.now.getTime() - (16.5 - n) * DAY);
    await db
      .update(programs)
      .set({ startedAt: new Date(day(0).getTime() - HOUR) })
      .where(eq(programs.id, programId));
    const bench = "barbell-bench-press";
    const flat = sets(bench, 80, 8, 2); // same e1RM every time, holds at 80 kg
    const ua = plan("upper_a", [ex("upper_a:0", bench, 80, [6, 10], 2, "main")]);
    const ub = plan("upper_b", [ex("upper_b:1", bench, 80)]);
    // Two full ul4 cycles in 16 days; bench on days 0, 4, 9 and 15.
    for (const [d, p, logs] of [
      [0, ua, flat],
      [1, plan("lower_a"), []],
      [4, ub, flat],
      [5, plan("lower_b"), []],
      [9, ua, flat],
      [10, plan("lower_a"), []],
      [15, ub, flat],
      [16, plan("lower_b"), []],
    ] as const)
      await seed(db, u.userId, programId, day(d), p, [...logs]);

    const body = await next();
    expect(body.slotKey).toBe("upper_a");
    const main = find(body.plan, "upper_a:0");
    expect(main.exerciseId).toBe(bench);
    expect(main.sets[0]?.loadKg).toBe(70); // 80 x 0.9 = 72, rounded down to the 2.5 kg step
    expect(main.reasons).toContainEqual({ ruleId: "stall.detected", params: { step: "reduce" } });
    expect(body.plan.deload).toBe(false);

    // Once: the reduced session restarts the stall window, so the next upper_a is not cut again.
    clock.now = new Date(clock.now.getTime() + 4 * DAY);
    await seed(db, u.userId, programId, ago(clock, 4), body.plan, sets(bench, 70, 8, 2));
    for (const [d, slot] of [
      [3, "lower_a"],
      [2, "upper_b"],
      [1, "lower_b"],
    ] as const)
      await seed(db, u.userId, programId, ago(clock, d), plan(slot));
    const again = find((await next()).plan, "upper_a:0");
    expect(again.sets[0]?.loadKg).toBe(70);
    expect(again.reasons.map((r) => r.ruleId)).not.toContain("stall.detected");
  });

  it.each([
    // An intermediate's flat bench: 16 days (4 sessions) was a stall under the one 14-day rule; now
    // it takes 28 days and 4 sessions, and the cut is 10 %.
    ["intermediate", 16, [8, 8, 8, 8, 8], null],
    ["intermediate", 31, [8, 8, 8, 8, 8, 8, 8, 8, 8], 90],
    // An advanced lifter flat for a month is on track (0-1.5 % a month expected): no cut. A falling
    // e1RM over 28 days and 5+ sessions is a stall, and the cut is 5 %.
    ["advanced", 31, [8, 8, 8, 8, 8, 8, 8, 8, 8], null],
    ["advanced", 31, [8, 8, 8, 7, 7, 7, 7, 6, 6], 95],
  ] as const)(
    "W1: judges a %s's bench at 100 kg over %i days by its level (%j reps)",
    async (level, days, reps, cutTo) => {
      const { db, clock, u, programId, next } = await ready(level);
      // Day 0 is a Monday, so the whole window sits inside the first 5 weeks (no scheduled deload).
      const d0 = Date.parse("2026-09-28T06:00:00+07:00");
      const day = (n: number) => new Date(d0 + n * DAY);
      await db
        .update(programs)
        .set({ startedAt: new Date(d0 - HOUR) })
        .where(eq(programs.id, programId));
      const bench = "barbell-bench-press";
      const ua = plan("upper_a", [ex("upper_a:0", bench, 100, [6, 10], 2, "main")]);
      const ub = plan("upper_b", [ex("upper_b:1", bench, 100)]);
      // upper_b Monday, lower_b Tuesday, upper_a Thursday, lower_a Friday: the bench twice a week,
      // and the upper_a planned on the last day sees bench sessions up to `days` - 3 days apart.
      const week = [
        [0, ub],
        [1, plan("lower_b")],
        [3, ua],
        [4, plan("lower_a")],
      ] as const;
      const rows = [0, 7, 14, 21, 28].flatMap((w) =>
        week.map(([d, p]) => [w + d, p] as const).filter(([d]) => d < days),
      );
      let i = 0;
      for (const [d, p] of rows)
        await seed(
          db,
          u.userId,
          programId,
          day(d),
          p,
          p.exercises.length ? sets(bench, 100, reps[i++] as number, 2) : [],
        );
      expect(i).toBe(reps.length);
      clock.now = new Date(day(days).getTime() + 12 * HOUR);
      const body = await next();
      expect(body.slotKey).toBe("upper_a");
      expect(body.plan.deload).toBe(false);
      const main = find(body.plan, "upper_a:0");
      expect(main.sets[0]?.loadKg).toBe(cutTo ?? 100);
      if (cutTo === null) expect(main.reasons.map((r) => r.ruleId)).not.toContain("stall.detected");
      else
        expect(main.reasons).toContainEqual({
          ruleId: "stall.detected",
          params: { step: "reduce" },
        });
    },
  );

  it("steps a lift that reached the top of its range instead of reading it as a stall", async () => {
    const { db, clock, u, programId, next } = await ready("novice");
    const day = (n: number) => new Date(clock.now.getTime() - (16.5 - n) * DAY);
    await db
      .update(programs)
      .set({ startedAt: new Date(day(0).getTime() - HOUR) })
      .where(eq(programs.id, programId));
    const bench = "barbell-bench-press";
    // 10/10/10 @RIR 2 at 80 kg every time: the e1RM is flat (it cannot rise past r* 12 at one
    // load), yet every set met the double-progression step.
    const top = sets(bench, 80, 10, 2);
    const ua = plan("upper_a", [ex("upper_a:0", bench, 80, [6, 10], 2, "main")]);
    const ub = plan("upper_b", [ex("upper_b:1", bench, 80)]);
    for (const [d, p, logs] of [
      [0, ua, top],
      [1, plan("lower_a"), []],
      [4, ub, top],
      [5, plan("lower_b"), []],
      [9, ua, top],
      [10, plan("lower_a"), []],
      [15, ub, top],
      [16, plan("lower_b"), []],
    ] as const)
      await seed(db, u.userId, programId, day(d), p, [...logs]);

    const main = find((await next()).plan, "upper_a:0");
    expect(main.exerciseId).toBe(bench);
    expect(main.sets[0]?.loadKg).toBe(82.5);
    expect(main.reasons.map((r) => r.ruleId)).toContain("progression.double");
    expect(main.reasons.map((r) => r.ruleId)).not.toContain("stall.detected");
  });

  it("steps a once-a-week lift held a rep short once its sets reach the top with RIR to spare", async () => {
    const { db, clock, u, programId, next } = await ready();
    const day = (n: number) => new Date(clock.now.getTime() - (16.5 - n) * DAY);
    await db
      .update(programs)
      .set({ startedAt: new Date(day(0).getTime() - HOUR) })
      .where(eq(programs.id, programId));
    const squat = "barbell-back-squat";
    const at = (reps: number[], rir: number[]) =>
      reps.map((r, i) => ({ exerciseId: squat, loadKg: 37.5, reps: r, rir: rir[i] ?? 2 }));
    const la = plan("lower_a", [ex("lower_a:0", squat, 37.5, [6, 10], 2, "main")]);
    // Held at 37.5 kg twice a rep short, then 10/10/10 @ RIR 3/3/2: the sets at RIR 3 lie past
    // r* 12 and the reps are capped at the top, so the e1RM reads flat, yet the step is earned.
    for (const [d, p, logs] of [
      [0, la, at([10, 10, 9], [2, 2, 2])],
      [2, plan("upper_b"), []],
      [4, plan("lower_b"), []],
      [6, plan("upper_a"), []],
      [7, la, at([10, 10, 9], [2, 2, 2])],
      [9, plan("upper_b"), []],
      [11, plan("lower_b"), []],
      [13, plan("upper_a"), []],
      [14, la, at([10, 10, 10], [3, 3, 2])],
      [15, plan("upper_b"), []],
      [15.5, plan("lower_b"), []],
      [16, plan("upper_a"), []],
    ] as const)
      await seed(db, u.userId, programId, day(d), p, [...logs]);

    const body = await next();
    expect(body.slotKey).toBe("lower_a");
    const main = find(body.plan, "lower_a:0");
    expect(main.exerciseId).toBe(squat);
    expect(main.sets[0]?.loadKg).toBe(40);
    expect(main.reasons.map((r) => r.ruleId)).toContain("progression.double");
    expect(main.reasons.map((r) => r.ruleId)).not.toContain("stall.detected");
  });

  it.each([
    ["a double-progression step", true],
    ["a heavier load the lifter chose", false],
  ])("starts the stall window again at %s", async (_, planned) => {
    const { db, clock, u, programId, next } = await ready("novice");
    const day = (n: number) => new Date(clock.now.getTime() - (16.5 - n) * DAY);
    await db
      .update(programs)
      .set({ startedAt: new Date(day(0).getTime() - HOUR) })
      .where(eq(programs.id, programId));
    const bench = "barbell-bench-press";
    const at = (load: number, reps: number[]) =>
      reps.map((r) => ({ exerciseId: bench, loadKg: load, reps: r, rir: 2 }));
    const ua = (load: number) =>
      plan("upper_a", [ex("upper_a:0", bench, load, [6, 10], 2, "main")]);
    // Planned as the step, or planned at 80 kg and lifted at 82.5 kg.
    const stepped = ex("upper_b:1", bench, planned ? 82.5 : 80);
    if (planned)
      stepped.reasons = [{ ruleId: "progression.double", params: { from: 80, to: 82.5 } }];
    // 9/9/9 at 80 kg, then the step to 82.5 kg: the first sessions there read a little lower, and
    // the whole window reads flat, but the lift just stepped up.
    for (const [d, p, logs] of [
      [0, ua(80), at(80, [9, 9, 9])],
      [1, plan("lower_a"), []],
      [4, plan("upper_b", [ex("upper_b:1", bench, 80)]), at(80, [9, 9, 9])],
      [5, plan("lower_b"), []],
      [
        9,
        plan("upper_a", [{ ...stepped, itemKey: "upper_a:0", role: "main" }]),
        at(82.5, [8, 7, 7]),
      ],
      [10, plan("lower_a"), []],
      [15, plan("upper_b", [ex("upper_b:1", bench, 82.5)]), at(82.5, [8, 8, 7])],
      [16, plan("lower_b"), []],
    ] as const)
      await seed(db, u.userId, programId, day(d), p, [...logs]);

    const main = find((await next()).plan, "upper_a:0");
    expect(main.exerciseId).toBe(bench);
    expect(main.sets[0]?.loadKg).toBe(82.5);
    expect(main.reasons.map((r) => r.ruleId)).not.toContain("stall.detected");
  });

  it("still judges a lift that only went back to its load after an eased day", async () => {
    const { db, clock, u, programId, next } = await ready("novice");
    const day = (n: number) => new Date(clock.now.getTime() - (16.5 - n) * DAY);
    await db
      .update(programs)
      .set({ startedAt: new Date(day(0).getTime() - HOUR) })
      .where(eq(programs.id, programId));
    const bench = "barbell-bench-press";
    const eased = ex("upper_b:1", bench, 72.5, [6, 10], 3);
    eased.reasons = [{ ruleId: "readiness.easy", params: { from: 80 } }];
    const back = ex("upper_a:0", bench, 80, [6, 10], 2, "main");
    back.reasons = [{ ruleId: "progression.restore", params: { from: 72.5, to: 80 } }];
    // 80 kg flat, an easy day at 72.5 kg (too far from failure to read), then back to 80 kg
    // (planned as a step back up): the return is no new load, so the window is not restarted and
    // the flat lift reads as a stall.
    for (const [d, p, logs] of [
      [0, plan("upper_a", [ex("upper_a:0", bench, 80, [6, 10], 2, "main")]), sets(bench, 80, 7, 2)],
      [1, plan("lower_a"), []],
      [4, plan("upper_b", [eased]), sets(bench, 72.5, 10, 3)],
      [5, plan("lower_b"), []],
      [9, plan("upper_a", [back]), sets(bench, 80, 7, 2)],
      [10, plan("lower_a"), []],
      [15, plan("upper_b", [ex("upper_b:1", bench, 80)]), sets(bench, 80, 7, 2)],
      [16, plan("lower_b"), []],
    ] as const)
      await seed(db, u.userId, programId, day(d), p, [...logs]);

    const main = find((await next()).plan, "upper_a:0");
    expect(main.reasons).toContainEqual({ ruleId: "stall.detected", params: { step: "reduce" } });
  });

  it("does not read a pain cut as a stall (the window restarts at the cut)", async () => {
    const bench = "barbell-bench-press";
    const seedPainCut = async (reason: Reason | null) => {
      const r = await ready("novice");
      const day = (n: number) => new Date(r.clock.now.getTime() - (16.5 - n) * DAY);
      await r.db
        .update(programs)
        .set({ startedAt: new Date(day(0).getTime() - HOUR) })
        .where(eq(programs.id, r.programId));
      const main = (load: number, reasons: Reason[] = []) => ({
        ...ex("upper_a:0", bench, load, [6, 10], 2, "main"),
        reasons,
      });
      const cut = plan("upper_a", [main(70, reason ? [reason] : [])]);
      // Bench on days 0, 4, 9 and 15: 80 x 8, 80 x 8, the planned pain cut 70 x 8, then 70 x 9.
      for (const [d, p, logs] of [
        [0, plan("upper_a", [main(80)]), sets(bench, 80, 8, 2)],
        [1, plan("lower_a"), []],
        [4, plan("upper_b", [ex("upper_b:1", bench, 80)]), sets(bench, 80, 8, 2)],
        [5, plan("lower_b"), []],
        [9, cut, sets(bench, 70, 8, 2)],
        [10, plan("lower_a"), []],
        [15, plan("upper_b", [ex("upper_b:1", bench, 70)]), sets(bench, 70, 9, 2)],
        [16, plan("lower_b"), []],
      ] as const)
        await seed(r.db, r.u.userId, r.programId, day(d), p, [...logs]);
      return find((await r.next()).plan, "upper_a:0");
    };

    // Control: the same numbers with no pain behind the lighter load are a real drop.
    expect((await seedPainCut(null)).reasons).toContainEqual({
      ruleId: "stall.detected",
      params: { step: "reduce" },
    });
    // The lifter cut for long-standing pain: 70 kg stays 70 kg, no second cut and no stall card.
    for (const ruleId of ["pain.chronic", "pain.light"] as const) {
      const main = await seedPainCut({ ruleId, params: { pain: 6 } });
      expect(main.sets[0]?.loadKg).toBe(70);
      expect(main.reasons.map((r) => r.ruleId)).not.toContain("stall.detected");
    }
  });

  it("keeps a flat main lift on a cut and cuts only a real drop", async () => {
    const bench = "barbell-bench-press";
    const ua = plan("upper_a", [ex("upper_a:0", bench, 80, [6, 10], 2, "main")]);
    const ub = plan("upper_b", [ex("upper_b:1", bench, 80)]);
    /** Two full ul4 cycles in 16 days on a cut; bench on days 0, 4, 9 and 15 with the given logs. */
    const seedCut = async (later: ReturnType<typeof sets>) => {
      const r = await ready("novice");
      expect(
        (
          await r.u.put("/api/profile", {
            ...profile,
            level: "novice",
            goal: "lose",
            ratePctPerWeek: 0.5,
          })
        ).status,
      ).toBe(200);
      const day = (n: number) => new Date(r.clock.now.getTime() - (16.5 - n) * DAY);
      await r.db
        .update(programs)
        .set({ startedAt: new Date(day(0).getTime() - HOUR) })
        .where(eq(programs.id, r.programId));
      for (const [d, p, logs] of [
        [0, ua, sets(bench, 80, 8, 2)],
        [1, plan("lower_a"), []],
        [4, ub, later],
        [5, plan("lower_b"), []],
        [9, ua, later],
        [10, plan("lower_a"), []],
        [15, ub, later],
        [16, plan("lower_b"), []],
      ] as const)
        await seed(r.db, r.u.userId, r.programId, day(d), p, [...logs]);
      return r.next();
    };

    // Flat e1RM on a cut is a success: same load, no stall step, and the cut card says why.
    const flat = await seedCut(sets(bench, 80, 8, 2));
    expect(flat.slotKey).toBe("upper_a");
    const kept = find(flat.plan, "upper_a:0");
    expect(kept.exerciseId).toBe(bench);
    expect(kept.sets[0]?.loadKg).toBe(80);
    expect(kept.reasons).toContainEqual({ ruleId: "progress.cut_expectation" });
    expect(kept.reasons.map((r) => r.ruleId)).not.toContain("stall.detected");
    expect(flat.plan.deload).toBe(false);

    // 75 kg x 8 @ RIR 2 is an e1RM of 100, 6.25 % under day 0's 106.7 on all of the last three.
    const drop = await seedCut(sets(bench, 75, 8, 2));
    const cut = find(drop.plan, "upper_a:0");
    expect(cut.exerciseId).toBe(bench);
    expect(cut.sets[0]?.loadKg).toBe(67.5); // 75 x 0.9 = 67.5 on the 2.5 kg step
    expect(cut.reasons).toContainEqual({ ruleId: "stall.detected", params: { step: "reduce" } });
  });

  it("still counts flat main lifts kept on a cut toward the reactive deload", async () => {
    const bench = "barbell-bench-press";
    const row = "barbell-row";
    const ua = plan("upper_a", [
      ex("upper_a:0", bench, 80, [6, 10], 2, "main"),
      ex("upper_a:1", row, 70),
    ]);
    const ub = plan("upper_b", [
      ex("upper_b:0", row, 70, [6, 10], 2, "main"),
      ex("upper_b:1", bench, 80),
    ]);
    const r = await ready("novice");
    expect(
      (
        await r.u.put("/api/profile", {
          ...profile,
          level: "novice",
          goal: "lose",
          ratePctPerWeek: 0.5,
        })
      ).status,
    ).toBe(200);
    const day = (n: number) => new Date(r.clock.now.getTime() - (16.5 - n) * DAY);
    await r.db
      .update(programs)
      .set({ startedAt: new Date(day(0).getTime() - HOUR) })
      .where(eq(programs.id, r.programId));
    const flat = [...sets(bench, 80, 8, 2), ...sets(row, 70, 8, 2)];
    for (const [d, p, logs] of [
      [0, ua, flat],
      [1, plan("lower_a"), []],
      [4, ub, flat],
      [5, plan("lower_b"), []],
      [9, ua, flat],
      [10, plan("lower_a"), []],
      [15, ub, flat],
      [16, plan("lower_b"), []],
    ] as const)
      await seed(r.db, r.u.userId, r.programId, day(d), p, [...logs]);
    // Without pain or fatigue, two kept lifts are no reason to deload (the flat case above).
    expect((await r.next()).plan.deload).toBe(false);
    // Joint pain this week plus two stalled main lifts ("keep" on a cut) is a reactive deload.
    await r.db.update(sessions).set({ jointPain: true }).where(eq(sessions.userId, r.u.userId));
    const next = await r.next();
    expect(next.plan.deload).toBe(true);
    expect(next.plan.reasons.map((x) => x.ruleId)).toContain("deload.reactive");
    expect(find(next.plan, "upper_a:0").reasons.map((x) => x.ruleId)).not.toContain(
      "stall.detected",
    );
  });
});

describe("after a day marked ill", () => {
  it("eases the first session back once, and only for a sick mark after the last session", async () => {
    const { db, clock, u, programId, next } = await ready();
    await seed(
      db,
      u.userId,
      programId,
      ago(clock, 4),
      plan("upper_b", [ex("upper_b:0", "barbell-bench-press", 60, [6, 10], 2, "main")]),
      sets("barbell-bench-press", 60, 8, 2),
    );
    const before = await next();
    expect(before.plan.reasons.map((r) => r.ruleId)).not.toContain("illness.return");
    // Marked ill yesterday (the route allows the 6 days before today).
    const yesterday = new Date(ago(clock, 1).getTime() + 7 * HOUR).toISOString().slice(0, 10);
    expect((await u.put("/api/day-flag", { kind: "sick", day: yesterday })).status).toBe(200);
    const eased = await next();
    expect(eased.plan.reasons).toContainEqual({ ruleId: "illness.return" });
    for (const e of eased.plan.exercises)
      for (const s of e.sets)
        if (s.targetRir !== null) expect(s.targetRir).toBeGreaterThanOrEqual(2);
    // A session done after the sick day: the next one is back to normal.
    await seed(db, u.userId, programId, ago(clock, 0.1), plan(eased.slotKey));
    expect((await next()).plan.reasons.map((r) => r.ruleId)).not.toContain("illness.return");
  });

  it("refuses a mark for a day outside today and the 6 days before", async () => {
    const { clock, u } = await ready();
    const day = (n: number) =>
      new Date(ago(clock, n).getTime() + 7 * HOUR).toISOString().slice(0, 10);
    expect((await u.put("/api/day-flag", { kind: "travel", day: day(6) })).status).toBe(200);
    expect((await u.put("/api/day-flag", { kind: "travel", day: day(7) })).status).toBe(422);
    expect((await u.put("/api/day-flag", { kind: "travel", day: day(-1) })).status).toBe(422);
    // Not a calendar day, and not a kind.
    expect((await u.put("/api/day-flag", { kind: "travel", day: "2026-02-30" })).status).toBe(422);
    const bad = await u.put("/api/day-flag", { kind: "holiday" });
    expect(await bad.json()).toEqual({
      error: "invalid",
      message: "Chọn ốm, đi xa hoặc nghỉ vì việc khác",
    });
  });
});

describe("readiness: a lighter session offered after a short night or on a sick day", () => {
  /** Bench on upper_a 4 days ago, then lower_b 2 days ago: the next session is upper_a again. */
  const benchBefore = async (
    env: Awaited<ReturnType<typeof ready>>,
    loadKg: number,
    reasons: Reason[] = [],
  ) => {
    const { db, clock, u, programId } = env;
    const p = plan("upper_a", [ex("upper_a:0", "barbell-bench-press", loadKg, [6, 10], 2, "main")]);
    p.exercises[0]!.reasons = reasons;
    await seed(
      db,
      u.userId,
      programId,
      ago(clock, 4),
      p,
      sets("barbell-bench-press", loadKg, 8, 2),
    );
    await seed(db, u.userId, programId, ago(clock, 2), plan("lower_b"));
  };

  it("offers it after a logged night under 6 hours, and builds the easy plan on request", async () => {
    const env = await ready();
    const { u, next } = env;
    await benchBefore(env, 80);
    expect((await next()).readiness).toBeNull();
    // 01:00 to 06:10 is 310 minutes, logged for this morning.
    expect((await u.post("/api/sleep", { bedTime: "01:00", wakeTime: "06:10" })).status).toBe(200);
    const normal = await next();
    expect(normal.readiness).toEqual({ reason: "short_sleep", minutes: 310 });
    expect(normal.plan.reasons.map((r) => r.ruleId)).not.toContain("readiness.easy");

    const easy = await next("?easy=1");
    expect(easy.readiness).toEqual({ reason: "short_sleep", minutes: 310 });
    expect(easy.slotKey).toBe(normal.slotKey);
    expect(easy.plan.reasons).toContainEqual({ ruleId: "readiness.easy" });
    const bench = (p: PlannedSession) =>
      p.exercises.find((e) => e.exerciseId === "barbell-bench-press") as PlannedExercise;
    const from = bench(normal.plan).sets[0]!.loadKg as number;
    expect(bench(easy.plan).sets[0]!.loadKg).toBe(roundToIncrement(from * 0.9, 2.5, "down"));
    expect(bench(easy.plan).sets).toHaveLength(bench(normal.plan).sets.length - 1);
    expect(bench(easy.plan).sets[0]!.targetRir).toBe(bench(normal.plan).sets[0]!.targetRir! + 1);
    // Short sessions can be easy too.
    const both = await next("?minutes=25&easy=1");
    expect(both.plan.reasons).toContainEqual({ ruleId: "readiness.easy" });
    expect(both.plan.estimatedMinutes).toBeLessThanOrEqual(25);
    expect((await u.get("/api/sessions/next?easy=yes")).status).toBe(422);
  });

  it("says nothing for a night of 6 hours or more, or a short night logged on another day", async () => {
    const { db, clock, u, next } = await ready();
    // 23:00 to 05:40 is 400 minutes.
    expect((await u.post("/api/sleep", { bedTime: "23:00", wakeTime: "05:40" })).status).toBe(200);
    expect((await next()).readiness).toBeNull();
    await db.delete(sleepLogs);
    await db.insert(sleepLogs).values({
      userId: u.userId,
      day: addDays(localDate(clock.now), -1),
      bedTime: "02:00",
      wakeTime: "06:00",
      minutes: 240,
    });
    expect((await next()).readiness).toBeNull();
  });

  it("offers it on a day marked ill, where the plan is already eased and easy takes a set off", async () => {
    const env = await ready();
    const { clock, u, next } = env;
    await benchBefore(env, 80);
    const today = localDate(clock.now);
    expect((await u.put("/api/day-flag", { kind: "sick", day: today })).status).toBe(200);
    const normal = await next();
    expect(normal.readiness).toEqual({ reason: "sick" });
    expect(normal.plan.reasons).toContainEqual({ ruleId: "illness.return" });
    const easy = await next("?easy=1");
    expect(easy.plan.reasons).toContainEqual({ ruleId: "readiness.easy" });
    const bench = (p: PlannedSession) =>
      p.exercises.find((e) => e.exerciseId === "barbell-bench-press") as PlannedExercise;
    // Never a second 10 % cut: 80 x 0.9 = 72, down to 70, in both.
    expect(bench(normal.plan).sets[0]!.loadKg).toBe(70);
    expect(bench(easy.plan).sets[0]!.loadKg).toBe(70);
    expect(bench(easy.plan).sets).toHaveLength(bench(normal.plan).sets.length - 1);
    // The same exercises at the same loads, only fewer sets.
    const loads = (p: PlannedSession) => p.exercises.map((e) => [e.exerciseId, e.sets[0]?.loadKg]);
    expect(loads(easy.plan)).toEqual(loads(normal.plan));
    // A travel mark is not a reason.
    expect((await u.put("/api/day-flag", { kind: "travel", day: today })).status).toBe(200);
    expect((await next()).readiness).toBeNull();
  });

  it("offers nothing in a deload week, after a long break, or once a session is done today", async () => {
    const short = { bedTime: "01:00", wakeTime: "06:10" };
    {
      const { db, clock, u, programId, next } = await ready();
      expect((await u.post("/api/sleep", short)).status).toBe(200);
      // A deload session yesterday (the default clock is a Wednesday) makes the week a deload.
      await seed(db, u.userId, programId, ago(clock, 1), plan("upper_a"), [], true);
      const body = await next();
      expect(body.plan.deload).toBe(true);
      expect(body.readiness).toBeNull();
      expect((await next("?easy=1")).plan).toEqual(body.plan);
    }
    {
      const { db, clock, u, programId, next } = await ready();
      expect((await u.post("/api/sleep", short)).status).toBe(200);
      await seed(db, u.userId, programId, ago(clock, 20), plan("upper_a"));
      const body = await next();
      expect(body.plan.reasons.map((r) => r.ruleId)).toContain("break.return");
      expect(body.readiness).toBeNull();
    }
    {
      const { db, clock, u, programId, next } = await ready();
      expect((await u.post("/api/sleep", short)).status).toBe(200);
      await seed(db, u.userId, programId, ago(clock, 0.1), plan("upper_a"));
      expect((await next()).readiness).toBeNull();
    }
  });

  it("goes straight back to the load from before after an easy session", async () => {
    const env = await ready();
    await benchBefore(env, 70, [{ ruleId: "readiness.easy", params: { from: 80 } }]);
    const body = await env.next();
    const bench = body.plan.exercises.find((e) => e.exerciseId === "barbell-bench-press");
    expect(bench?.sets[0]?.loadKg).toBe(80);
  });
});

describe("audit regressions (training wiring)", () => {
  it("CODE-7: every mesocycle gets the same 6 hard weeks before the scheduled deload", async () => {
    const { db, clock, u, programId, next } = await ready();
    const thisMonday = new Date(`${weekStartLocal(clock.now)}T00:00:00+07:00`).getTime();
    const week0 = thisMonday - 12 * 7 * DAY; // now is Wednesday of week 12
    await db
      .update(programs)
      .set({ startedAt: new Date(week0) })
      .where(eq(programs.id, programId));
    // Weeks 0-5 hard (two sessions each), week 6 deload (the engine asks for it), weeks 7-11 hard.
    await trainedWeeks(db, u.userId, programId, week0, 6);
    for (const d of [1, 4]) {
      clock.now = new Date(week0 + (6 * 7 + d) * DAY + 12 * HOUR);
      const light = await next();
      expect(light.plan.deload).toBe(true); // first cycle: 6 hard weeks, then deload
      await seed(db, u.userId, programId, clock.now, light.plan, [], true);
    }
    await trainedWeeks(db, u.userId, programId, week0, 5, 7);
    clock.now = new Date(thisMonday + 2 * DAY);
    const w12 = await next();
    // Only 5 hard weeks (7-11) since the deload week: the cadence should match the first cycle.
    expect(w12.plan.reasons.map((r) => r.ruleId)).not.toContain("deload.scheduled");
    await seed(db, u.userId, programId, clock.now, w12.plan);
    await seed(db, u.userId, programId, new Date(thisMonday + 4 * DAY), plan("lower_a"));
    clock.now = new Date(thisMonday + 9 * DAY); // week 13: 6 hard weeks (7-12) since the deload
    expect((await next()).plan.reasons.map((r) => r.ruleId)).toContain("deload.scheduled");
  });

  it("CODE-8: a 'reduce' planned in a session abandoned before any set does not move the ladder to 'swap'", async () => {
    const { db, clock, u, programId, next } = await ready("novice");
    const bench = "barbell-bench-press";
    const flat = sets(bench, 80, 8, 2);
    const ua = plan("upper_a", [ex("upper_a:0", bench, 80, [6, 10], 2, "main")]);
    const ub = plan("upper_b", [ex("upper_b:1", bench, 80)]);
    const cycle = async (startMs: number) => {
      const day = (n: number) => new Date(startMs + n * DAY);
      for (const [d, p, logs] of [
        [0, ua, flat],
        [1, plan("lower_a"), []],
        [4, ub, flat],
        [5, plan("lower_b"), []],
        [9, ua, flat],
        [10, plan("lower_a"), []],
        [15, ub, flat],
        [16, plan("lower_b"), []],
      ] as const)
        await seed(db, u.userId, programId, day(d), p, [...logs]);
    };
    const t0 = clock.now.getTime() - 16.5 * DAY;
    await db
      .update(programs)
      .set({ startedAt: new Date(t0 - HOUR) })
      .where(eq(programs.id, programId));
    await cycle(t0);
    const first = await next();
    expect(find(first.plan, "upper_a:0").reasons).toContainEqual({
      ruleId: "stall.detected",
      params: { step: "reduce" },
    });
    // The lifter opens that session and abandons it before any set: the reduce never happened.
    const id = crypto.randomUUID();
    await db.insert(sessions).values({
      id,
      userId: u.userId,
      programId,
      templateKey: "ul4",
      slotKey: "upper_a",
      status: "abandoned",
      plan: first.plan,
      startedAt: clock.now,
      finishedAt: null,
      deload: false,
    });
    // Two more flat ul4 cycles at the same 80 kg (the load was never cut).
    const t1 = clock.now.getTime() + DAY;
    await cycle(t1);
    clock.now = new Date(t1 + 16.5 * DAY);
    const again = await next();
    expect(again.slotKey).toBe("upper_a");
    expect(find(again.plan, "upper_a:0").reasons).toContainEqual({
      ruleId: "stall.detected",
      params: { step: "reduce" },
    });
  });
  it("CODE-3: a gainer on double progression (50x9, 50x10, 52.5x8 x3) is not cut 10%", async () => {
    const { db, clock, u, programId, next } = await ready("novice");
    expect(
      (
        await u.put("/api/profile", {
          ...profile,
          level: "novice",
          goal: "gain",
          ratePctPerWeek: 0.25,
        })
      ).status,
    ).toBe(200);
    const day = (n: number) => new Date(clock.now.getTime() - (16.5 - n) * DAY);
    await db
      .update(programs)
      .set({ startedAt: new Date(day(0).getTime() - HOUR) })
      .where(eq(programs.id, programId));
    const bench = "barbell-bench-press";
    const ua = (kg: number) => plan("upper_a", [ex("upper_a:0", bench, kg, [6, 10], 2, "main")]);
    const ub = (kg: number) => plan("upper_b", [ex("upper_b:1", bench, kg)]);
    // Double progression as nextPrescription itself prescribes it: 50x9, 50x10 (top) -> 52.5 x8.
    for (const [d, p, logs] of [
      [0, ub(50), sets(bench, 50, 9, 2)],
      [1, plan("lower_b"), []],
      [3, ua(50), sets(bench, 50, 10, 2)],
      [4, plan("lower_a"), []],
      [7, ub(52.5), sets(bench, 52.5, 8, 2)],
      [8, plan("lower_b"), []],
      [10, ua(52.5), sets(bench, 52.5, 8, 2)],
      [11, plan("lower_a"), []],
      [14, ub(52.5), sets(bench, 52.5, 8, 2)],
      [15, plan("lower_b"), []],
    ] as const)
      await seed(db, u.userId, programId, day(d), p, [...logs]);
    const body = await next();
    expect(body.slotKey).toBe("upper_a");
    const main = find(body.plan, "upper_a:0");
    expect({ load: main.sets[0]?.loadKg, reasons: main.reasons.map((r) => r.ruleId) }).toEqual({
      load: 52.5,
      reasons: expect.not.arrayContaining(["stall.detected"]),
    });
  });
});

describe("bodyweight lifts", () => {
  it("BW-UNDER-RANGE: push-ups short of 8 for two sessions plan a lower bottom, at RIR 2", async () => {
    const { db, clock, u, programId, next } = await ready();
    // Home dumbbells, no bench: push-ups are the chest lifts.
    await u.put("/api/equipment", { equipmentIds: ["dumbbells", "bodyweight"] });
    const bw = (n: number[]): Log[] =>
      n.map((reps) => ({ exerciseId: "push-up", loadKg: null, reps, rir: 1 }));
    const pushUp = (itemKey: string) => ex(itemKey, "push-up", null, [8, 20], 2, "main");
    await seed(
      db,
      u.userId,
      programId,
      ago(clock, 6),
      plan("upper_a", [pushUp("upper_a:0")]),
      bw([5, 4, 4]),
    );
    await seed(db, u.userId, programId, ago(clock, 5), plan("lower_a"));
    await seed(
      db,
      u.userId,
      programId,
      ago(clock, 4),
      plan("upper_b", [pushUp("upper_b:1")]),
      bw([5, 4, 4]),
    );
    await seed(db, u.userId, programId, ago(clock, 3), plan("lower_b"));

    const ua = await next();
    expect(ua.slotKey).toBe("upper_a");
    const main = find(ua.plan, "upper_a:0");
    expect(main.exerciseId).toBe("push-up");
    // lastReps: the 5 done last time, kept inside the new range.
    expect(main.sets[0]).toEqual({ targetReps: [7, 20], targetRir: 2, loadKg: null, lastReps: 7 });
    expect(main.reasons).toContainEqual({ ruleId: "progression.decrease", params: { bottom: 7 } });
    expect(main.reasons.map((r) => r.ruleId)).not.toContain("calibration.first_set");
  });
});
