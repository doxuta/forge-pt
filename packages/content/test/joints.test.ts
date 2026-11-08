import {
  type BuildSessionInput,
  buildSession,
  JOINTS,
  type MovementPattern,
  type Muscle,
  offeredSlot,
  rankSubstitutes,
  type SetLog,
} from "@forge/engine";
import { describe, expect, it } from "vitest";
import {
  EXERCISES,
  exerciseById,
  explain,
  FULL_GYM,
  ISOLATION_JOINT_LOAD,
  JOINT_LOAD,
  jointsLoaded,
  painBlocks,
  plyoPainBlocks,
} from "../src/index.ts";

const base = (over: Partial<BuildSessionInput> = {}): BuildSessionInput => ({
  templateKey: "ul4",
  slotKey: "upper_a",
  level: "intermediate",
  goal: "recomp",
  minutesAvailable: 90,
  equipment: FULL_GYM,
  catalog: EXERCISES,
  lastPerformance: new Map(),
  lastExerciseForItem: new Map(),
  declaredLoads: new Map(),
  painFlags: new Set(),
  plyoSessionsThisWeek: 0,
  hoursSinceLastSport: null,
  deloadReason: null,
  breakDays: null,
  moderateOnly: false,
  stallActions: new Map(),
  ...over,
});

const NOW = new Date("2026-11-04T12:00:00.000Z");
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

type Pain = Partial<Pick<SetLog, "exerciseId" | "pain" | "painKind" | "painSite">> & {
  ago?: number;
};
const report = ({ ago = DAY, ...l }: Pain = {}) => ({
  exerciseId: "barbell-bench-press",
  pain: 7,
  painKind: "acute" as const,
  isWarmup: true,
  completedAt: new Date(NOW.getTime() - ago).toISOString(),
  ...l,
});
const shoulder = (over: Pain = {}) => report({ painSite: "shoulder", ...over });

const patterns = (slotKey: string, over: Partial<BuildSessionInput>) =>
  buildSession(base({ slotKey, ...over })).exercises.map(
    (e) => exerciseById(e.exerciseId)?.pattern,
  );

const joints = (id: string) => {
  const e = exerciseById(id);
  if (!e) throw new Error(id);
  return jointsLoaded(e);
};

