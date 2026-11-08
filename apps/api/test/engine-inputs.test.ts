import { EQUIPMENT, exerciseById } from "@forge/content";
import { programs, sessions, setLogs, sleepLogs } from "@forge/db";
import {
  addDays,
  buildSession,
  fractionalSetsFromPlans,
  localDate,
  type PlannedExercise,
  type PlannedSession,
  PREGNANCY_NO_AUTO_CORE,
  projectWeek,
  type Reason,
  TEMPLATES,
  type WeekOverview,
  weekStartLocal,
} from "@forge/engine";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { type AssembledSession, loadEngineInputs } from "../src/training/assemble.ts";
import { authed, setupApp } from "./utils.ts";

const DAY = 86_400_000;
const HOUR = 3_600_000;
const FULL_GYM = EQUIPMENT.map((q) => q.id);
const UL4 = TEMPLATES.ul4.slots.map((s) => s.key);
const BENCH = "barbell-bench-press";
const DB_BENCH = "dumbbell-bench-press";
const MONDAY = "2026-11-02";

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

/** A 4-day user with an active program; `inputs()` is what the builder gets right now. */
async function ready(
  over: Partial<Record<keyof typeof profile, unknown>> = {},
  equipmentIds = FULL_GYM,
  at?: Date,
) {
  const { db, app, clock } = await setupApp(at);
  const u = await authed(app, db, clock);
  expect((await u.put("/api/profile", { ...profile, ...over })).status).toBe(200);
  expect((await u.put("/api/equipment", { equipmentIds })).status).toBe(200);
  const { programId } = (await (await u.post("/api/program", {})).json()) as { programId: string };
  return { db, clock, u, programId, inputs: () => loadEngineInputs(db, u.userId, clock.now) };
}
type Ready = Awaited<ReturnType<typeof ready>>;

const find = (p: PlannedSession, itemKey: string) =>
  p.exercises.find((e) => e.itemKey === itemKey) as PlannedExercise;

// --- Seeded history (the stall tests) -------------------------------------------------------

/** Bench on an item of a stored plan; `loadKg` null is a calibration set (no planned load). */
const bench = (
  itemKey: string,
  loadKg: number | null,
  reasons: Reason[] = [],
  targetReps: [number, number] = [6, 10],
): PlannedExercise => ({
  itemKey,
  exerciseId: BENCH,
  role: itemKey === "upper_a:0" ? "main" : "secondary",
  sets: Array.from({ length: 3 }, () => ({
    targetReps: [targetReps[0], targetReps[1]] as [number, number],
    targetRir: 2,
    loadKg,
  })),
  restSec: 120,
  substitutes: [],
  reasons,
});

const plan = (slotKey: string, exercises: PlannedExercise[] = []): PlannedSession => ({
  templateKey: "ul4",
  slotKey,
  nameVi: slotKey,
  exercises,
  estimatedMinutes: 60,
  deload: false,
  reasons: [],
});

/**
 * Done sessions `day` days after `start` (the program starts an hour before). Every planned
 * exercise logs 3 x `repsOn(day)` @ RIR 2 at its planned load, `calibrationKg` for a calibration set.
 */
async function history(
  r: Ready,
  start: number,
  rows: Array<[number, PlannedSession]>,
  calibrationKg = 80,
  repsOn: (day: number) => number = () => 8,
) {
  await r.db
    .update(programs)
    .set({ startedAt: new Date(start - HOUR) })
    .where(eq(programs.id, r.programId));
  const ids: string[] = [];
  for (const [day, p] of rows) {
    const id = crypto.randomUUID();
    ids.push(id);
    const at = new Date(start + day * DAY);
    await r.db.insert(sessions).values({
      id,
      userId: r.u.userId,
      programId: r.programId,
      templateKey: "ul4",
      slotKey: p.slotKey,
      status: "done",
      plan: p,
      startedAt: at,
      finishedAt: new Date(at.getTime() + HOUR),
    });
    for (const pe of p.exercises)
      await r.db.insert(setLogs).values(
        [0, 1, 2].map((i) => ({
          id: crypto.randomUUID(),
          userId: r.u.userId,
          sessionId: id,
          exerciseId: pe.exerciseId,
          setIndex: i,
          loadKg:
            pe.sets[0]?.loadKg ??
            (exerciseById(pe.exerciseId)?.loadType === "external" ? calibrationKg : null),
          reps: repsOn(day),
          rir: 2,
          pain: null,
          painKind: null,
          isWarmup: false,
          completedAt: new Date(at.getTime() + (i + 1) * 60_000),
          swappedFrom: null,
        })),
      );
  }
  return ids;
}

