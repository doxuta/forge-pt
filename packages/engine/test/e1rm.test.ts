import { describe, expect, it } from "vitest";
import type { SetLog } from "../src/index.ts";
import {
  declaredToE1rm,
  detectStall,
  estimateE1rm,
  loadForTarget,
  STALL,
  sessionE1rm,
  withoutTypos,
} from "../src/index.ts";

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

  it("ignores warm-ups and lighter high-rep sets for the session e1RM", () => {
    const backOff = s(15, 3, { loadKg: 60 });
    expect(sessionE1rm([s(8, 2), s(8, 2), s(5, 0, { warm: true }), backOff])).toBeCloseTo(
      106.67,
      2,
    );
  });

  it("skips sets without a load or RIR, and takes the mean of the rest", () => {
    expect(sessionE1rm([s(8, null), s(8, 2, { loadKg: null })])).toBeNull();
    // r* = 3, 10, 6 -> e1RM 110, 133.33, 120 -> mean 121.11
    const three = [s(1, 2, { loadKg: 100 }), s(8, 2, { loadKg: 100 }), s(4, 2, { loadKg: 100 })];
    expect(sessionE1rm(three)).toBeCloseTo((110 + 400 / 3 + 120) / 3, 6);
    expect(sessionE1rm([s(8, 2), s(4, 2)])).toBeCloseTo((80 * (1 + 10 / 30) + 80 * 1.2) / 2, 6);
    expect(sessionE1rm([])).toBeNull();
  });

  it("counts a set beyond r* 12 at the heaviest load as r* 12, once one set is trusted", () => {
    // 10 @RIR 3 is no weaker than 10 @RIR 2: it never scores the session lower.
    expect(sessionE1rm([s(10, 3), s(10, 3), s(10, 2)])).toBeCloseTo(80 * 1.4, 6);
    expect(sessionE1rm([s(10, 3), s(9, 2)])).toBeCloseTo((80 * 1.4 + 80 * (1 + 11 / 30)) / 2, 6);
    // No set within r* 12: no e1RM (the light-calibration path reads that).
    expect(sessionE1rm([s(10, 3), s(15, 3)])).toBeNull();
  });

  it("raises the session e1RM whenever a set gains a rep at the same load and RIR", () => {
    // Every 3-set session of 5–10 reps at RIR 1–3: one more rep on any set. Within r* 12 it
    // always rises; past it (at the session's load) it holds at the r* 12 bound, never drops.
    for (const rir of [1, 2, 3])
      for (let a = 5; a <= 10; a++)
        for (let b = 5; b <= a; b++)
          for (let c = 5; c <= b; c++) {
            const reps = [a, b, c];
            const before = sessionE1rm(reps.map((r) => s(r, rir)));
            for (const i of [0, 1, 2]) {
              const more = sessionE1rm(reps.map((r, j) => s(j === i ? r + 1 : r, rir)));
              const label = `${reps}@${rir} +1 on set ${i}`;
              if (before === null) continue;
              // Only a session left with no set within r* 12 has no e1RM to compare.
              if (more === null) {
                expect(
                  reps.every((r, j) => (j === i ? r + 1 : r) + rir > 12),
                  label,
                ).toBe(true);
                continue;
              }
              if (reps[i] + 1 + rir <= 12) expect(more, label).toBeGreaterThan(before);
              else expect(more, label).toBeGreaterThanOrEqual(before - 1e-9);
            }
          }
  });

  it("does not read reps climbing at one load as a stall", () => {
    const at = (load: number, rir: number, days: [string, number[]][]) =>
      days.map(([date, reps]) => ({
        date: `${date}T05:00:00Z`,
        e1rm: sessionE1rm(reps.map((r) => s(r, rir, { loadKg: load }))) as number,
      }));
    // goal-switch RDL at 82.5 kg @RIR 2: 8/7/7, 8/8/7, 9/8/7, 9/8/7 over 14 days
    const rdl = at(82.5, 2, [
      ["2026-12-21", [8, 7, 7]],
      ["2026-12-25", [8, 8, 7]],
      ["2026-12-30", [9, 8, 7]],
      ["2027-01-04", [9, 8, 7]],
    ]);
    expect(detectStall(rdl, 1, STALL.novice)).toBe(false);
    // gainer-steady RDL at 62.5 kg @RIR 2: 8,8,7 → 9,8,7 → 9,8,7 → 10,9,7
    const gainer = at(62.5, 2, [
      ["2027-01-25", [8, 8, 7]],
      ["2027-01-30", [9, 8, 7]],
      ["2027-02-04", [9, 8, 7]],
      ["2027-02-09", [10, 9, 7]],
    ]);
    expect(detectStall(gainer, 1, STALL.novice)).toBe(false);
    // recomp lat-pulldown at 60 kg, main sessions alone: 9,8,7 @2,1,1 reads no lower than 8,7,7 @2,
    // and the four read as a rise. (The first three alone fit 0.85 %, under the spec's 1 %.)
    const lat = (
      [
        ["2026-11-13", [7, 8, 6], [2, 2, 2]],
        ["2026-11-20", [8, 7, 6], [2, 2, 2]],
        ["2026-11-27", [8, 7, 7], [2, 2, 2]],
        ["2026-12-04", [9, 8, 7], [2, 1, 1]],
      ] as const
    ).map(([date, reps, rirs]) => ({
      date: `${date}T11:00:00Z`,
      e1rm: sessionE1rm(reps.map((r, i) => s(r, rirs[i] as number, { loadKg: 60 }))) as number,
    }));
    expect(detectStall(lat, 1, STALL.novice)).toBe(false);
    // The same reps every session is still a stall.
    const flat = at(82.5, 2, [
      ["2026-12-21", [8, 8, 7]],
      ["2026-12-25", [8, 8, 7]],
      ["2026-12-30", [8, 8, 7]],
      ["2027-01-04", [8, 8, 7]],
    ]);
    expect(detectStall(flat, 1, STALL.novice)).toBe(true);
  });

  it("never lets a missed comma on a 2-set calibration lift set the e1RM (400 kg for 40)", () => {
    const typo = s(8, 2, { loadKg: 400 });
    const real = s(8, 2, { loadKg: 40 });
    // Was the median of [533, 53] = 293 kg, planning 230 kg.
    expect(sessionE1rm([typo, real])).toBeCloseTo(40 * (1 + 10 / 30), 6);
    expect(sessionE1rm([real, typo, real])).toBeCloseTo(40 * (1 + 10 / 30), 6);
  });
});