describe("JOINT_LOAD", () => {
  it("the presses and dips load the shoulder and the elbow", () => {
    for (const p of ["horizontal_push", "vertical_push"] as MovementPattern[])
      expect(JOINT_LOAD[p].primary).toEqual(["shoulder", "elbow"]);
    expect(joints("chest-dip")).toEqual(expect.arrayContaining(["shoulder", "elbow"]));
    expect(joints("overhead-press")).toEqual(expect.arrayContaining(["shoulder", "elbow"]));
  });

  it("marks every row with its source", () => {
    const rows = [...Object.entries(JOINT_LOAD), ...Object.entries(ISOLATION_JOINT_LOAD)];
    for (const [key, row] of rows)
      expect(row.source, key).toMatch(/\[Claude\]|ISOLATION_JOINT_LOAD/);
  });

  it("gives isolation lifts their joints by primary muscle", () => {
    expect(joints("dumbbell-lateral-raise")).toEqual(["shoulder", "wrist"]);
    expect(joints("face-pull")).toEqual(["shoulder", "elbow", "wrist"]);
    expect(joints("cable-fly")).toEqual(["shoulder", "elbow", "wrist"]);
    expect(joints("pec-deck")).toEqual(["shoulder", "elbow"]);
    expect(joints("cable-triceps-pushdown")).toEqual(["elbow", "wrist"]);
    expect(joints("dumbbell-curl")).toEqual(["elbow", "wrist"]);
    expect(joints("dumbbell-wrist-curl")).toEqual(["wrist", "elbow"]);
    expect(joints("leg-extension")).toEqual(["knee"]);
    expect(joints("seated-leg-curl")).toEqual(["knee", "hip"]);
    expect(joints("cable-hip-adduction")).toEqual(["hip"]);
  });

  it("adds what a lift's position or muscles load beyond its pattern", () => {
    expect(joints("overhead-cable-triceps-extension")).toContain("shoulder");
    expect(joints("cable-triceps-pushdown")).not.toContain("shoulder");
    expect(joints("hanging-leg-raise")).toContain("shoulder");
    expect(joints("crunch")).not.toContain("shoulder");
    // Only the rows that list the low back among their muscles load it.
    expect(joints("barbell-row")).toContain("lower_back");
    expect(joints("seated-cable-row")).not.toContain("lower_back");
  });

  it("leaves no lift of the catalog without a joint", () => {
    expect(EXERCISES.filter((e) => jointsLoaded(e).length === 0)).toEqual([]);
    expect(joints("seated-calf-raise")).toEqual(["ankle"]);
    expect(joints("box-jump")).toContain("ankle");
    expect(joints("leg-press")).toContain("ankle");
  });

  // Why a row or an extra is there holds for every lift in that position, not just the first id.
  it("a load on the back counts for every lift carrying it there", () => {
    const backLoaded = EXERCISES.filter(
      (e) =>
        (e.pattern === "squat" || e.pattern === "lunge" || e.primary.includes("calves")) &&
        e.id !== "front-squat" &&
        (e.equipment.includes("smith") ||
          (e.equipment.includes("barbell") && e.equipment.includes("squat_rack"))),
    ).map((e) => e.id);
    expect(backLoaded).toEqual(
      expect.arrayContaining([
        "barbell-back-squat",
        "smith-machine-squat",
        "barbell-lunge",
        "smith-machine-split-squat",
        "smith-machine-calf-raise",
      ]),
    );
    for (const id of [...backLoaded, "standing-calf-raise"]) {
      expect(joints(id), id).toContain("shoulder");
      expect(joints(id), id).toContain("lower_back");
    }
    expect(joints("leg-press-calf-raise")).not.toContain("shoulder");
    expect(joints("seated-calf-raise")).not.toContain("lower_back");
  });

  it("the grip counts wherever the hands hold the load", () => {
    const held = EXERCISES.filter(
      (e) =>
        e.id !== "dumbbell-hip-thrust" &&
        e.equipment.some((q) => q === "dumbbells" || q === "kettlebell"),
    );
    expect(held.length).toBeGreaterThan(20);
    for (const e of held) expect(jointsLoaded(e), e.id).toContain("wrist");
    for (const id of [
      "barbell-deadlift",
      "romanian-deadlift",
      "barbell-shrug",
      "straight-arm-pulldown",
      "cable-lateral-raise",
    ])
      expect(joints(id), id).toContain("wrist");
    for (const id of ["dumbbell-hip-thrust", "barbell-hip-thrust", "good-morning", "leg-press"])
      expect(joints(id), id).not.toContain("wrist");
  });

  it("each row's own reason holds across its lifts", () => {
    expect(joints("barbell-lunge")).toContain("lower_back");
    for (const id of ["hanging-leg-raise", "hanging-knee-raise", "reverse-crunch", "dead-bug"])
      expect(joints(id), id).toContain("hip");
    expect(joints("crunch")).not.toContain("hip");
    expect(joints("incline-dumbbell-curl")).toContain("shoulder");
    expect(joints("dumbbell-curl")).not.toContain("shoulder");
  });

  it("upper-body plyometrics load the arm, never the legs (spec §4.10)", () => {
    const upper = EXERCISES.filter((e) => e.blockRole === "push" || e.blockRole === "throw");
    expect(upper.length).toBeGreaterThanOrEqual(7);
    for (const e of upper) {
      expect(jointsLoaded(e), e.id).toEqual(expect.arrayContaining(["shoulder", "elbow", "wrist"]));
      expect(jointsLoaded(e), e.id).not.toContain("knee");
      expect(jointsLoaded(e), e.id).not.toContain("ankle");
    }
    expect(joints("med-ball-slam")).toContain("lower_back");
    expect(joints("med-ball-rotational-throw")).toContain("hip");
    // The lower-body drills keep the leg row, and a rope is gripped.
    for (const e of EXERCISES.filter((x) => x.blockRole === "jump" || x.blockRole === "prep"))
      expect(jointsLoaded(e), e.id).toEqual(expect.arrayContaining(["knee", "hip", "ankle"]));
    expect(joints("jump-rope")).toContain("wrist");
  });
});