// The stall-window mechanics are pinned on the novice rule (14 days, 3 sessions, +1 %); the trained
// levels' longer windows (STALL in @forge/engine) have their own tests.
describe("stall window", () => {
  const ua = (load: number | null, reasons: Reason[] = [], reps?: [number, number]) =>
    plan("upper_a", [bench("upper_a:0", load, reasons, reps)]);
  const repsFirst = (reps: number): Reason => ({
    ruleId: "progression.reps_first",
    params: { reps },
  });
  /** upper_b on day 2 with the bench, at 80 kg, as its secondary press. */
  const UB = plan("upper_b", [bench("upper_b:1", 80)]);
  /**
   * Two and a half ul4 cycles in 17 days, upper days on 0, 2, 8, 10 and 16; the stall actions
   * after. A calibration set logs `calibrationKg`; `sleep16` is the night before day 16 (minutes).
   */
  const stallsAfter = async (
    ua0: PlannedSession,
    ub2: PlannedSession,
    ua8 = ua(80),
    ua16 = ua(80),
    calibrationKg = 80,
    sleep16?: number,
  ) => {
    const r = await ready({ level: "novice" });
    const start = r.clock.now.getTime() - 17.5 * DAY;
    if (sleep16 !== undefined)
      await r.db.insert(sleepLogs).values({
        userId: r.u.userId,
        day: localDate(new Date(start + 16 * DAY)),
        bedTime: "23:00",
        wakeTime: "07:00",
        minutes: sleep16,
      });
    const rows: Array<[number, PlannedSession]> = [
      [0, ua0],
      [1, plan("lower_a")],
      [2, ub2],
      [3, plan("lower_b")],
      [8, ua8],
      [9, plan("lower_a")],
      [10, plan("upper_b")],
      [11, plan("lower_b")],
      [16, ua16],
      [17, plan("lower_a")],
    ];
    await history(r, start, rows, calibrationKg);
    return (await r.inputs()).input.stallActions;
  };

  it("leaves the calibration session out: it plus two flat sessions over 16 days is no stall", async () => {
    // The same 80 x 8 @ 2 three times, but the first was a load the lifter picked (no plan load).
    expect((await stallsAfter(ua(null), plan("upper_b"))).get("upper_a:0")).toBeUndefined();
  });

  it("reads the same three sessions as a stall when the first one had a planned load", async () => {
    expect((await stallsAfter(ua(80), plan("upper_b"))).get("upper_a:0")).toBe("reduce");
  });

  it("leaves out a session after a short night, eased or not: two rested ones judge nothing yet", async () => {
    // The newest of the three flat sessions came after a 5-hour night: it says how the night went,
    // not that the lift stalled (spec §197 checks recovery before a cut). A full night still cuts.
    const flat = [ua(80), plan("upper_b"), ua(80), ua(80), 80] as const;
    expect((await stallsAfter(...flat, 300)).get("upper_a:0")).toBeUndefined();
    expect((await stallsAfter(...flat, 450)).get("upper_a:0")).toBe("reduce");
    const easy = { ...ua(80), reasons: [{ ruleId: "readiness.easy" } as Reason] };
    expect(
      (await stallsAfter(ua(80), plan("upper_b"), ua(80), easy)).get("upper_a:0"),
    ).toBeUndefined();
  });

  it("still cuts three flat sessions after the calibration, over 14 days", async () => {
    expect((await stallsAfter(ua(null), UB)).get("upper_a:0")).toBe("reduce");
  });

  it("never adds a cut: a lighter calibration, then three flat sessions, is no stall", async () => {
    // 75 kg picked, then 80 kg held: the climb from the pick still counts, as it did before.
    expect((await stallsAfter(ua(null), UB, ua(80), ua(80), 75)).size).toBe(0);
  });

  it("never makes a cut's call harsher: the milder reading stands", async () => {
    // On a cut: 67.5 kg picked, 75, then 70 three times. With the pick in, the last three sit
    // within 5 % of the earlier median ("keep"); left out, they sit 7 % under 75 (a reduce).
    const r = await ready({ level: "novice", goal: "lose", ratePctPerWeek: 0.5 });
    const ub = (load: number) => plan("upper_b", [bench("upper_b:1", load)]);
    const rows: Array<[number, PlannedSession]> = [
      [0, ua(null)],
      [1, plan("lower_a")],
      [2, ub(75)],
      [3, plan("lower_b")],
      [8, ua(70)],
      [9, plan("lower_a")],
      [10, ub(70)],
      [11, plan("lower_b")],
      [16, ua(70)],
      [17, plan("lower_a")],
    ];
    await history(r, r.clock.now.getTime() - 17.5 * DAY, rows, 67.5);
    expect((await r.inputs()).input.stallActions.get("upper_a:0")).toBe("keep");
  });

  it("does not judge a lift while its newest plan is a reps-first step, up to the cap", async () => {
    const step = (reps: number) => ua(80, [repsFirst(reps)], [6, reps]);
    expect((await stallsAfter(ua(null), UB, ua(80), step(11))).size).toBe(0);
    expect((await stallsAfter(ua(null), UB, ua(80), step(13))).size).toBe(0);
  });

  it("nor while it holds the range a reps-first step raised", async () => {
    const step = ua(80, [repsFirst(11)], [6, 11]);
    expect((await stallsAfter(ua(null), UB, step, ua(80, [], [6, 11]))).size).toBe(0);
  });

  /**
   * A bench day a week (`[day, kg, reps]`) with the other sessions of the week around it, judged
   * half a day after the last bench.
   */
  const steps = async (benches: Array<[number, number, number]>) => {
    const r = await ready({ level: "novice" });
    const fill = benches.flatMap(
      ([day]): Array<[number, PlannedSession]> => [
        [day + 1, plan("lower_a")],
        [day + 2, plan("upper_b")],
        [day + 3, plan("lower_b")],
      ],
    );
    const rows = benches.map(([day, kg]): [number, PlannedSession] => [day, ua(kg)]);
    const repsOn = (day: number) => benches.find(([d]) => d === day)?.[2] ?? 8;
    const last = benches.at(-1)?.[0] ?? 0;
    const start = r.clock.now.getTime() - (last + 0.5) * DAY;
    const done = [...rows, ...fill].filter(([day]) => day <= last);
    await history(r, start, done, 80, repsOn);
    return (await r.inputs()).input.stallActions;
  };

  it("reads no stall right after a load step, in a window of just 3 points", async () => {
    // 65 x 10, then 67.5 x 7 and x 8: e1RM 91, 87.75, 90, a fit under 1 %.
    expect(
      await steps([
        [0, 65, 10],
        [7, 67.5, 7],
        [14, 67.5, 8],
      ]),
    ).toEqual(new Map());
  });

  it("still cuts a lift flat for 3 sessions at the new load", async () => {
    const stalls = await steps([
      [0, 65, 10],
      [7, 67.5, 7],
      [14, 67.5, 7],
      [21, 67.5, 7],
    ]);
    expect(stalls.get("upper_a:0")).toBe("reduce");
  });

  it("judges it again once it holds at the cap, where no rep is added", async () => {
    const step = ua(80, [repsFirst(13)], [6, 13]);
    const stalls = await stallsAfter(ua(null), UB, step, ua(80, [], [6, 13]));
    expect(stalls.get("upper_a:0")).toBe("reduce");
  });
});

