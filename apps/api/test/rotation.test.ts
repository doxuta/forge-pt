import { EQUIPMENT, EXERCISES, exerciseById } from "@forge/content";
import { sessions, setLogs } from "@forge/db";
import {
  addDays,
  allocateFocus,
  type BuildSessionInput,
  buildSession,
  daysBetween,
  type Exercise,
  FOCUS,
  fractionalSetsFromPlans,
  isFlexion,
  isLowerPlyo,
  isRealJump,
  LIGHT_CORE,
  type Muscle,
  neutralInput,
  type PlannedSession,
  projectWeek,
  TEMPLATES,
} from "@forge/engine";
import { describe, expect, it } from "vitest";
import { loadEngineInputs, rotateItems } from "../src/training/assemble.ts";
import { authed, setupApp } from "./utils.ts";

const FULL_GYM = EQUIPMENT.map((q) => q.id);
const KEYS = TEMPLATES.ulppl5.slots.map((s) => s.key);
const MONDAY = "2026-11-02";
const at = (day: string) => new Date(`${day}T18:00:00+07:00`);
const isCore = (e: { exerciseId: string }) => exerciseById(e.exerciseId)?.pattern === "core";
const abs = (week: PlannedSession[]) => fractionalSetsFromPlans(week, exerciseById).abs ?? 0;

/** The owner (spec §4.4): ulppl5, intermediate, gain, a full gym, `minutes` a session. */
async function owner(minutes = 60) {
  return (await ownerApp(minutes)).input;
}
async function ownerApp(minutes = 60) {
  const { db, app, clock } = await setupApp(at(MONDAY));
  const u = await authed(app, db, clock);
  const profile = {
    sex: "male",
    birthYear: 2003,
    heightCm: 172.5,
    weightKg: 68.4,
    waistCm: 80,
    neckCm: null,
    jobActivity: "sedentary",
    goal: "gain",
    ratePctPerWeek: 0.25,
    level: "intermediate",
    daysPerWeek: 5,
    minutesPerSession: minutes,
    preferredTime: "18:30",
    gymHasAc: true,
  };
  expect((await u.put("/api/profile", profile)).status).toBe(200);
  expect((await u.put("/api/equipment", { equipmentIds: FULL_GYM })).status).toBe(200);
  const { programId } = (await (await u.post("/api/program", {})).json()) as { programId: string };
  const { input } = await loadEngineInputs(db, u.userId, clock.now);
  expect(input.templateKey).toBe("ulppl5");
  return { input, db, u, clock, programId };
}

/** What rotateItems gets for the owner, with `runs` and `keep` to vary. */
const args = (over: Partial<Parameters<typeof rotateItems>[0]> = {}) => ({
  templateKey: "ulppl5" as const,
  level: "intermediate" as const,
  minutes: 60,
  equipment: new Set([...FULL_GYM, "bodyweight"]),
  plyoMaxSkill: 2,
  runs: new Map<string, { id: string; since: Date }>(),
  thisWeek: MONDAY,
  keep: new Map<string, string>(),
  ...over,
});
const weeksAgo = (n: number) => at(addDays(MONDAY, -7 * n));