describe("plyoPainBlocks (W8)", () => {
  const knee = (over: Pain = {}) =>
    report({ exerciseId: "barbell-back-squat", painKind: "chronic", painSite: "knee", ...over });
  const lowerPlyo = EXERCISES.filter((e) => e.blockRole === "jump" || e.blockRole === "prep");

  it("keeps the jumps off a joint with long-standing pain above 5, for 7 days, lifts untouched", () => {
    const away = plyoPainBlocks([knee({ pain: 6 })], NOW);
    for (const e of lowerPlyo) expect(away.has(e.id), e.id).toBe(true);
    // Only jumps: the squat that hurt and every other lift stay (pain.chronic eases them).
    expect([...away].every((id) => exerciseById(id)?.pattern === "plyometric")).toBe(true);
    // A knee is no reason to drop an upper-body drill; a sore wrist is.
    expect(away.has("plyo-push-up")).toBe(false);
    expect(plyoPainBlocks([knee({ painSite: "wrist" })], NOW).has("plyo-push-up")).toBe(true);
  });

  it("leaves the jumps alone at 5 or under, after 7 days, and for pain painBlocks already avoids", () => {
    expect(plyoPainBlocks([knee({ pain: 5 })], NOW).size).toBe(0);
    expect(plyoPainBlocks([knee({ ago: 8 * DAY })], NOW).size).toBe(0);
    expect(plyoPainBlocks([knee({ painKind: "acute" })], NOW).size).toBe(0);
    expect(plyoPainBlocks([knee({ pain: 8 })], NOW).size).toBe(0);
    // Not located ("Không rõ"): the jump it was felt on, if it is one.
    const felt = plyoPainBlocks([knee({ exerciseId: "box-jump", painSite: "unknown" })], NOW);
    expect([...felt]).toEqual(["box-jump"]);
  });

  it("drops the jumps from the plan and says so, with the lower-body day's lifts kept", () => {
    const away = plyoPainBlocks([knee({ pain: 7 })], NOW);
    const plain = buildSession(base({ slotKey: "lower_a" }));
    const sore = buildSession(base({ slotKey: "lower_a", painPlyo: away }));
    expect(plain.exercises.some((e) => e.role === "plyo")).toBe(true);
    expect(sore.exercises.some((e) => e.role === "plyo")).toBe(false);
    expect(sore.reasons.map((r) => r.ruleId)).toContain("plyo.skipped");
    const lifts = (p: typeof plain) => p.exercises.filter((e) => e.role !== "plyo").length;
    expect(lifts(sore)).toBeGreaterThanOrEqual(lifts(plain));
  });
});

