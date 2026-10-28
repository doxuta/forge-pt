import { describe, expect, it } from "vitest";
import type { SetLog } from "../src/index.ts";
import { declaredToE1rm, estimateE1rm, loadForTarget, sessionE1rm } from "../src/index.ts";

const s = (
  reps: number,
  rir: number | null,
  opts: { warm?: boolean; loadKg?: number | null } = {},
): SetLog => ({
  id: "x",
  sessionId: "s",
  exerciseId: "b",
  setIndex: 0,
  loadKg: opts.loadKg === undefined ? 80 : opts.loadKg,
  reps,
  rir,
  pain: null,
  isWarmup: opts.warm ?? false,
  completedAt: "2026-10-28T00:00:00Z",
});

describe("e1rm", () => {
  it("estimates e1RM with Epley adjusted for RIR", () => {
    expect(estimateE1rm(100, 5, 2)).toBeCloseTo(123.33, 2);
    expect(estimateE1rm(100, 1, 0)).toBe(100);
    expect(estimateE1rm(60, 10, 3)).toBeNull();
  });

  it("handles the r* boundaries and the bias", () => {
    expect(estimateE1rm(100, 10, 2)).toBeCloseTo(140, 2); // r* = 12 is still allowed
    expect(estimateE1rm(100, 10, 3)).toBeNull(); // r* = 13
    expect(estimateE1rm(100, 1, 0, -1)).toBe(100); // r* = 0 <= 1
    expect(estimateE1rm(100, 5, 2, 1)).toBeCloseTo(100 * (1 + 8 / 30), 6);
  });

  it("picks working loads from e1RM, rounded down to the machine step", () => {
    expect(loadForTarget(106.67, 8, 2, 2.5)).toBe(80);
    expect(loadForTarget(123.33, 6, 2, 2.5)).toBe(95);
    expect(loadForTarget(estimateE1rm(57.5, 7, 3)!, 7, 3, 2.5)).toBe(57.5);
  });

  it("assumes RIR 2 for a declared load x reps", () => {
    expect(declaredToE1rm(100, 5)).toBeCloseTo(123.33, 2);
    expect(declaredToE1rm(60, 11)).toBeNull();
  });

  it("ignores warm-ups and high-rep sets for the session e1RM", () => {
    expect(sessionE1rm([s(8, 2), s(8, 2), s(5, 0, { warm: true }), s(15, 3)])).toBeCloseTo(
      106.67,
      2,
    );
  });

  it("skips sets without a load or RIR, and takes the median of the rest", () => {
    expect(sessionE1rm([s(8, null), s(8, 2, { loadKg: null })])).toBeNull();
    // r* = 3, 10, 6 -> e1RM 110, 133.33, 120 -> median 120
    const three = [s(1, 2, { loadKg: 100 }), s(8, 2, { loadKg: 100 }), s(4, 2, { loadKg: 100 })];
    expect(sessionE1rm(three)).toBeCloseTo(120, 6);
    // even count averages the middle pair
    expect(sessionE1rm([s(8, 2), s(4, 2)])).toBeCloseTo((80 * (1 + 10 / 30) + 80 * 1.2) / 2, 6);
  });

  it("falls back to 10 < r* <= 12 sets only when no r* <= 10 set exists", () => {
    expect(sessionE1rm([s(10, 2), s(15, 3)])).toBeCloseTo(80 * (1 + 12 / 30), 6);
    // a usable low-r* set wins over the high-r* one
    expect(sessionE1rm([s(10, 2), s(8, 2)])).toBeCloseTo(80 * (1 + 10 / 30), 6);
    expect(sessionE1rm([])).toBeNull();
  });
});