describe("stall attendance", () => {
  /** `weeks` weeks of flat bench on the given weekdays (Monday = 0), read the Monday after. */
  const flatWeeks = async (weekdays: number[], weeks: number) => {
    const r = await ready({ level: "novice" });
    const monday = Date.parse(`${weekStartLocal(r.clock.now)}T06:00:00+07:00`) - weeks * 7 * DAY;
    const rows: Array<[number, PlannedSession]> = [];
    for (let w = 0; w < weeks; w++)
      for (const d of weekdays) {
        const slotKey = UL4[rows.length % UL4.length] as string;
        const item =
          slotKey === "upper_a" ? "upper_a:0" : slotKey === "upper_b" ? "upper_b:1" : null;
        rows.push([w * 7 + d + 0.5, plan(slotKey, item ? [bench(item, 80)] : [])]);
      }
    await history(r, monday, rows);
    r.clock.now = new Date(monday + weeks * 7 * DAY);
    return (await r.inputs()).input.stallActions;
  };

  it("counts 3 sessions a week on a 4-day plan as on target (Tuần's 3 of 4)", async () => {
    expect((await flatWeeks([0, 2, 4], 3)).get("upper_a:0")).toBe("reduce");
  });

  it("still does not judge a lift trained 2 times a week on a 4-day plan", async () => {
    expect((await flatWeeks([0, 3], 3)).size).toBe(0);
  });
});

// --- Training by the plan through the API (equipment and swaps) -----------------------------

/**
 * Trains the next session as planned at `day` 18:00: the planned load (a first set takes 40 kg,
 * 10 kg on single-joint work), the bottom of the range + 1 at the target RIR, so loads hold and
 * every e1RM stays flat. `swap` logs that item as another exercise (the SwapSheet).
 */
