import { describe, expect, it } from "vitest";
import type { Exercise, PersonalBest, SetLog } from "../src/index.ts";
import { bestOf, bestsFrom, isNewRecord } from "../src/index.ts";
import { bench, byId, lateralRaise } from "./fixtures.ts";

const pushUp: Exercise = {
  ...bench,
  id: "push-up",
  loadType: "bodyweight",
  e1rmEligible: false,
  repRange: [8, 20],
};
const boxJump: Exercise = {
  ...bench,
  id: "box-jump",
  pattern: "plyometric",
  loadType: "bodyweight",
  e1rmEligible: false,
};

const set = (
  exerciseId: string,
  loadKg: number | null,
  reps: number,
  rir: number | null,
  warm = false,
): SetLog => ({
  id: "x",
  sessionId: "s",
  exerciseId,
  setIndex: 0,
  loadKg,
  reps,
  rir,
  pain: null,
  isWarmup: warm,
  completedAt: "2026-10-28T00:00:00Z",
});

describe("bestOf", () => {
  it("takes the best e1RM for an e1RM-eligible lift", () => {
    expect(bestOf(bench, [set(bench.id, 60, 8, 2)])).toEqual({
      exerciseId: bench.id,
      kind: "e1rm",
      value: 80,
    });
  });

  it("treats a null RIR as 0", () => {
    expect(bestOf(bench, [set(bench.id, 60, 8, null)])?.value).toBeCloseTo(76, 6);
  });

  it("picks the highest e1RM across sets and ignores warm-ups and unusable sets", () => {
    const sets = [
      set(bench.id, 100, 3, 3, true),
      set(bench.id, 60, 8, 2),
      set(bench.id, 70, 5, 1),
      set(bench.id, 20, 20, 0), // 20 reps to failure: no usable e1RM
      set(bench.id, null, 8, 2),
    ];
    expect(bestOf(bench, sets)?.value).toBeCloseTo(84, 6);
  });

  it("returns null when no set counts", () => {
    expect(bestOf(bench, [])).toBeNull();
    expect(bestOf(bench, [set(bench.id, 100, 3, 1, true)])).toBeNull();
    expect(bestOf(bench, [set(bench.id, 20, 20, 0)])).toBeNull();
  });

  it("never counts a 0-rep (missed) set as an e1RM", () => {
    expect(bestOf(bench, [set(bench.id, 85, 0, null)])).toBeNull();
    expect(bestOf(bench, [set(bench.id, 85, 0, 2), set(bench.id, 60, 8, 2)])?.value).toBe(80);
  });

  it("uses the heaviest load reached inside the rep range for other external lifts", () => {
    const sets = [set(lateralRaise.id, 10, 11, 1), set(lateralRaise.id, 8, 12, 1)];
    expect(bestOf(lateralRaise, sets)).toEqual({
      exerciseId: lateralRaise.id,
      kind: "load",
      value: 8,
    });
    expect(bestOf(lateralRaise, [set(lateralRaise.id, 10, 11, 1)])).toBeNull();
  });

  it("uses the most reps for bodyweight lifts", () => {
    const sets = [
      set(pushUp.id, null, 12, 2),
      set(pushUp.id, null, 15, 0),
      set(pushUp.id, null, 9, 3),
      set(pushUp.id, null, 30, 0, true),
    ];
    expect(bestOf(pushUp, sets)).toEqual({ exerciseId: pushUp.id, kind: "reps", value: 15 });
  });

  it("takes a hold's longest set in seconds, and a carry's heaviest load held for the range", () => {
    const plank: Exercise = {
      ...pushUp,
      id: "front-plank",
      repRange: [20, 60],
      measure: "seconds",
    };
    expect(bestOf(plank, [set(plank.id, null, 45, null), set(plank.id, null, 60, null)])).toEqual({
      exerciseId: plank.id,
      kind: "seconds",
      value: 60,
    });
    const carry: Exercise = {
      ...lateralRaise,
      id: "farmer-carry",
      repRange: [30, 60],
      measure: "seconds",
    };
    expect(bestOf(carry, [set(carry.id, 24, 40, null), set(carry.id, 28, 20, null)])).toEqual({
      exerciseId: carry.id,
      kind: "load",
      value: 24,
    });
  });

  it("has no record for plyometrics", () => {
    expect(bestOf(boxJump, [set(boxJump.id, null, 5, null)])).toBeNull();
  });
});

