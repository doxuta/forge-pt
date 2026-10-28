import { describe, expect, it } from "vitest";
import type { PlannedSession, SetLog } from "../src/index.ts";
import { fractionalSetsFromLogs, fractionalSetsFromPlans, volumeBand } from "../src/index.ts";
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

const from = new Date("2026-10-26T00:00:00Z");
const to = new Date("2026-11-02T00:00:00Z");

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
  it("counts primary as 1 and secondary as 0.5, skipping warm-ups, junk and out-of-window sets", () => {
    const sets = [
      log("barbell-bench-press", 2),
      log("barbell-bench-press", 2),
      log("barbell-bench-press", 2),
      log("barbell-bench-press", 2, true),
      log("barbell-bench-press", 5),
      log("barbell-bench-press", 2, false, "2026-10-01T00:00:00Z"),
    ];
    const v = fractionalSetsFromLogs(sets, byId, from, to);
    expect(v.chest).toBe(3);
    expect(v.triceps).toBe(1.5);
  });

  it("treats the window as [from, to) and counts sets with unknown RIR", () => {
    const sets = [
      log("barbell-bench-press", null, false, "2026-10-26T00:00:00Z"),
      log("barbell-bench-press", 4, false, "2026-11-02T00:00:00Z"),
    ];
    expect(fractionalSetsFromLogs(sets, byId, from, to).chest).toBe(1);
  });

  it("ignores sets of exercises missing from the catalog", () => {
    expect(fractionalSetsFromLogs([log("nope", 2)], byId, from, to)).toEqual({});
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

describe("volumeBand", () => {
  it("gives minor muscles a floor of 6", () => {
    expect(volumeBand("intermediate", "major")).toEqual({ min: 10, max: 16 });
    expect(volumeBand("intermediate", "minor")).toEqual({ min: 6, max: 16 });
    expect(volumeBand("novice", "minor")).toEqual({ min: 6, max: 10 });
    expect(volumeBand("advanced", "major")).toEqual({ min: 12, max: 20 });
  });
});