async function train(r: Ready, day: string, swap?: { itemKey: string; to?: string }) {
  r.clock.now = new Date(`${day}T18:00:00+07:00`);
  const start = r.clock.now.getTime();
  const next = (await (await r.u.get("/api/sessions/next")).json()) as {
    slotKey: string;
    plan: PlannedSession;
  };
  const p = next.plan;
  const id = crypto.randomUUID();
  const ops: unknown[] = [
    {
      op: "session.start",
      id,
      slotKey: next.slotKey,
      templateKey: p.templateKey,
      plan: p,
      startedAt: new Date(start).toISOString(),
    },
  ];
  let minute = 1;
  for (const pe of p.exercises) {
    const to = swap?.itemKey === pe.itemKey ? (swap.to ?? pe.substitutes[0]) : undefined;
    const ex = exerciseById(to ?? pe.exerciseId);
    const loaded = ex?.loadType === "external" && pe.role !== "plyo";
    const first = ex?.pattern === "isolation" || ex?.pattern === "core" ? 10 : 40;
    for (const [k, s] of pe.sets.entries())
      ops.push({
        op: "set.log",
        id: crypto.randomUUID(),
        sessionId: id,
        exerciseId: ex?.id,
        setIndex: k,
        loadKg: loaded ? ((to ? null : s.loadKg) ?? first) : null,
        reps: s.targetReps[0] + 1,
        rir: s.targetRir,
        pain: null,
        isWarmup: false,
        completedAt: new Date(start + minute++ * 120_000).toISOString(),
        swappedFrom: to ? pe.exerciseId : null,
      });
  }
  ops.push({
    op: "session.finish",
    id,
    finishedAt: new Date(start + 70 * 60_000).toISOString(),
    srpe: 7,
    feeling: "ok",
    jointPain: false,
  });
  r.clock.now = new Date(start + 75 * 60_000);
  const res = (await (await r.u.post("/api/sync", { ops })).json()) as { rejected: unknown[] };
  expect(res.rejected).toEqual([]);
  return p;
}

/** Training days of week `w` (Mon, Tue, Thu, Fri) from MONDAY. */
const weekDays = (w: number) => [0, 1, 3, 4].map((d) => addDays(MONDAY, w * 7 + d));

/** The builder's item map as it was built before: the latest done session of each slot. */
function itemMapBefore(all: AssembledSession[]) {
  const map = new Map<string, string>();
  for (const slotKey of UL4) {
    const s = all.filter((x) => x.status === "done" && x.slotKey === slotKey).at(-1);
    const logs = (s?.logs ?? []) as Array<{ exerciseId: string; swappedFrom?: string | null }>;
    for (const pe of s?.plan.exercises ?? []) {
      const swap = logs.findLast((l) => l.swappedFrom === pe.exerciseId);
      map.set(pe.itemKey, swap?.exerciseId ?? pe.exerciseId);
    }
  }
  return map;
}

/**
 * In a full gym with no pain, every slot's plan is the one the earlier item map gave, apart from
 * the plyo and core rotation (spec §4.3), which is the new map's own.
 */
async function expectSamePlans(r: Ready) {
  const { input, sessions: all } = await r.inputs();
  const rotation = [...input.lastExerciseForItem].filter(
    ([k, id]) => /:(plyo|fill):/.test(k) || exerciseById(id)?.pattern === "core",
  );
  const before = {
    ...input,
    lastExerciseForItem: new Map([...itemMapBefore(all), ...rotation]),
  };
  for (const slotKey of UL4)
    expect(buildSession({ ...input, slotKey })).toEqual(buildSession({ ...before, slotKey }));
}