describe("painBlocks", () => {
  it("rules out every lift loading the joint, naming it, and flags no muscle", () => {
    const { painFlags, painJoints } = painBlocks([shoulder()], NOW);
    expect(painFlags.size).toBe(0);
    expect(painJoints.get("overhead-press")).toBe("shoulder");
    expect(painJoints.get("barbell-bench-press")).toBe("shoulder");
    expect(painJoints.get("dumbbell-lateral-raise")).toBe("shoulder");
    expect(painJoints.has("seated-cable-row")).toBe(false);
    expect(painJoints.has("barbell-back-squat")).toBe(true); // the bar on the back
    expect(painJoints.has("leg-press")).toBe(false);
  });

  it("a sore shoulder, elbow or wrist rules out a plyo push-up; a sore knee does not (spec §4.10)", () => {
    for (const painSite of ["shoulder", "elbow", "wrist"] as const)
      expect(painBlocks([report({ painSite })], NOW).painJoints.get("plyo-push-up"), painSite).toBe(
        painSite,
      );
    const knee = painBlocks([report({ exerciseId: "leg-press", painSite: "knee" })], NOW);
    expect(knee.painJoints.has("box-jump")).toBe(true);
    for (const id of ["plyo-push-up", "kneeling-plyo-push-up", "med-ball-chest-pass"])
      expect(knee.painJoints.has(id), id).toBe(false);
  });

  it("lasts 7 days from the report", () => {
    const blocked = (ago: number) => painBlocks([shoulder({ ago })], NOW).painJoints.size > 0;
    expect(blocked(7 * DAY - HOUR)).toBe(true);
    expect(blocked(7 * DAY)).toBe(true);
    expect(blocked(7 * DAY + 1)).toBe(false);
  });

  it.each([
    ["Không rõ", "unknown"],
    ["no answer", null],
    ["never asked", undefined],
  ] as const)("%s: flags the lift's primary and secondary muscles, no joint", (_, painSite) => {
    const log = report(painSite === undefined ? {} : { painSite });
    const { painFlags, painJoints } = painBlocks([log], NOW);
    expect([...painFlags].sort()).toEqual<Muscle[]>(["chest", "front_delts", "triceps"]);
    expect(painJoints.size).toBe(0);
  });

  it("long-standing pain below 8 blocks nothing, wherever it is; from 8 it counts as new", () => {
    const chronic = (pain: number) =>
      painBlocks([shoulder({ pain, painKind: "chronic" })], NOW).painJoints.size;
    expect(chronic(7)).toBe(0);
    expect(chronic(8)).toBeGreaterThan(0);
    const noSite = painBlocks([report({ pain: 7, painKind: "chronic" })], NOW);
    expect(noSite.painFlags.size).toBe(0);
  });

  it("unanswered kind: a named joint counts from 3, the question's level", () => {
    const at = (pain: number) =>
      painBlocks([shoulder({ pain, painKind: null })], NOW).painJoints.size;
    expect(at(2)).toBe(0);
    expect(at(3)).toBeGreaterThan(0);
    expect(at(5)).toBeGreaterThan(0);
    expect(at(6)).toBeGreaterThan(0);
  });

  it("unanswered kind, no joint named: the red line stays, above 5 only", () => {
    const flags = (pain: number, painSite: "unknown" | null) =>
      painBlocks([report({ pain, painKind: null, painSite })], NOW).painFlags.size;
    for (const site of ["unknown", null] as const) {
      expect(flags(5, site)).toBe(0);
      expect(flags(6, site)).toBeGreaterThan(0);
    }
  });

  it.each([
    ["barbell-row", "shoulder"],
    ["romanian-deadlift", "knee"],
    ["barbell-hip-thrust", "knee"],
    ["dumbbell-lateral-raise", "hip"],
    ["hanging-leg-raise", "knee"],
    ["standing-calf-raise", "knee"],
  ] as const)(
    "%s felt in the %s: that lift goes too, though the table spares it",
    (exerciseId, joint) => {
      expect(joints(exerciseId)).not.toContain(joint);
      const { painFlags, painJoints } = painBlocks([report({ exerciseId, painSite: joint })], NOW);
      expect(painJoints.get(exerciseId)).toBe(joint);
      // Its muscles too, so a lift of the same kind does not stand in.
      const e = exerciseById(exerciseId);
      for (const m of [...(e?.primary ?? []), ...(e?.secondary ?? [])])
        expect(painFlags).toContain(m);
    },
  );

  it("a row felt in the shoulder is not replanned, and no row stands in", () => {
    const keep = new Map([["upper_a:1", "barbell-row"]]);
    const blocks = painBlocks([report({ exerciseId: "barbell-row", painSite: "shoulder" })], NOW);
    expect(
      buildSession(base({ lastExerciseForItem: keep })).exercises.map((e) => e.exerciseId),
    ).toContain("barbell-row");
    const s = buildSession(base({ lastExerciseForItem: keep, ...blocks }));
    const ids = s.exercises.map((e) => e.exerciseId);
    expect(ids).not.toContain("barbell-row");
    expect(ids.map((id) => exerciseById(id)?.pattern)).not.toContain("horizontal_pull");
    expect(s.reasons).toContainEqual({ ruleId: "pain.skip_joint", params: { joint: "shoulder" } });
  });

  describe("painReturn: the first time back after a joint's week", () => {
    const set = (exerciseId: string, ago: number) => ({
      exerciseId,
      pain: null,
      painKind: null,
      painSite: null,
      isWarmup: false,
      completedAt: new Date(NOW.getTime() - ago).toISOString(),
    });

    it("holds every lift the joint ruled out, in the 7 days after", () => {
      const { painJoints, painReturn } = painBlocks([shoulder({ ago: 8 * DAY })], NOW);
      expect(painJoints.size).toBe(0);
      expect(painReturn.get("overhead-press")).toBe("shoulder");
      expect(painReturn.get("barbell-bench-press")).toBe("shoulder");
      expect(painReturn.has("leg-press")).toBe(false);
    });

    it("not while the block still runs, nor once 14 days have passed", () => {
      expect(painBlocks([shoulder({ ago: DAY })], NOW).painReturn.size).toBe(0);
      expect(painBlocks([shoulder({ ago: 14 * DAY + 1 })], NOW).painReturn.size).toBe(0);
    });

    it("once only: a working set after the week ends it for that lift", () => {
      const logs = [shoulder({ ago: 10 * DAY }), set("overhead-press", 2 * DAY)];
      const { painReturn } = painBlocks(logs, NOW);
      expect(painReturn.has("overhead-press")).toBe(false);
      expect(painReturn.get("arnold-press")).toBe("shoulder");
    });

    it("a set from before the week ended does not count as back", () => {
      const logs = [shoulder({ ago: 10 * DAY }), set("overhead-press", 11 * DAY)];
      expect(painBlocks(logs, NOW).painReturn.get("overhead-press")).toBe("shoulder");
    });

    it("the first session back holds the load; pain without a joint adds nothing", () => {
      const press = "overhead-press";
      const last = {
        loadKg: 40,
        repRange: [6, 10] as [number, number],
        targetRir: 2,
        sets: [0, 1, 2].map((i) => ({
          id: String(i),
          sessionId: "s",
          exerciseId: press,
          setIndex: i,
          loadKg: 40,
          reps: 10,
          rir: 2,
          pain: null,
          isWarmup: false,
          completedAt: NOW.toISOString(),
        })),
        calibration: false,
        missStreak: 0,
        afterBreak: false,
      };
      const session = (over: Partial<BuildSessionInput>) =>
        buildSession(
          base({
            lastPerformance: new Map([[press, last]]),
            lastExerciseForItem: new Map([["upper_a:4", press]]),
            ...over,
          }),
        ).exercises.find((e) => e.exerciseId === press);
      expect(session({})?.sets[0]?.loadKg).toBeGreaterThan(40);
      const back = session(painBlocks([shoulder({ ago: 8 * DAY })], NOW));
      expect(back?.sets[0]?.loadKg).toBe(40);
      expect(back?.reasons).toContainEqual({
        ruleId: "pain.return",
        params: { joint: "shoulder" },
      });
      const card = explain({ ruleId: "pain.return", params: { joint: "shoulder" } });
      expect(card.bodyVi).toContain("đau ở vai");
      expect(card.bodyEn).toContain("pain in your shoulder");
      expect(session(painBlocks([report({ ago: 8 * DAY })], NOW))?.sets[0]?.loadKg).toBeGreaterThan(
        40,
      );
    });
  });

  it("joins several reports, and ignores a lift the catalog no longer has", () => {
    const { painFlags, painJoints } = painBlocks(
      [
        shoulder(),
        report({ painSite: "knee", exerciseId: "leg-press" }),
        report({ exerciseId: "retired-lift" }),
      ],
      NOW,
    );
    expect(painFlags.size).toBe(0);
    expect(painJoints.get("leg-press")).toBe("knee");
    expect(painJoints.get("overhead-press")).toBe("shoulder");
  });

  it("every joint can be named, in both languages", () => {
    for (const joint of JOINTS) {
      const c = explain({ ruleId: "pain.skip_joint", params: { joint } });
      expect(c.bodyVi).not.toMatch(/\{\w+\}|shoulder|lower_back/);
      expect(c.bodyEn).not.toMatch(/\{\w+\}|lower_back/);
    }
  });
});

