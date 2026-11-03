import { describe, expect, it } from "vitest";
import {
  ankleEstimate,
  buttMaxGirths,
  buttMaxLeanKg,
  FRAME,
  frameSize,
  LAG,
  type LagSite,
  lagGaps,
} from "../src/index.ts";

const IN = 2.54;
const LB = 0.45359237;
const r1 = (x: number | null) => (x === null ? null : Math.round(x * 10) / 10);
const OWNER = { heightCm: 172, wristCm: 15 };

describe("frame (§4, §14.1)", () => {
  it("reproduces Butt's own example in inches", () => {
    // H 69, W 7.0, A 8.7: the equations have no constant, so inches in give inches out.
    const g = buttMaxGirths({ heightCm: 69, wristCm: 7, ankleCm: 8.7 });
    expect(Object.fromEntries(Object.entries(g).map(([k, v]) => [k, r1(v)]))).toEqual({
      chest: 46.6,
      arm: 17,
      forearm: 13.6,
      neck: 16.5,
      thigh: 24.5,
      calf: 16.4,
    });
    const lbm =
      buttMaxLeanKg({ heightCm: 69 * IN, wristCm: 7 * IN, ankleCm: 8.7 * IN, pbf: 10 }) / LB;
    expect(r1(lbm)).toBe(173.7);
    expect(r1(lbm / 0.9)).toBe(193);
    expect(r1((lbm / 0.9) * 1.04)).toBe(200.7);
  });

  it("sizes the owner's frame small on both tables, with the wrists that would change it", () => {
    expect(frameSize({ sex: "male", ...OWNER })).toEqual({
      ratio: 11.47,
      grant: "small",
      chart: "small",
      agreed: "small",
    });
    const [lo, hi] = FRAME.grant.male;
    const mediumFrom = Math.ceil((172 / hi) * 100) / 100;
    expect(mediumFrom).toBe(16.54);
    expect(frameSize({ sex: "male", heightCm: 172, wristCm: mediumFrom }).grant).toBe("medium");
    expect(frameSize({ sex: "male", heightCm: 172, wristCm: 16.53 }).grant).toBe("small");
    const largeAbove = Math.round((172 / lo) * 100) / 100;
    expect(largeAbove).toBe(17.92);
    expect(frameSize({ sex: "male", heightCm: 172, wristCm: 17.92 }).grant).toBe("medium");
    expect(frameSize({ sex: "male", heightCm: 172, wristCm: 17.93 }).grant).toBe("large");
  });

  it("keeps the edges: r of exactly 10.4 is medium, a woman's chart, a short man has no chart", () => {
    expect(frameSize({ sex: "male", heightCm: 176.8, wristCm: 17 }).grant).toBe("medium");
    expect(frameSize({ sex: "female", heightCm: 160, wristCm: 15 }).chart).toBe("small");
    expect(frameSize({ sex: "female", heightCm: 160, wristCm: 15.5 }).chart).toBe("medium");
    const short = frameSize({ sex: "male", heightCm: 165, wristCm: 15 });
    expect(short.chart).toBeNull();
    expect(short.agreed).toBeNull();
    expect(short.grant).toBe("small"); // the label falls back to Grant (§5.2)
  });

  it("gives the owner's ceilings with and without an ankle", () => {
    const none = buttMaxGirths({ ...OWNER, ankleCm: null });
    expect([r1(none.arm), r1(none.forearm), r1(none.neck)]).toEqual([39.3, 31.4, 38.4]);
    expect([none.chest, none.thigh, none.calf]).toEqual([null, null, null]);
    const a21 = buttMaxGirths({ ...OWNER, ankleCm: 21 });
    expect([r1(a21.chest), r1(a21.thigh), r1(a21.calf)]).toEqual([111.1, 60.2, 40.3]);
    const a22 = buttMaxGirths({ ...OWNER, ankleCm: 22 });
    expect([r1(a22.chest), r1(a22.thigh), r1(a22.calf)]).toEqual([112.5, 61.6, 41.3]);
  });

  it("gives the owner's lean ceiling, its normalised FFMI and the ankle estimate", () => {
    const kg = (ankleCm: number, pbf: number) => buttMaxLeanKg({ ...OWNER, ankleCm, pbf });
    expect(r1(kg(21, 9.9))).toBe(72.9);
    expect(r1(kg(21, 10))).toBe(72.9);
    const ffmiNorm = kg(21, 10) / 1.72 ** 2 + 6.3 * (1.8 - 1.72);
    expect(Math.round(ffmiNorm * 100) / 100).toBe(25.16);
    expect(r1(kg(20.1, 10))).toBe(72);
    const est = ankleEstimate(172, 15);
    expect([est.cm, est.low, est.high].map((x) => Math.round(x * 100) / 100)).toEqual([
      20.1, 17.96, 22.24,
    ]);
  });
});

describe("lagGaps (§14.1)", () => {
  const pct = (ankleCm: number, cm: Partial<Record<LagSite, number>>) => {
    const max = buttMaxGirths({ ...OWNER, ankleCm });
    return Object.fromEntries(
      Object.entries(cm).map(([s, v]) => [s, (v / (max[s as LagSite] as number)) * 100]),
    ) as Partial<Record<LagSite, number>>;
  };
  const r2 = (x: number | undefined) => Math.round((x ?? Number.NaN) * 100) / 100;

  it("reads four sites against their mean, less the normal gaps", () => {
    const p = pct(21, { arm: 31, chest: 82, neck: 34, calf: 34 });
    expect([p.arm, p.chest, p.neck, p.calf].map(r2)).toEqual([78.86, 73.79, 88.55, 84.29]);
    const g = lagGaps(p);
    expect(g?.kind).toBe("sites");
    if (g?.kind !== "sites") return;
    expect([g.gap.arm, g.gap.chest, g.gap.neck, g.gap.calf].map(r2)).toEqual([
      4.09, -6.28, 1.88, 0.61,
    ]);
    expect(g.gap.chest).toBeLessThanOrEqual(LAG.behind);
  });

  it("reads three sites, the chest only possibly behind", () => {
    const g = lagGaps(pct(21, { arm: 31, chest: 82, calf: 34 }));
    if (g?.kind !== "sites") throw new Error("sites");
    expect(r2(g.gap.chest)).toBe(-3.89);
    expect(r2(g.gap.arm)).toBe(6.48);
    expect(g.gap.chest).toBeGreaterThan(LAG.behind);
    expect(g.gap.chest).toBeLessThanOrEqual(LAG.possible);
  });

  it("compares the arm and chest pair directly, crossing p95 from an ankle of 19.4", () => {
    const d = (ankle: number) => {
      const g = lagGaps(pct(ankle, { arm: 31, chest: 82 }));
      if (g?.kind !== "pair") throw new Error("pair");
      return g.d;
    };
    expect([18, 19, 20.1, 21, 22].map((a) => r2(d(a)))).toEqual([2.22, 3.2, 4.24, 5.07, 5.97]);
    expect(d(19.3)).toBeLessThan(LAG.pairP95);
    expect(d(19.4)).toBeGreaterThan(LAG.pairP95);
  });

  it("needs three sites or the exact pair", () => {
    expect(lagGaps({ arm: 80 })).toBeNull();
    expect(lagGaps({ arm: 80, neck: 85 })).toBeNull();
    expect(lagGaps({})).toBeNull();
  });
});