describe("exercise picks", () => {
  it("goes back to the ranked exercises once the full gym is back", {
    timeout: 120_000,
  }, async () => {
    const r = await ready({}, ["dumbbells", "bodyweight"], new Date(`${MONDAY}T06:00:00+07:00`));
    const hotel = [];
    for (const day of weekDays(0)) hotel.push(await train(r, day));
    const mains = (ps: PlannedSession[]) =>
      ps.map((p) => p.exercises.find((e) => e.role === "main")?.exerciseId);
    expect(mains(hotel)).toEqual([
      "push-up",
      "goblet-squat",
      "bent-over-dumbbell-row",
      "dumbbell-romanian-deadlift",
    ]);

    expect((await r.u.put("/api/equipment", { equipmentIds: FULL_GYM })).status).toBe(200);
    const ua = await train(r, weekDays(1)[0] as string);
    expect(ua.slotKey).toBe("upper_a");
    expect(ua.exercises[0]?.exerciseId).toBe(BENCH);
    expect(find(ua, "upper_a:3").exerciseId).toBe(DB_BENCH);
    const { input } = await r.inputs();
    expect(mains(projectWeek(input, UL4))).toEqual([
      BENCH,
      "barbell-back-squat",
      "barbell-row",
      "romanian-deadlift",
    ]);
  });

  it("keeps a SwapSheet swap for the slot's next 3 sessions, without the lift it replaced", {
    timeout: 120_000,
  }, async () => {
    const r = await ready({}, FULL_GYM, new Date(`${MONDAY}T06:00:00+07:00`));
    const first = await train(r, MONDAY, { itemKey: "upper_a:0" });
    const to = find(first, "upper_a:0").substitutes[0];
    expect(to).toBeDefined();
    for (const day of weekDays(0).slice(1)) await train(r, day);
    for (let w = 1; w <= 3; w++) {
      await expectSamePlans(r);
      const [ua, ...rest] = weekDays(w);
      const p = await train(r, ua as string);
      expect(find(p, "upper_a:0").exerciseId).toBe(to);
      // The secondary press keeps its exercise: the swapped-out bench does not come back there.
      expect(find(p, "upper_a:3").exerciseId).toBe(DB_BENCH);
      expect(p.exercises.map((e) => e.exerciseId)).not.toContain(BENCH);
      for (const day of rest) await train(r, day);
    }
  });

  it("keeps the other jump of a plyo block whose first jump the SwapSheet swapped", {
    timeout: 120_000,
  }, async () => {
    // 75 minutes: at 60 the time box may drop the plyo block.
    const r = await ready(
      { minutesPerSession: 75 },
      FULL_GYM,
      new Date(`${MONDAY}T06:00:00+07:00`),
    );
    const [ua, la, ub, lb] = weekDays(0) as [string, string, string, string];
    await train(r, ua);
    const first = await train(r, la, { itemKey: "lower_a:plyo:0" });
    const plyos = (p: PlannedSession) =>
      p.exercises.filter((e) => e.role === "plyo").map((e) => e.exerciseId);
    const [out, other] = plyos(first);
    const to = find(first, "lower_a:plyo:0").substitutes[0];
    expect([out, other, to].every(Boolean)).toBe(true);
    await train(r, ub);
    await train(r, lb);
    await train(r, weekDays(1)[0] as string);
    const next = await train(r, weekDays(1)[1] as string);
    expect(next.slotKey).toBe("lower_a");
    expect(plyos(next)).toEqual([to, other]);
    expect(next.exercises.map((e) => e.exerciseId)).not.toContain(out);
  });

  it("ranks a cut's flat lift again once the gym is back, and Tuần still names it", async () => {
    // Five weeks of goblet squats held at 30 kg with dumbbells only, on a cut: flat is a success
    // ("keep"). That changes no plan, so the full gym's squat comes back.
    const r = await ready({ goal: "lose", ratePctPerWeek: 0.5 }, ["dumbbells"]);
    const goblet = { ...bench("lower_a:0", 30), exerciseId: "goblet-squat", role: "main" as const };
    const rows: Array<[number, PlannedSession]> = [];
    for (const w of [0, 1, 2, 3, 4])
      rows.push(
        [w * 7, plan("lower_a", [goblet])],
        [w * 7 + 1, plan("upper_b")],
        [w * 7 + 2, plan("lower_b")],
        [w * 7 + 3, plan("upper_a")],
      );
    await history(r, r.clock.now.getTime() - 31.5 * DAY, rows);
    expect((await r.u.put("/api/equipment", { equipmentIds: FULL_GYM })).status).toBe(200);
    const { input } = await r.inputs();
    expect(input.stallActions.get("lower_a:0")).toBe("keep");
    const squat = find(buildSession({ ...input, slotKey: "lower_a" }), "lower_a:0");
    expect(squat.exerciseId).toBe("barbell-back-squat");
    const week = (await (await r.u.get("/api/week")).json()) as WeekOverview;
    expect(week.stalls).toContainEqual(
      expect.objectContaining({ itemKey: "lower_a:0", exerciseId: "goblet-squat", action: "keep" }),
    );
  });

  it("names every item's current exercise in template order, kept or not", async () => {
    // The builder's map holds only what it keeps (here only the plyo and core rotation, spec §4.3);
    // Tiến độ lists main lifts from the full one in template order, whatever slot came first.
    const r = await ready();
    const main = (slotKey: string, exerciseId: string) =>
      plan(slotKey, [{ ...bench(`${slotKey}:0`, 80), exerciseId, role: "main" }]);
    await history(r, r.clock.now.getTime() - 4.5 * DAY, [
      [0, main("lower_a", "barbell-back-squat")],
      [1, main("upper_b", "barbell-row")],
      [2, main("lower_b", "romanian-deadlift")],
      [3, main("upper_a", BENCH)],
    ]);
    const { input, lastExerciseForItem } = await r.inputs();
    expect([...input.lastExerciseForItem.keys()].sort()).toEqual([
      "lower_a:5",
      "lower_a:plyo:0",
      "lower_a:plyo:1",
      "lower_b:5",
      "lower_b:plyo:0",
      "lower_b:plyo:1",
    ]);
    expect([...lastExerciseForItem]).toEqual([
      ["upper_a:0", BENCH],
      ["lower_a:0", "barbell-back-squat"],
      ["upper_b:0", "barbell-row"],
      ["lower_b:0", "romanian-deadlift"],
    ]);
  });

  it("keeps the lift a stall action is about, then ranks the item again", async () => {
    // A back squat at 100 kg, then three weeks of goblet squats held at 30 kg with dumbbells only;
    // the full gym is back. The 10 % cut is the goblet squat's, not the back squat's.
    const r = await ready({ level: "novice" });
    const lowerA = (exerciseId: string, loadKg: number) =>
      plan("lower_a", [{ ...bench("lower_a:0", loadKg), exerciseId, role: "main" }]);
    const rows: Array<[number, PlannedSession]> = [[0, lowerA("barbell-back-squat", 100)]];
    for (const w of [0, 1, 2, 3]) {
      if (w > 0) rows.push([w * 7, lowerA("goblet-squat", 30)]);
      rows.push(
        [w * 7 + 1, plan("upper_b")],
        [w * 7 + 2, plan("lower_b")],
        [w * 7 + 3, plan("upper_a")],
      );
    }
    const start = r.clock.now.getTime() - 24.5 * DAY;
    await history(r, start, rows);
    const { input } = await r.inputs();
    expect(input.stallActions.get("lower_a:0")).toBe("reduce");
    const cut = buildSession({ ...input, slotKey: "lower_a" });
    expect(find(cut, "lower_a:0")).toMatchObject({
      exerciseId: "goblet-squat",
      reasons: expect.arrayContaining([{ ruleId: "stall.detected", params: { step: "reduce" } }]),
    });
    // Once the cut is done the window starts again, and lower_a ranks the gym's squat first again.
    await history(r, start, [
      [28, cut],
      [29, plan("upper_b")],
      [30, plan("lower_b")],
      [31, plan("upper_a")],
    ]);
    r.clock.now = new Date(start + 31.5 * DAY);
    const { input: after } = await r.inputs();
    expect(after.stallActions.size).toBe(0);
    const squat = find(buildSession({ ...after, slotKey: "lower_a" }), "lower_a:0");
    expect(squat.exerciseId).toBe("barbell-back-squat");
  });

  it("ranks a pick made around pain again once the 7 days are over", async () => {
    const r = await ready();
    const start = r.clock.now.getTime() - 10.5 * DAY;
    // Day 0: new pain on the leg curl flags the hamstrings for 7 days.
    const rdl = {
      ...bench("lower_b:0", 80),
      exerciseId: "romanian-deadlift",
      role: "main" as const,
    };
    const [day0] = await history(r, start, [[0, plan("lower_b", [rdl])]]);
    await r.db.insert(setLogs).values({
      id: crypto.randomUUID(),
      userId: r.u.userId,
      sessionId: day0 as string,
      exerciseId: "seated-leg-curl",
      setIndex: 3,
      loadKg: null,
      reps: 0,
      rir: null,
      pain: 4,
      painKind: "acute",
      isWarmup: true,
      completedAt: new Date(start + HOUR),
      swappedFrom: null,
    });
    // Day 3: lower_b's hinge is picked around the hamstrings (a hip thrust), and trained.
    r.clock.now = new Date(start + 3 * DAY);
    const around = buildSession({ ...(await r.inputs()).input, slotKey: "lower_b" });
    expect(find(around, "lower_b:0").exerciseId).toBe("barbell-hip-thrust");
    await history(r, start, [[3, around]]);
    // Day 10: the flag is over, and lower_b's hinge is the RDL again.
    r.clock.now = new Date(start + 10.5 * DAY);
    const after = buildSession({ ...(await r.inputs()).input, slotKey: "lower_b" });
    expect(find(after, "lower_b:0").exerciseId).toBe("romanian-deadlift");
  });

  it("gives a full-gym user the plans as before, through a swap, a stall cut and a stall swap", {
    timeout: 240_000,
  }, async () => {
    // A novice (deload after 8 weeks) holding every load: each main lift stalls, is cut, stalls again
    // and is swapped. Week 1's upper_b swaps its shoulder press on the SwapSheet.
    const r = await ready({ level: "novice" }, FULL_GYM, new Date(`${MONDAY}T06:00:00+07:00`));
    const steps = new Set<string>();
    let swappedOut: string | null = null;
    for (let w = 0; w < 8; w++)
      for (const [d, day] of weekDays(w).entries()) {
        await expectSamePlans(r);
        const p = await train(r, day, w === 0 && d === 2 ? { itemKey: "upper_b:2" } : undefined);
        for (const e of p.exercises)
          for (const x of e.reasons)
            if (x.ruleId === "stall.detected") steps.add(`${e.itemKey} ${x.params?.step}`);
        if (p.slotKey !== "upper_a") continue;
        const main = find(p, "upper_a:0");
        if (main.reasons.some((x) => x.params?.step === "swap")) swappedOut = BENCH;
        if (swappedOut) {
          // CODE-4: after the swap the bench stays out and the secondary press keeps its lift.
          expect(main.exerciseId).not.toBe(DB_BENCH);
          expect(find(p, "upper_a:3").exerciseId).toBe(DB_BENCH);
          expect(p.exercises.map((e) => e.exerciseId)).not.toContain(swappedOut);
        }
      }
    expect(steps).toContain("upper_a:0 reduce");
    expect(steps).toContain("upper_a:0 swap");
  });
});