describe("buildSession with shoulder pain on the bench press", () => {
  const blocks = (ago = DAY) => painBlocks([shoulder({ ago })], NOW);

  it.each(["upper_a", "upper_b"])("%s has no press for 7 days, and says the shoulder", (slot) => {
    const clear = patterns(slot, {});
    expect(clear).toContain("horizontal_push");
    expect(clear).toContain("vertical_push");

    for (const ago of [DAY, 7 * DAY]) {
      const left = patterns(slot, blocks(ago));
      expect(left).not.toContain("horizontal_push");
      expect(left).not.toContain("vertical_push");
    }
    const s = buildSession(base({ slotKey: slot, ...blocks() }));
    expect(s.reasons).toContainEqual({ ruleId: "pain.skip_joint", params: { joint: "shoulder" } });
    expect(s.reasons.map((r) => r.ruleId)).not.toContain("pain.skip_muscle");
    // The rows and the arm work are still on.
    expect(s.exercises.map((e) => exerciseById(e.exerciseId)?.pattern)).toContain(
      "horizontal_pull",
    );
    const card = explain({ ruleId: "pain.skip_joint", params: { joint: "shoulder" } });
    expect(card.bodyVi).toContain("đau ở vai");
    expect(card.bodyEn).toContain("pain in your shoulder");

    // Back after the 7 days.
    const after = patterns(slot, blocks(7 * DAY + 1));
    expect(after).toContain("horizontal_push");
    expect(after).toContain("vertical_push");
  });

  it("no exercise left and no offered swap loads the shoulder", () => {
    for (const slotKey of ["upper_a", "upper_b", "lower_a", "lower_b"]) {
      const s = buildSession(base({ slotKey, ...blocks() }));
      for (const e of s.exercises)
        for (const id of [e.exerciseId, ...e.substitutes])
          expect(joints(id), `${slotKey} ${id}`).not.toContain("shoulder");
    }
  });

  it("names the joint when pain only changes the lift, with no item lost", () => {
    const clean = buildSession(base({ slotKey: "lower_a" }));
    expect(clean.exercises.map((e) => e.exerciseId)).toContain("barbell-back-squat");
    const s = buildSession(base({ slotKey: "lower_a", ...blocks() }));
    expect(s.exercises.map((e) => e.exerciseId)).not.toContain("barbell-back-squat");
    expect(s.reasons).toContainEqual({ ruleId: "pain.skip_joint", params: { joint: "shoulder" } });
    expect(clean.reasons.map((r) => r.ruleId)).not.toContain("pain.skip_joint");
  });

  it("a pain that leaves the top lift alone says nothing", () => {
    const knee = painBlocks([report({ painSite: "knee", exerciseId: "leg-press" })], NOW);
    const s = buildSession(base({ slotKey: "upper_a", ...knee }));
    expect(s.reasons.map((r) => r.ruleId)).not.toContain("pain.skip_joint");
  });

  it("does not keep last time's lift, when it loads the joint", () => {
    const keep = new Map([["upper_a:4", "overhead-press"]]);
    expect(
      buildSession(base({ lastExerciseForItem: keep })).exercises.map((e) => e.exerciseId),
    ).toContain("overhead-press");
    const s = buildSession(base({ lastExerciseForItem: keep, ...blocks() }));
    expect(s.exercises.map((e) => e.exerciseId)).not.toContain("overhead-press");
  });

  it("a stall swap and a focus placement stay off the joint", () => {
    const row = exerciseById("seated-cable-row");
    if (!row) throw new Error("catalog");
    const press = exerciseById("barbell-bench-press");
    if (!press) throw new Error("catalog");
    const ctx = { equipment: FULL_GYM, goal: "recomp" as const, ...blocks() };
    expect(rankSubstitutes(press, EXERCISES, ctx, 99)).toEqual([]);
    expect(rankSubstitutes(row, EXERCISES, ctx, 99).length).toBeGreaterThan(0);

    // Triceps stays possible (pushdown); its overhead stretch does not.
    const focus: BuildSessionInput["focus"] = {
      muscles: ["triceps"],
      placements: [{ slotKey: "pull", muscle: "triceps", sets: 2 }],
      rows: [],
    };
    const lift = (over: Partial<BuildSessionInput>) =>
      buildSession(base({ templateKey: "ulppl5", slotKey: "pull", focus, ...over })).exercises.find(
        (e) => e.itemKey.includes(":focus:"),
      )?.exerciseId;
    expect(joints(lift({}) ?? "")).toContain("shoulder");
    expect(joints(lift(blocks()) ?? "")).not.toContain("shoulder");
  });

  it("names the joint over the muscle when both rule a lift out", () => {
    const { painJoints } = blocks();
    const s = buildSession(base({ painJoints, painFlags: new Set(["chest"]) }));
    expect(s.reasons).toContainEqual({ ruleId: "pain.skip_joint", params: { joint: "shoulder" } });
    expect(s.reasons.map((r) => r.ruleId)).not.toContain("pain.skip_muscle");
  });

  it("the chronic path still lightens the bench instead of blocking it", () => {
    const chronic = painBlocks([shoulder({ pain: 7, painKind: "chronic" })], NOW);
    const s = buildSession(
      base({
        ...chronic,
        lastPerformance: new Map([
          [
            "barbell-bench-press",
            {
              loadKg: 80,
              repRange: [6, 10],
              targetRir: 2,
              sets: [0, 1, 2].map((i) => ({
                id: String(i),
                sessionId: "s",
                exerciseId: "barbell-bench-press",
                setIndex: i,
                loadKg: 80,
                reps: 8,
                rir: 2,
                pain: i === 0 ? 7 : null,
                painKind: i === 0 ? ("chronic" as const) : null,
                painSite: i === 0 ? ("shoulder" as const) : null,
                isWarmup: false,
                completedAt: NOW.toISOString(),
              })),
              calibration: false,
              missStreak: 0,
              afterBreak: false,
            },
          ],
        ]),
      }),
    );
    const bench = s.exercises.find((e) => e.exerciseId === "barbell-bench-press");
    expect(bench?.reasons).toContainEqual({ ruleId: "pain.chronic", params: { pain: 7 } });
    expect(s.reasons.map((r) => r.ruleId)).not.toContain("pain.skip_joint");
  });
});

