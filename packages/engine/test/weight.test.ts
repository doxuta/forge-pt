import { describe, expect, it } from "vitest";
import {
  addDays,
  currentWeight,
  isOutlier,
  isPlausibleWeight,
  latestWaist,
  outlierRef,
  trendRate,
  type WaistLog,
  type WeighIn,
  type WeighInStatus,
  waistToConfirm,
  weightTrend,
} from "../src/index.ts";

const w = (day: string, kg: number, status: WeighInStatus = "ok"): WeighIn => ({ day, kg, status });
const E1 = [
  w("2026-11-02", 80),
  w("2026-11-03", 79.6),
  w("2026-11-04", 80.2),
  w("2026-11-05", 79.5),
  w("2026-11-07", 79.1),
];

describe("weight trend", () => {
  it("E1: starts at the mean of three and interpolates a missing day", () => {
    const t = weightTrend(E1);
    expect(t.map((p) => p.day)).toEqual(["2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07"]);
    [79.9333, 79.89, 79.831, 79.7579].forEach((kg, i) => {
      expect(t[i]!.kg).toBeCloseTo(kg, 4);
    });
  });

  it("E1: flags 82.9 kg, then excludes or accepts it as the user says", () => {
    const ref = outlierRef(E1, "2026-11-08", 80);
    expect(ref).toBeCloseTo(79.7579, 4);
    expect(isOutlier(82.9, ref)).toBe(true);
    expect(isOutlier(79.4, ref)).toBe(false);
    const ex = weightTrend([...E1, w("2026-11-08", 82.9, "excluded"), w("2026-11-09", 79.4)]);
    expect(ex.at(-2)!.kg).toBeCloseTo(79.7071, 4);
    expect(ex.at(-1)!.kg).toBeCloseTo(79.6764, 4);
    const ok = weightTrend([...E1, w("2026-11-08", 82.9, "confirmed"), w("2026-11-09", 79.4)]);
    expect(ok.at(-2)!.kg).toBeCloseTo(80.0721, 4);
    expect(ok.at(-1)!.kg).toBeCloseTo(80.0049, 4);
  });

  it("E2: a confirmed drop after a 3-week gap is followed without asking again", () => {
    const month = Array.from({ length: 30 }, (_, i) => w(addDays("2026-11-01", i), 80));
    const t = weightTrend([...month, w("2026-12-22", 76.8, "confirmed")]);
    expect(t.at(-1)!.kg).toBeCloseTo(77.9802, 4);
    expect(isOutlier(76.7, t.at(-1)!.kg)).toBe(false);
  });

  it("E3: with no trend the profile weight is the reference, then the mean of earlier weigh-ins", () => {
    expect(isOutlier(70.5, outlierRef([], "2026-11-02", 80))).toBe(true);
    expect(outlierRef([w("2026-11-02", 70.5, "confirmed")], "2026-11-03", 80)).toBe(70.5);
  });

  it("E4: the displayed 14-day rate lags a steady -0.35 kg/week loss", () => {
    const ramp = Array.from({ length: 45 }, (_, i) =>
      w(addDays("2026-11-02", i), Math.round((80 - 0.05 * i) * 100) / 100),
    );
    const at = (day: string) => trendRate(weightTrend(ramp.filter((x) => x.day <= day)))!.kgPerWeek;
    expect(at("2026-11-18")).toBeCloseTo(-0.196, 3);
    expect(at("2026-11-25")).toBeCloseTo(-0.276, 3);
    expect(at("2026-12-02")).toBeCloseTo(-0.315, 3);
    expect(at("2026-12-16")).toBeCloseTo(-0.342, 3);
    expect(trendRate(weightTrend(ramp.slice(0, 16)))).toBeNull(); // D - 14 is before the first trend day
  });

  it("handles 0, 1 and 2 weigh-ins without a trend", () => {
    expect(weightTrend([])).toEqual([]);
    expect(weightTrend(E1.slice(0, 2))).toEqual([]);
    expect(currentWeight([], 80)).toBe(80);
    expect(currentWeight(E1.slice(0, 2), 80)).toBe(79.6);
    expect(currentWeight(E1, 80)).toBeCloseTo(79.7579, 4);
    expect([29.99, 30, 250, 250.01].map(isPlausibleWeight)).toEqual([false, true, true, false]);
  });

  it("keeps one weigh-in per day (the last given) and sorts by day", () => {
    const t = weightTrend([
      w("2026-11-03", 1),
      w("2026-11-02", 80),
      w("2026-11-03", 79.6),
      w("2026-11-04", 80.2),
    ]);
    expect(t[0]!.kg).toBeCloseTo(79.9333, 4);
  });
});

describe("waist", () => {
  it("reads the newest waist and asks before a jump of more than 3 cm within 35 days", () => {
    const logs: WaistLog[] = [
      { day: "2026-11-20", cm: 86.5 },
      { day: "2026-11-02", cm: 88 },
    ]; // any order
    expect(latestWaist(logs, 90)).toBe(86.5);
    expect(latestWaist([], 90)).toBe(90);
    expect(latestWaist([], null)).toBeNull();
    expect(waistToConfirm(logs, "2026-12-01", 83.4, 90)).toEqual({ day: "2026-11-20", cm: 86.5 }); // 3.1 cm in 11 days
    expect(waistToConfirm(logs, "2026-12-01", 83.5, 90)).toBeNull(); // exactly 3 cm
    expect(waistToConfirm(logs, "2026-12-05", 80, 90)).toEqual({ day: "2026-11-20", cm: 86.5 }); // 15 days back: still asks
    expect(waistToConfirm(logs, "2026-12-26", 80, 90)).toBeNull(); // 36 days back
    expect(waistToConfirm(logs, "2026-11-20", 83, 90)).toEqual({ day: "2026-11-02", cm: 88 }); // same-day re-measure compares with 11-02, 18 days back
    expect(waistToConfirm([], "2026-11-20", 60, 88)).toEqual({ day: null, cm: 88 }); // no log: the profile waist
    expect(waistToConfirm([], "2026-11-20", 60, null)).toBeNull();
  });
});