describe("equipment", () => {
  it("always has bodyweight exercises: a dumbbells-only gym gets a main lift every day and core work", async () => {
    const r = await ready({ minutesPerSession: 75 }, ["dumbbells"]);
    const { input } = await r.inputs();
    expect(input.equipment.has("bodyweight")).toBe(true);
    const core = (p: PlannedSession) =>
      p.exercises.some((e) => exerciseById(e.exerciseId)?.pattern === "core");
    for (const minutes of [60, 75]) {
      const week = projectWeek({ ...input, minutesAvailable: minutes }, UL4);
      for (const p of week) expect(p.exercises.some((e) => e.role === "main")).toBe(true);
      for (const p of week.filter((x) => x.slotKey.startsWith("lower"))) expect(core(p)).toBe(true);
    }
    // At 75 minutes nothing is time-boxed: push-ups and core work give the week its chest and abs.
    const sets = fractionalSetsFromPlans(projectWeek(input, UL4), exerciseById);
    expect(sets.chest).toBeGreaterThanOrEqual(6);
    expect(sets.abs).toBeGreaterThanOrEqual(6);
    // At 60 minutes (the default) the time box keeps each core item to 2 sets: abs 4, not 0.
    const at60 = projectWeek({ ...input, minutesAvailable: 60 }, UL4);
    const sets60 = fractionalSetsFromPlans(at60, exerciseById);
    expect(sets60.chest).toBeGreaterThanOrEqual(6);
    expect(sets60.abs).toBeGreaterThanOrEqual(4);
  });
});