describe("withoutTypos", () => {
  const at = (loadKg: number, sessionId = "s", rir: number | null = 2) => ({
    ...s(8, rir, { loadKg }),
    sessionId,
  });

  it("drops a set over 6× the e1RM of its session's others: of two, the heavier", () => {
    expect(withoutTypos([at(400), at(40)]).map((x) => x.loadKg)).toEqual([40]);
    expect(withoutTypos([at(625), at(62.5), at(62.5)]).map((x) => x.loadKg)).toEqual([62.5, 62.5]);
    // Which of two is the typo cannot be told: a plan too light is safe and climbs back.
    expect(withoutTypos([at(40), at(4)]).map((x) => x.loadKg)).toEqual([4]);
    expect(withoutTypos([at(40), at(4), at(40)]).map((x) => x.loadKg)).toEqual([40, 4, 40]);
    // Real sets stay: a feel-out set then the work (20 × 8 "5+", 60 × 8), a ramp from the empty bar
    // (20 × 12 "5+", then 100 × 5 RIR 1, ~3.8×). A set alone has nothing to be judged against.
    expect(withoutTypos([at(20, "s", 5), at(60)]).map((x) => x.loadKg)).toEqual([20, 60]);
    const ramp = [{ ...s(12, 5, { loadKg: 20 }) }, { ...s(5, 1, { loadKg: 100 }) }];
    expect(withoutTypos(ramp)).toHaveLength(2);
    expect(withoutTypos([at(400)]).map((x) => x.loadKg)).toEqual([400]);
  });

  it("judges each session on its own, and keeps warm-ups and sets with no load", () => {
    const warm = { ...s(5, 2, { warm: true, loadKg: 20 }) };
    const bodyweight = s(12, null, { loadKg: null });
    expect(withoutTypos([at(100, "a"), at(40, "b"), warm, bodyweight])).toHaveLength(4);
  });
});
