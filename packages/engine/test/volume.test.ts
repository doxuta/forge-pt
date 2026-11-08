import { describe, expect, it } from "vitest";
import type { PlannedSession, SetLog } from "../src/index.ts";
import {
  blockIds,
  fractionalSetsFromLogs,
  fractionalSetsFromPlans,
  plyoContacts,
  volumeBand,
} from "../src/index.ts";
import { byId, lateralRaise } from "./fixtures.ts";

let seq = 0;
const log = (
  exerciseId: string,
  rir: number | null,
  isWarmup = false,
  completedAt = "2026-10-28T10:00:00Z",
): SetLog => ({
  id: `l${++seq}`,
  sessionId: "s1",
  exerciseId,
  setIndex: 0,
  loadKg: 60,
  reps: 8,
  rir,
  pain: null,
  isWarmup,
  completedAt,
});

const plan = (...items: [string, number][]): PlannedSession => ({
  templateKey: "ul4",
  slotKey: "upper_a",
  nameVi: "Thân trên A",
  estimatedMinutes: 60,
  deload: false,
  reasons: [],
  exercises: items.map(([exerciseId, n], i) => ({
    itemKey: `upper_a:${i}`,
    exerciseId,
    role: "main",
    restSec: 120,
    substitutes: [],
    reasons: [],
    sets: Array.from({ length: n }, () => ({ targetReps: [6, 10], targetRir: 2, loadKg: null })),
  })),
});

describe("fractionalSetsFromLogs", () => {
  it("counts primary as 1 and secondary as 0.5, skipping warm-ups and junk sets", () => {
    const sets = [
      log("barbell-bench-press", 2),
      log("barbell-bench-press", 2),
      log("barbell-bench-press", 2),
      log("barbell-bench-press", 2, true),
      log("barbell-bench-press", 5),
    ];
    const v = fractionalSetsFromLogs(sets, byId);
    expect(v.chest).toBe(3);
    expect(v.triceps).toBe(1.5);
  });

  it("counts sets with unknown RIR, and every set given whenever it was done", () => {
    // A Sunday 23:30 session's set past midnight still counts: the caller picks by session week.
    const sets = [
      log("barbell-bench-press", null, false, "2026-10-26T00:00:00Z"),
      log("barbell-bench-press", 2, false, "2026-11-02T00:03:00+07:00"),
    ];
    expect(fractionalSetsFromLogs(sets, byId).chest).toBe(2);
  });

  it("ignores sets of exercises missing from the catalog", () => {
    expect(fractionalSetsFromLogs([log("nope", 2)], byId)).toEqual({});
  });
});

describe("fractionalSetsFromPlans", () => {
  it("sums primary and secondary credit across sessions", () => {
    const v = fractionalSetsFromPlans(
      [
        plan(["barbell-bench-press", 3]),
        plan(["dumbbell-lateral-raise", 4], ["barbell-bench-press", 2]),
      ],
      byId,
    );
    expect(v.chest).toBe(5);
    expect(v.triceps).toBe(2.5);
    expect(v.side_delts).toBe(4);
  });

  it("does not count plyometric exercises", () => {
    const boxJump = {
      ...lateralRaise,
      id: "box-jump",
      pattern: "plyometric" as const,
      primary: ["quads" as const],
    };
    const lookup = (id: string) => (id === "box-jump" ? boxJump : byId(id));
    const v = fractionalSetsFromPlans([plan(["box-jump", 3], ["barbell-bench-press", 1])], lookup);
    expect(v.quads).toBeUndefined();
    expect(v.chest).toBe(1);
  });
});

const jump = (
  id: string,
  pattern: "plyometric" | "core" = "plyometric",
  blockRole: "jump" | "prep" | "push" = "jump",
) => ({
  ...lateralRaise,
  id,
  pattern,
  primary: [pattern === "core" ? ("abs" as const) : ("quads" as const)],
  ...(pattern === "plyometric" && { blockRole }),
});
const JUMPS = new Map(
  [
    jump("box-jump"),
    jump("pogo-hops", "plyometric", "prep"),
    jump("med-ball-chest-pass", "plyometric", "push"),
    jump("dead-bug", "core"),
  ].map((e) => [e.id, e]),
);
const withJumps = (id: string) => JUMPS.get(id) ?? byId(id);

describe("plyoContacts", () => {
  it("adds the reps done to each planned plyo set's target range, warm-ups and lifts out", () => {
    const done = [
      { ...log("box-jump", null), reps: 4 },
      { ...log("box-jump", null), reps: 3 },
      { ...log("box-jump", null, true), reps: 9 },
      log("barbell-bench-press", 2),
    ];
    const jumps = plan(["box-jump", 2], ["pogo-hops", 1], ["barbell-bench-press", 3]);
    for (const e of jumps.exercises)
      for (const s of e.sets) s.targetReps = e.exerciseId === "pogo-hops" ? [8, 15] : [3, 5];
    // 7 done; box-jump 2 x 3-5, pogo-hops 1 x 8-15
    expect(plyoContacts(done, [jumps], withJumps)).toEqual([7 + 6 + 8, 7 + 10 + 15]);
  });

  it("leaves an upper-body drill out: a chest pass is no landing (spec §4.10)", () => {
    const pass = plan(["med-ball-chest-pass", 3]);
    for (const s of pass.exercises[0]?.sets ?? []) s.targetReps = [5, 8];
    const done = [{ ...log("med-ball-chest-pass", null), reps: 6 }];
    expect(plyoContacts(done, [pass], withJumps)).toEqual([0, 0]);
  });

  it("counts nothing without jumps, nor an exercise missing from the catalog", () => {
    expect(plyoContacts([log("nope", null)], [plan(["nope", 3])], byId)).toEqual([0, 0]);
  });
});

describe("blockIds", () => {
  it("lists the plyo and the core lifts once each, in order, and skips unknown ids", () => {
    expect(
      blockIds(
        ["pogo-hops", "barbell-bench-press", "dead-bug", "box-jump", "pogo-hops", "nope"],
        withJumps,
      ),
    ).toEqual({ plyo: ["pogo-hops", "box-jump"], core: ["dead-bug"] });
  });
});

describe("volumeBand", () => {
  it("gives minor muscles a floor of 6", () => {
    expect(volumeBand("intermediate", "major")).toEqual({ min: 10, max: 16 });
    expect(volumeBand("intermediate", "minor")).toEqual({ min: 6, max: 16 });
    expect(volumeBand("novice", "minor")).toEqual({ min: 6, max: 16 });
    expect(volumeBand("advanced", "major")).toEqual({ min: 12, max: 20 });
  });
});