describe("plyometrics (spec §4.4)", () => {
  const SCREENING = {
    age: 23,
    exercisesRegularly: true,
    knownDisease: false,
    symptoms: false,
    pregnantOrBreastfeeding: false,
    insulinOrSulfonylurea: false,
    kidneyDisease: false,
  };

  it("reads the skill cap from the profile and the screening", async () => {
    expect((await (await ready()).inputs()).input.plyoMaxSkill).toBe(2);
    expect((await (await ready({ weightKg: 100 })).inputs()).input.plyoMaxSkill).toBe(1);
    // The clock is in 2026: born 1976 is 50.
    const older = await ready({ level: "advanced", birthYear: 1976 });
    expect((await older.inputs()).input.plyoMaxSkill).toBe(2);
    const r = await ready();
    const answers = { ...SCREENING, pregnantOrBreastfeeding: true };
    expect((await r.u.post("/api/screening", { answers, attestedClearance: false })).status).toBe(
      200,
    );
    expect((await r.inputs()).input.plyoMaxSkill).toBe(0);
  });

  it("keeps lying, hanging and rollout core lifts off a pregnant user's plan, still in the swap list", async () => {
    // Forge's judgment (Mottola 2019: supine exercise in pregnancy not shown safe), one question
    // for pregnant or breastfeeding. Built as assemble builds it: rotation, then the builder.
    const NO_AUTO = PREGNANCY_NO_AUTO_CORE;
    const coreOf = (input: Awaited<ReturnType<Ready["inputs"]>>["input"]) =>
      TEMPLATES.ul4.slots.flatMap((s) =>
        buildSession({ ...input, slotKey: s.key }).exercises.filter(
          (e) => exerciseById(e.exerciseId)?.pattern === "core",
        ),
      );
    for (const equipmentIds of [FULL_GYM, ["bodyweight"]]) {
      const r = await ready({ sex: "female", minutesPerSession: 75 }, equipmentIds);
      const before = coreOf((await r.inputs()).input);
      expect(before.some((e) => NO_AUTO.has(e.exerciseId))).toBe(true);
      const answers = { ...SCREENING, pregnantOrBreastfeeding: true };
      expect((await r.u.post("/api/screening", { answers, attestedClearance: false })).status).toBe(
        200,
      );
      const { input } = await r.inputs();
      expect(input.pregnantOrBreastfeeding).toBe(true);
      const core = coreOf(input);
      // The core items stay, on other lifts, and an excluded one can still be swapped in.
      expect(core.length).toBe(before.length);
      expect(core.filter((e) => NO_AUTO.has(e.exerciseId))).toEqual([]);
      expect(core.some((e) => e.substitutes.some((id) => NO_AUTO.has(id)))).toBe(true);
    }
  });

  it("caps the jumps at skill 1 back from 28 days off, and earns skill 3 again after 90 (W5)", async () => {
    const jump = plan("lower_a", [
      {
        itemKey: "lower_a:plyo:0",
        exerciseId: "box-jump",
        role: "plyo",
        sets: [0, 1, 2].map(() => ({ targetReps: [3, 5], targetRir: null, loadKg: null })),
        restSec: 60,
        substitutes: [],
        reasons: [],
      },
    ]);
    // 12 jump sessions, then 30 days off: the ramp holds the jumps at skill 1, the rotation too.
    let r = await ready({ level: "advanced" });
    let start = r.clock.now.getTime() - 66 * DAY;
    await history(
      r,
      start,
      Array.from({ length: 12 }, (_, i): [number, PlannedSession] => [i * 3, jump]),
    );
    let got = await r.inputs();
    expect(got.input.breakDays).toBe(33);
    expect(got.input.plyoMaxSkill).toBe(1);
    const lower = buildSession({ ...got.input, slotKey: "lower_a" });
    for (const e of lower.exercises.filter((x) => x.role === "plyo"))
      expect(exerciseById(e.exerciseId)?.skill, e.exerciseId).toBe(1);

    // Back from 147 days off with 12 old jump sessions: once the ramp is over, the old ones no
    // longer unlock skill 3; 12 since the return do.
    r = await ready({ level: "advanced" });
    start = r.clock.now.getTime() - 212 * DAY;
    const before = Array.from({ length: 12 }, (_, i): [number, PlannedSession] => [i * 3, jump]);
    const after = Array.from({ length: 11 }, (_, i): [number, PlannedSession] => [
      180 + i * 3,
      jump,
    ]);
    await history(r, start, [...before, ...after]);
    got = await r.inputs();
    expect(got.input.breakDays).toBeNull();
    expect(got.input.plyoMaxSkill).toBe(2);
    await history(r, start, [[211, jump]]);
    expect((await r.inputs()).input.plyoMaxSkill).toBe(3);
  });

  it("keeps the jumps off a knee with long-standing pain above 5, the lifts kept (W8)", async () => {
    const r = await ready();
    const start = r.clock.now.getTime() - 3 * DAY;
    const squat = plan("lower_a", [
      {
        itemKey: "lower_a:0",
        exerciseId: "barbell-back-squat",
        role: "main",
        sets: [0, 1, 2].map(() => ({ targetReps: [6, 10], targetRir: 2, loadKg: 80 })),
        restSec: 180,
        substitutes: [],
        reasons: [],
      },
    ]);
    const [id] = await history(r, start, [[0, squat]]);
    const before = buildSession({ ...(await r.inputs()).input, slotKey: "lower_a" });
    expect(before.exercises.some((e) => e.role === "plyo")).toBe(true);
    await r.db
      .update(setLogs)
      .set({ pain: 7, painKind: "chronic", painSite: "knee" })
      .where(eq(setLogs.sessionId, id as string));
    const { input } = await r.inputs();
    expect(input.painPlyo?.has("box-jump")).toBe(true);
    const after = buildSession({ ...input, slotKey: "lower_a" });
    expect(after.exercises.some((e) => e.role === "plyo")).toBe(false);
    expect(after.reasons.map((x) => x.ruleId)).toContain("plyo.skipped");
    expect(after.exercises.map((e) => e.exerciseId)).toContain("barbell-back-squat");
  });

  it("unlocks skill 3 after 12 logged jump sessions, and counts the hours since the last one", async () => {
    const r = await ready();
    const start = r.clock.now.getTime() - 40 * DAY;
    const jump = plan("lower_a", [
      {
        itemKey: "lower_a:plyo:0",
        exerciseId: "box-jump",
        role: "plyo",
        sets: [0, 1, 2].map(() => ({ targetReps: [3, 5], targetRir: null, loadKg: null })),
        restSec: 60,
        substitutes: [],
        reasons: [],
      },
    ]);
    await history(
      r,
      start,
      Array.from({ length: 11 }, (_, i): [number, PlannedSession] => [i * 3, jump]),
    );
    let { input } = await r.inputs();
    expect(input.plyoMaxSkill).toBe(2);
    expect(input.hoursSinceLastPlyo).toBe((40 - 30) * 24);
    await history(r, start, [[39, jump]]);
    ({ input } = await r.inputs());
    expect(input.plyoMaxSkill).toBe(3);
    expect(input.hoursSinceLastPlyo).toBe(24);
  });
});
