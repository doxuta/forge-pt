import {
  type BuildSessionInput,
  buildSession,
  JOINTS,
  type MovementPattern,
  type Muscle,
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
    expect(joints("dumbbell-lateral-raise")).toEqual(["shoulder"]);
    expect(joints("face-pull")).toEqual(["shoulder"]);
    expect(joints("cable-fly")).toEqual(["shoulder", "elbow"]);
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

  it("leaves no lift of the catalog without a joint but the calf raises", () => {
    const none = EXERCISES.filter((e) => jointsLoaded(e).length === 0);
    expect(none.length).toBeGreaterThan(0);
    for (const e of none) expect(e.primary, e.id).toEqual(["calves"]);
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

  it("unanswered kind keeps the red line: above 5 only", () => {
    const at = (pain: number) =>
      painBlocks([shoulder({ pain, painKind: null })], NOW).painJoints.size;
    expect(at(5)).toBe(0);
    expect(at(6)).toBeGreaterThan(0);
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