describe("the plyo and core rotation (spec §4.3)", () => {
  it("starts a new user on bodyweight lifts, a different one per item, two real jumps a block", () => {
    const x = args();
    rotateItems(x);
    expect(Object.fromEntries(x.keep)).toEqual({
      "lower:plyo:0": "broad-jump",
      "lower:plyo:1": "lateral-bound",
      "legs:plyo:0": "squat-jump",
      "legs:plyo:1": "split-squat-jump",
      // Non-flexion only, bodyweight first; dead-bug and bird-dog are for novices (spec §4.4). The
      // planks come first by rank, logged in seconds (spec §4.7).
      "push:fill:0": "front-plank",
      "pull:fill:0": "side-plank",
      "lower:5": "reverse-crunch",
      "legs:5": "crunch",
      // The upper-body days' drill (spec §4.10): push drills bodyweight first, throws need the ball.
      "push:plyo:0": "kneeling-plyo-push-up",
      "pull:plyo:0": "med-ball-slam",
    });
    // From 75 minutes Thân trên has a fill too, first in the week.
    const long = args({ minutes: 75 });
    rotateItems(long);
    expect(long.keep.get("upper:fill:0")).toBe("front-plank");
    expect(long.keep.get("pull:fill:0")).toBe("plank-shoulder-tap");
    const novice = args({ level: "novice", plyoMaxSkill: 1 });
    rotateItems(novice);
    expect(novice.keep.get("push:fill:0")).toBe("dead-bug");
    // One real jump at skill 1: the second item is the builder's (it adds the prep drill).
    expect(novice.keep.get("lower:plyo:0")).toBe("squat-jump");
    expect(novice.keep.has("lower:plyo:1")).toBe(false);
  });

  it("rotates the upper-body days' drill in 4-week blocks, ul4's from 75 minutes (spec §4.10)", () => {
    const x = args({
      runs: new Map([
        ["push:plyo:0", { id: "kneeling-plyo-push-up", since: weeksAgo(3) }],
        ["pull:plyo:0", { id: "med-ball-slam", since: weeksAgo(4) }],
      ]),
    });
    rotateItems(x);
    expect(x.keep.get("push:plyo:0")).toBe("kneeling-plyo-push-up"); // week 4 of its block
    expect(x.keep.get("pull:plyo:0")).toBe("med-ball-overhead-throw");
    // Never a drill past the skill cap; none at all at 0 (pregnancy).
    const capped = args({ plyoMaxSkill: 0 });
    rotateItems(capped);
    expect([...capped.keep.keys()].filter((k) => k.includes(":plyo:"))).toEqual([]);
    // ul4: none at 60 minutes; from 75 its two upper days take two different drills.
    const ul4 = (minutes: number) => {
      const y = args({ templateKey: "ul4", minutes });
      rotateItems(y);
      return ["upper_a", "upper_b"].map((s) => y.keep.get(`${s}:plyo:0`));
    };
    expect(ul4(60)).toEqual([undefined, undefined]);
    const [a, b] = ul4(75);
    expect(a).toBeDefined();
    expect(b).toBeDefined();
    expect(a).not.toBe(b);
  });

  it("walks every pool bodyweight first, and never into equipment the gym lacks (spec §4.8)", async () => {
    const added = ["medicine_ball", "jump_rope", "mini_hurdle", "ab_wheel", "decline_bench"];
    const oldGym = new Set(FULL_GYM.filter((q) => !added.includes(q)));
    const bodyweight = (e: Exercise) => e.equipment.every((q) => q === "bodyweight");
    // An item's bodyweight lifts, as rotateItems pools them.
    const bodyweightPool = (key: string) =>
      EXERCISES.filter(
        (e) =>
          bodyweight(e) &&
          (key.includes(":plyo:")
            ? e.skill <= 2 &&
              (key.startsWith("push:")
                ? e.blockRole === "push"
                : key.startsWith("pull:")
                  ? e.blockRole === "throw"
                  : isRealJump(e))
            : e.pattern === "core" &&
              e.coreType !== undefined &&
              !LIGHT_CORE.has(e.id) &&
              !(key.includes(":fill:") && isFlexion(e))),
      ).map((e) => e.id);
    // 200 weeks of rotation alone: long enough to reach the lifts that need equipment.
    const walk = (equipment: Set<string>) => {
      const runs = new Map<string, { id: string; since: Date }>();
      const appeared = new Set<string>();
      const keeps: Map<string, string>[] = [];
      for (let w = 0; w < 200; w++) {
        const monday = addDays(MONDAY, 7 * w);
        const x = args({ equipment, runs, thisWeek: monday });
        rotateItems(x);
        keeps.push(x.keep);
        for (const id of x.keep.values()) appeared.add(id);
        for (const [key, id] of x.keep) {
          const ex = exerciseById(id);
          if (!ex) throw new Error(id);
          expect(
            ex.equipment.every((q) => equipment.has(q)),
            `week ${w + 1} ${key} ${id}`,
          ).toBe(true);
          // An item turns to a lift with equipment only after its pool's bodyweight lifts had a turn.
          if (!bodyweight(ex) && runs.get(key)?.id !== id)
            for (const b of bodyweightPool(key))
              expect(appeared.has(b), `week ${w + 1} ${key} ${id} before ${b}`).toBe(true);
          if (runs.get(key)?.id !== id) runs.set(key, { id, since: at(monday) });
        }
      }
      return keeps;
    };
    const full = walk(new Set([...FULL_GYM, "bodyweight"]));
    const old = walk(new Set([...oldGym, "bodyweight"]));
    // Not vacuous: the full gym does reach the new pieces, the old one never does.
    const lifts = (keeps: Map<string, string>[]) => new Set(keeps.flatMap((k) => [...k.values()]));
    expect(lifts(full)).toContain("ab-wheel-rollout");
    expect(lifts(full)).toContain("box-jump"); // the jumps reach their one with equipment too
    expect(lifts(old)).not.toContain("ab-wheel-rollout");
    // jump-rope is a prep drill (blockRole "prep"): the rotation never picks it in any gym.
    // A week held from before the equipment was unticked: the builder ranks those items again.
    const stale = full.find((k) => [...k.values()].includes("ab-wheel-rollout"));
    if (!stale) throw new Error("no week with the ab wheel");
    const input = await owner();
    const gym = new Set([...oldGym, "bodyweight"]);
    const week = projectWeek({ ...input, equipment: gym, lastExerciseForItem: stale }, KEYS);
    for (const s of week)
      for (const e of s.exercises)
        expect(
          exerciseById(e.exerciseId)?.equipment.every((q) => gym.has(q)),
          e.exerciseId,
        ).toBe(true);
  }, 120_000);

  it("holds a lift 4 weeks from its first Monday, then takes the next one after it", () => {
    const run = (id: string, weeks: number) => ({ id, since: weeksAgo(weeks) });
    const x = args({
      runs: new Map([
        ["lower:5", run("cable-crunch", 4)],
        ["legs:5", run("cable-crunch", 9)],
        ["push:fill:0", run("cable-woodchop", 3)],
        ["lower:plyo:0", run("box-jump", 4)],
        ["legs:plyo:0", run("squat-jump", 1)],
      ]),
    });
    rotateItems(x);
    expect(x.keep.get("push:fill:0")).toBe("cable-woodchop"); // week 4 of its block
    expect(x.keep.get("legs:plyo:0")).toBe("squat-jump");
    // After cable-crunch comes the hanging knee raise; legs skips the one lower took.
    expect(x.keep.get("lower:5")).toBe("hanging-knee-raise");
    expect(x.keep.get("legs:5")).toBe("pallof-press");
    // After box-jump, the last jump, back to the first: never the prep drill.
    expect(x.keep.get("lower:plyo:0")).toBe("broad-jump");
    expect([...x.keep.values()].filter((id) => id === "pogo-hops")).toEqual([]);
  });

  it("leaves a hand choice alone, and the rest of the week around it", () => {
    const x = args({
      keep: new Map([
        ["lower:5", "hanging-knee-raise"],
        ["pull:fill:0", "crunch"], // a swap may be a flexion lift
      ]),
      runs: new Map([["legs:5", { id: "cable-crunch", since: weeksAgo(8) }]]),
    });
    rotateItems(x);
    expect(x.keep.get("lower:5")).toBe("hanging-knee-raise");
    expect(x.keep.get("pull:fill:0")).toBe("crunch");
    // After cable-crunch: the knee raise is lower's, so legs takes pallof-press.
    expect(x.keep.get("push:fill:0")).toBe("front-plank");
    expect(x.keep.get("legs:5")).toBe("pallof-press");
  });

  it("counts no upper-body drill toward the jump cap, the 48 h gap or the skill-3 unlock (§4.10)", async () => {
    // Twelve done sessions with a logged drill, the last one 10 h ago this Monday: a box jump
    // fills all three counts (the control), a chest pass none.
    for (const [exerciseId, slotKey, counts] of [
      ["box-jump", "lower", { plyoSessionsThisWeek: 1, hoursSinceLastPlyo: 10, plyoMaxSkill: 3 }],
      [
        "med-ball-chest-pass",
        "push",
        { plyoSessionsThisWeek: 0, hoursSinceLastPlyo: null, plyoMaxSkill: 2 },
      ],
    ] as const) {
      const { db, u, clock, programId } = await ownerApp();
      for (let i = 0; i < 12; i++) {
        const startedAt = new Date(clock.now.getTime() - (10 + 48 * i) * 3_600_000);
        const id = crypto.randomUUID();
        const plan: PlannedSession = {
          templateKey: "ulppl5",
          slotKey,
          nameVi: slotKey,
          exercises: [
            {
              itemKey: `${slotKey}:plyo:0`,
              exerciseId,
              role: "plyo",
              sets: [{ targetReps: [3, 5], targetRir: null, loadKg: null }],
              restSec: 60,
              substitutes: [],
              reasons: [],
            },
          ],
          estimatedMinutes: 60,
          deload: false,
          reasons: [],
        };
        await db.insert(sessions).values({
          id,
          userId: u.userId,
          programId,
          templateKey: "ulppl5",
          slotKey,
          status: "done",
          plan,
          startedAt,
          finishedAt: new Date(startedAt.getTime() + 3_600_000),
        });
        await db.insert(setLogs).values({
          id: crypto.randomUUID(),
          userId: u.userId,
          sessionId: id,
          exerciseId,
          setIndex: 0,
          loadKg: null,
          reps: 4,
          rir: null,
          pain: null,
          painKind: null,
          isWarmup: false,
          completedAt: new Date(startedAt.getTime() + 60_000),
          swappedFrom: null,
        });
      }
      const { input } = await loadEngineInputs(db, u.userId, clock.now);
      expect(
        {
          plyoSessionsThisWeek: input.plyoSessionsThisWeek,
          hoursSinceLastPlyo: input.hoursSinceLastPlyo,
          plyoMaxSkill: input.plyoMaxSkill,
        },
        exerciseId,
      ).toEqual(counts);
    }
  }, 120_000);

  it("keeps a flexion lift 48 h from the last one", () => {
    const x = args({ noFlexion: new Set(["legs:5"]) });
    rotateItems(x);
    const legs = exerciseById(x.keep.get("legs:5") ?? "");
    expect(legs && isFlexion(legs)).toBe(false);
    // Nor a light one above novice (spec §4.4), while the week has another non-flexion lift.
    expect(LIGHT_CORE.has(legs?.id ?? ""), legs?.id).toBe(false);
    // The bicycle crunch and the Russian twist twist and flex alike (spec §3): flexion both.
    for (const id of ["bicycle-crunch", "russian-twist"])
      expect(isFlexion(exerciseById(id) as Exercise), id).toBe(true);
  });

  it("rotates the next session's core item off flexion within 48 h of a flexion set", async () => {
    for (const [exerciseId, hours, flexionOk] of [
      ["crunch", 30, false],
      ["crunch", 50, true],
      // Swap-only, but flexion all the same (spec §3, §4.4).
      ["bicycle-crunch", 30, false],
      ["russian-twist", 30, false],
    ] as const) {
      const { db, u, clock, programId } = await ownerApp();
      // Pull, done `hours` ago with a flexion lift on its fill (a swap may be one): legs is next.
      const startedAt = new Date(clock.now.getTime() - hours * 3_600_000);
      const id = crypto.randomUUID();
      const exercise = {
        itemKey: "pull:fill:0",
        exerciseId,
        role: "accessory" as const,
        sets: [{ targetReps: [10, 20] as [number, number], targetRir: 1, loadKg: null }],
        restSec: 90,
        substitutes: [],
        reasons: [],
      };
      const plan: PlannedSession = {
        templateKey: "ulppl5",
        slotKey: "pull",
        nameVi: "Kéo",
        exercises: [exercise],
        estimatedMinutes: 60,
        deload: false,
        reasons: [],
      };
      await db.insert(sessions).values({
        id,
        userId: u.userId,
        programId,
        templateKey: "ulppl5",
        slotKey: "pull",
        status: "done",
        plan,
        startedAt,
        finishedAt: new Date(startedAt.getTime() + 3_600_000),
      });
      await db.insert(setLogs).values({
        id: crypto.randomUUID(),
        userId: u.userId,
        sessionId: id,
        exerciseId,
        setIndex: 0,
        loadKg: null,
        reps: 15,
        rir: 2,
        pain: null,
        painKind: null,
        isWarmup: false,
        completedAt: new Date(startedAt.getTime() + 60_000),
        swappedFrom: null,
      });
      const { next, input } = await loadEngineInputs(db, u.userId, clock.now);
      expect(next.slotKey).toBe("legs");
      const legs = exerciseById(input.lastExerciseForItem.get("legs:5") ?? "");
      expect(legs && isFlexion(legs), `${exerciseId} ${hours} h`).toBe(flexionOk);
      // The owner is intermediate: no light lift either (spec §4.4).
      expect(LIGHT_CORE.has(legs?.id ?? ""), `${exerciseId} ${hours} h ${legs?.id}`).toBe(false);
    }
  }, 120_000);

  it("keeps flexion lifts 48 h apart with abs as a focus muscle (spec §4.4)", async () => {
    const { db, u, clock, programId } = await ownerApp();
    expect((await u.put("/api/body/focus", { muscles: ["abs"] })).status).toBe(200);
    // Two weeks, a session a day at 18:00, every planned set logged.
    let lastFlexion: { day: string; slotKey: string } | null = null;
    for (let d = 0; d < 14; d++) {
      const day = addDays(MONDAY, d);
      clock.now = at(day);
      const { input } = await loadEngineInputs(db, u.userId, clock.now);
      expect(input.focus?.muscles).toEqual(["abs"]);
      const plan = buildSession(input);
      const flexion = plan.exercises.filter((e) => {
        const ex = exerciseById(e.exerciseId);
        return ex !== undefined && isFlexion(ex);
      });
      if (flexion.length > 0) {
        if (lastFlexion)
          expect(
            daysBetween(lastFlexion.day, day),
            `${plan.slotKey} ${flexion.map((e) => e.itemKey)} after ${lastFlexion.slotKey}`,
          ).toBeGreaterThanOrEqual(2); // the guard's 48 h, at the same hour each day
        lastFlexion = { day, slotKey: plan.slotKey };
      }
      const id = crypto.randomUUID();
      await db.insert(sessions).values({
        id,
        userId: u.userId,
        programId,
        templateKey: "ulppl5",
        slotKey: plan.slotKey,
        status: "done",
        plan,
        startedAt: clock.now,
        finishedAt: new Date(clock.now.getTime() + 3_600_000),
      });
      const sets = plan.exercises.flatMap((e) => e.sets.map(() => e.exerciseId));
      if (sets.length > 0)
        await db.insert(setLogs).values(
          sets.map((exerciseId, i) => ({
            id: crypto.randomUUID(),
            userId: u.userId,
            sessionId: id,
            exerciseId,
            setIndex: i,
            loadKg: null,
            reps: 8,
            rir: 2,
            pain: null,
            painKind: null,
            isWarmup: false,
            completedAt: new Date(clock.now.getTime() + (i + 1) * 60_000),
            swappedFrom: null,
          })),
        );
    }
    expect(lastFlexion).not.toBeNull();
  }, 120_000);

  it("keeps an abs focus off flexion and the light lifts off the upper-body days at 75 min", async () => {
    const { db, u, clock } = await ownerApp(75);
    expect((await u.put("/api/body/focus", { muscles: ["abs"] })).status).toBe(200);
    const { input } = await loadEngineInputs(db, u.userId, clock.now);
    const week = projectWeek(input, KEYS);
    expect(week.some((p) => p.exercises.some((e) => e.itemKey.endsWith(":focus:abs")))).toBe(true);
    for (const [i, p] of week.entries())
      for (const e of p.exercises) {
        const ex = exerciseById(e.exerciseId);
        // The focus took the fill's first choice: the fill takes the next, not dead-bug.
        expect(LIGHT_CORE.has(e.exerciseId), `${e.itemKey} ${e.exerciseId}`).toBe(false);
        if (ex && isFlexion(ex)) expect(TEMPLATES.ulppl5.slots[i]?.lowerBody, e.itemKey).toBe(true);
      }
  });

  it("counts the core fill in an abs focus: Phân tích's row is the week, within the cap", async () => {
    for (const minutes of [60, 75]) {
      const { db, u, clock } = await ownerApp(minutes);
      expect((await u.put("/api/body/focus", { muscles: ["abs"] })).status).toBe(200);
      const { input, focus, basePlanned } = await loadEngineInputs(db, u.userId, clock.now);
      const row = focus.muscles.find((m) => m.muscle === "abs");
      const scheduled = abs(projectWeek(input, KEYS));
      // Without the focus the week schedules 12 (60 min) or 15 (75 min) abs sets with the fill.
      expect(row?.base, `${minutes} min`).toBe(minutes === 60 ? 12 : 15);
      expect(basePlanned.abs, `${minutes} min`).toBe(row?.base);
      expect(row?.planned, `${minutes} min`).toBe(scheduled);
      expect(scheduled, `${minutes} min`).toBeGreaterThan(row?.base ?? 0);
      expect(scheduled, `${minutes} min`).toBeLessThanOrEqual(row?.target ?? 0);
      // The escalation ladder's extra sets stop at the cap with the fill counted.
      const neutral = neutralInput(input, minutes);
      const r = allocateFocus({
        input: neutral,
        focus: ["abs"],
        dose: new Map([["abs", 4]]),
        extra: new Map([["abs", 6]]),
      });
      const week = projectWeek(
        { ...input, focus: { muscles: ["abs"], placements: r.placements, rows: r.rows } },
        KEYS,
      );
      expect(abs(week), `${minutes} min extra`).toBeLessThanOrEqual(FOCUS.cap.intermediate);
      expect(r.rows[0]?.planned, `${minutes} min extra`).toBe(abs(week));
    }
  }, 120_000);

  it("gives the owner 10 to 12 abs sets in 4 sessions, 4 lifts, and holds them 4 weeks", async () => {
    const input = await owner();
    const now = projectWeek(input, KEYS);
    expect(abs(now)).toBeGreaterThanOrEqual(10);
    expect(abs(now)).toBeLessThanOrEqual(12);
    // Twelve weeks, focus off and on, every session done as planned.
    const neutral = neutralInput(input, 60);
    const focusOf = (base: BuildSessionInput): BuildSessionInput["focus"] => {
      const muscles: Muscle[] = ["chest", "triceps", "biceps"];
      const r = allocateFocus({
        input: { ...neutral, lastExerciseForItem: base.lastExerciseForItem },
        focus: muscles,
        dose: new Map(muscles.map((m) => [m, 4])),
      });
      return { muscles, placements: r.placements, rows: r.rows };
    };
    for (const withFocus of [false, true]) {
      const runs = new Map<string, { id: string; since: Date }>();
      const lifts: string[][] = [];
      for (let w = 0; w < 12; w++) {
        const monday = addDays(MONDAY, 7 * w);
        const x = args({ runs, thisWeek: monday });
        rotateItems(x);
        const base = { ...input, lastExerciseForItem: x.keep };
        const focus = withFocus ? { focus: focusOf(base) } : {};
        const week = projectWeek({ ...base, ...focus }, KEYS);
        const label = `${withFocus ? "focus" : "plain"} week ${w + 1}`;
        // No set lost to the rotation: every item but the fill as without it.
        const unrotated = projectWeek({ ...input, ...focus, lastExerciseForItem: new Map() }, KEYS);
        const sets = (ps: PlannedSession[]) =>
          ps.flatMap((s) =>
            s.exercises
              .filter((e) => !e.itemKey.includes(":fill:"))
              .map((e) => `${e.itemKey} ${e.sets.length}`),
          );
        expect(sets(week), label).toEqual(sets(unrotated));
        for (const [i, s] of week.entries()) {
          expect(s.estimatedMinutes, label).toBeLessThanOrEqual(60);
          for (const e of s.exercises)
            if (runs.get(e.itemKey)?.id !== e.exerciseId)
              runs.set(e.itemKey, { id: e.exerciseId, since: at(addDays(monday, i)) });
          // The flexion lifts stay on the lower-body days.
          const ex = s.exercises.map((e) => exerciseById(e.exerciseId));
          if (ex.some((e) => e && isFlexion(e)))
            expect(TEMPLATES.ulppl5.slots[i]?.lowerBody, label).toBe(true);
        }
        const core = week.flatMap((s) => s.exercises.filter(isCore).map((e) => e.exerciseId));
        lifts.push(core);
        expect(week.filter((s) => s.exercises.some(isCore)).length, label).toBeGreaterThanOrEqual(
          withFocus ? 3 : 4, // with the full focus the fill keeps 1 set on push (abs 7)
        );
        if (!withFocus) {
          expect(abs(week), label).toBeGreaterThanOrEqual(10);
          expect(abs(week), label).toBeLessThanOrEqual(12);
          expect(new Set(core).size, label).toBeGreaterThanOrEqual(4);
        }
        // The jump block on lower and legs, two different jumps at least (the upper-body drill on
        // push and pull is no jump block, spec §4.10).
        const lower = (e: { exerciseId: string }) => isLowerPlyo(exerciseById(e.exerciseId));
        const jumps = week.flatMap((s) => s.exercises.filter(lower).map((e) => e.exerciseId));
        expect(week.filter((s) => s.exercises.some(lower)).map((s) => s.slotKey)).toEqual([
          "lower",
          "legs",
        ]);
        expect(new Set(jumps.filter((id) => isRealJump(exerciseById(id)))).size).toBeGreaterThan(1);
      }
      // Blocks of 4 weeks: the same lifts inside one, new ones after it.
      for (const b of [0, 4, 8]) {
        expect(lifts[b + 1], `week ${b + 2}`).toEqual(lifts[b]);
        expect(lifts[b + 3], `week ${b + 4}`).toEqual(lifts[b]);
      }
      expect(lifts[4]).not.toEqual(lifts[0]);
      expect(lifts[8]).not.toEqual(lifts[4]);
    }
  }, 120_000);

  it("keeps 45 minutes at 4 abs sets", async () => {
    const input = await owner(45);
    const week = projectWeek(input, KEYS);
    expect(abs(week)).toBe(4);
    for (const s of week) expect(s.estimatedMinutes).toBeLessThanOrEqual(45);
  });
});