describe("offeredSlot", () => {
  const ALL = { upper: ["upper_a", "upper_b"], lower: ["lower_a", "lower_b"] };
  const elbowShoulder = painBlocks([shoulder(), report({ painSite: "elbow" })], NOW);

  it("an empty slot gives way to the next with work, and keeps why", () => {
    const empty = buildSession(base({ slotKey: "upper_a", ...elbowShoulder }));
    expect(empty.exercises).toEqual([]);
    const offered = offeredSlot(
      { slotKey: "upper_a", reasons: [] },
      base({ slotKey: "upper_a", ...elbowShoulder }),
    );
    expect(ALL.lower).toContain(offered.slotKey);
    expect(offered.reasons).toContainEqual({
      ruleId: "pain.skip_joint",
      params: { joint: "shoulder" },
    });
  });

  it("a slot with work stays, untouched", () => {
    const next = { slotKey: "upper_a", reasons: [] };
    expect(offeredSlot(next, base())).toBe(next);
    expect(offeredSlot(next, base({ ...painBlocks([shoulder()], NOW) }))).toBe(next);
  });

  it("the post-sport guard keeps a lower day out", () => {
    const next = { slotKey: "upper_a", reasons: [] };
    expect(offeredSlot(next, base({ ...elbowShoulder, hoursSinceLastSport: 2 })).slotKey).toBe(
      "upper_a",
    );
    expect(ALL.lower).toContain(
      offeredSlot(next, base({ ...elbowShoulder, hoursSinceLastSport: 48 })).slotKey,
    );
  });

  it("no slot left: the slot stands, empty", () => {
    const all = painBlocks(
      ["shoulder", "elbow", "knee", "lower_back", "hip", "ankle"].map((painSite) =>
        report({ painSite: painSite as "knee" }),
      ),
      NOW,
    );
    const next = { slotKey: "lower_a", reasons: [] };
    expect(offeredSlot(next, base({ slotKey: "lower_a", ...all }))).toBe(next);
    expect(buildSession(base({ slotKey: "lower_a", ...all })).exercises).toEqual([]);
  });
});