describe("a typo beside the session's other sets", () => {
  it("is no record: 400 × 8 next to 40 × 8 gives the 40 kg set's e1RM", () => {
    const sets = [set(bench.id, 400, 8, 2), set(bench.id, 40, 8, 2)];
    expect(bestOf(bench, sets)?.value).toBeCloseTo(40 * (1 + 10 / 30), 6);
    // A ramp from the empty bar is real: 100 × 5 RIR 1 is the record.
    expect(bestOf(bench, [set(bench.id, 20, 12, 5), set(bench.id, 100, 5, 1)])?.value).toBe(120);
    // Across sessions nothing is judged: a real jump from one session to the next still counts.
    const later = { ...set(bench.id, 100, 8, 2), sessionId: "later" };
    expect(bestOf(bench, [set(bench.id, 40, 8, 2), later])?.value).toBeCloseTo(
      100 * (1 + 10 / 30),
      6,
    );
  });
});

describe("bestsFrom", () => {
  it("returns one best per exercise and skips unknown or recordless ones", () => {
    const sets = [
      set(bench.id, 60, 8, 2),
      set(bench.id, 50, 8, 2),
      set(lateralRaise.id, 8, 12, 1),
      set("ghost", 50, 5, 1),
    ];
    const bests = bestsFrom(byId, sets);
    expect(bests).toHaveLength(2);
    expect(bests).toContainEqual({ exerciseId: bench.id, kind: "e1rm", value: 80 });
    expect(bests).toContainEqual({ exerciseId: lateralRaise.id, kind: "load", value: 8 });
  });
});

describe("isNewRecord", () => {
  const e1rm = (value: number): PersonalBest => ({ exerciseId: "b", kind: "e1rm", value });

  it("does not celebrate a first time", () => {
    expect(isNewRecord(undefined, e1rm(80))).toBe(false);
  });

  it("needs at least 0.5 kg more e1RM", () => {
    expect(isNewRecord(e1rm(80), e1rm(80.4))).toBe(false);
    expect(isNewRecord(e1rm(80), e1rm(80.5))).toBe(true);
    expect(isNewRecord(e1rm(80), e1rm(70))).toBe(false);
  });

  it("needs at least 0.01 kg more load", () => {
    const load = (value: number): PersonalBest => ({ exerciseId: "b", kind: "load", value });
    expect(isNewRecord(load(8), load(8))).toBe(false);
    expect(isNewRecord(load(8), load(8.01))).toBe(true);
  });

  it("needs at least 1 more rep", () => {
    const reps = (value: number): PersonalBest => ({ exerciseId: "b", kind: "reps", value });
    expect(isNewRecord(reps(12), reps(12))).toBe(false);
    expect(isNewRecord(reps(12), reps(13))).toBe(true);
  });

  it("needs at least 5 more seconds: one more is no record", () => {
    const secs = (value: number): PersonalBest => ({ exerciseId: "b", kind: "seconds", value });
    expect(isNewRecord(secs(40), secs(44))).toBe(false);
    expect(isNewRecord(secs(40), secs(45))).toBe(true);
  });

  it("ignores a different kind or exercise", () => {
    expect(isNewRecord(e1rm(80), { exerciseId: "b", kind: "load", value: 200 })).toBe(false);
    expect(isNewRecord(e1rm(80), { exerciseId: "other", kind: "e1rm", value: 200 })).toBe(false);
  });
});
