import { describe, expect, it } from "vitest";
import {
  addDays,
  currentWeight,
  FRESH_STRETCH,
  freshRestart,
  isOutlier,
  isPlausibleWeight,
  latestWaist,
  outlierRef,
  syncOpSchema,
  type TrendPoint,
  trendRate,
  type WaistLog,
  type WeighIn,
  type WeighInStatus,
  waistToConfirm,
  weightTrend,
} from "../src/index.ts";

/** The rate read on the day of the last trend point, as the app reads it right after a weigh-in. */
const rateNow = (t: TrendPoint[]) => trendRate(t, t.at(-1)?.day ?? "");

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
    // Confirmed: the average starts again at 82.9, so 79.4 the next day is far off again and asked.
    const real = [...E1, w("2026-11-08", 82.9, "confirmed")];
    const ok = weightTrend([...real, w("2026-11-09", 79.4)]);
    expect(ok.at(-2)).toEqual({ day: "2026-11-08", kg: 82.9, restart: true });
    expect(ok.at(-1)!.kg).toBeCloseTo(82.55, 4);
    expect(outlierRef(real, "2026-11-09", 80)).toBe(82.9);
    expect(isOutlier(79.4, 82.9)).toBe(true);
  });

  it("E2: a confirmed drop after a 3-week gap is followed without asking again", () => {
    const month = Array.from({ length: 30 }, (_, i) => w(addDays("2026-11-01", i), 80));
    const t = weightTrend([...month, w("2026-12-22", 76.8, "confirmed")]);
    expect(t.at(-1)).toEqual({ day: "2026-12-22", kg: 76.8, restart: true });
    expect(t.at(-2)!.day).toBe("2026-11-30"); // nothing filled in across the jump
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
    const at = (day: string) => rateNow(weightTrend(ramp.filter((x) => x.day <= day)))!.kgPerWeek;
    expect(at("2026-11-18")).toBeCloseTo(-0.196, 3);
    expect(at("2026-11-25")).toBeCloseTo(-0.276, 3);
    expect(at("2026-12-02")).toBeCloseTo(-0.315, 3);
    expect(at("2026-12-16")).toBeCloseTo(-0.342, 3);
    expect(rateNow(weightTrend(ramp.slice(0, 16)))).toBeNull(); // D - 14 is before the first trend day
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

// The owner's case: six weigh-ins near 70 kg, then 56 kg confirmed as real.
const NEAR_70 = [70.2, 69.8, 70, 69.6, 69.9, 69.7].map((kg, i) => w(addDays("2026-10-20", i), kg));
const JUMP = w("2026-10-27", 56, "confirmed");

describe("a confirmed weigh-in restarts the average", () => {
  it("starts the average again at the confirmed weight, keeps the points before it and fills no day between", () => {
    const before = weightTrend(NEAR_70);
    const t = weightTrend([...NEAR_70, JUMP]);
    expect(t.slice(0, -1)).toEqual(before);
    expect(before.at(-1)).toEqual({ day: "2026-10-25", kg: expect.closeTo(69.9286, 4) });
    expect(t.at(-1)).toEqual({ day: "2026-10-27", kg: 56, restart: true });
    expect(t.some((p) => p.day === "2026-10-26")).toBe(false);
    expect(currentWeight([...NEAR_70, JUMP], 70)).toBe(56);
  });

  it("checks the next morning against the new average, so 56,2 kg is not asked about", () => {
    const ref = outlierRef([...NEAR_70, JUMP], "2026-10-28", 70);
    expect(ref).toBe(56);
    expect(isOutlier(56.2, ref)).toBe(false);
    const t = weightTrend([...NEAR_70, JUMP, w("2026-10-28", 56.2)]);
    expect(t.at(-1)!.kg).toBeCloseTo(56.02, 4);
  });

  it("gives no weekly rate until the new stretch is 14 days old", () => {
    // Daily from 10-01, so the old stretch has a point 14 days before every day of the new one.
    const daily = Array.from({ length: 26 }, (_, i) => w(addDays("2026-10-01", i), 70));
    const after = (n: number) =>
      Array.from({ length: n }, (_, i) => w(addDays("2026-10-28", i), 56 - 0.01 * (i + 1)));
    const jumped = [...daily, JUMP];
    expect(rateNow(weightTrend([...jumped, ...after(9)]))).toBeNull(); // 11-05: 10-22 is before the jump
    expect(rateNow(weightTrend([...jumped, ...after(13)]))).toBeNull(); // 11-09: day 13 of the stretch
    const rate = rateNow(weightTrend([...jumped, ...after(14)])); // 11-10: day 14
    expect(rate).not.toBeNull();
    expect(Math.abs(rate!.kgPerWeek)).toBeLessThan(0.1);
  });

  it("joins the stretches again when that day is edited back to a normal weight", () => {
    // Nothing is stored: the series is the one a 69,8 kg day would always have given.
    const edited = weightTrend([...NEAR_70, w("2026-10-27", 69.8)]);
    expect(edited.slice(0, 4)).toEqual(weightTrend(NEAR_70));
    expect(edited.map((p) => p.day).slice(-2)).toEqual(["2026-10-26", "2026-10-27"]);
    expect(edited.some((p) => p.restart)).toBe(false);
    expect(edited.at(-1)!.kg).toBeCloseTo(69.8997, 4);
  });

  it("makes three stretches of two confirmed jumps", () => {
    const t = weightTrend([
      ...NEAR_70,
      JUMP,
      w("2026-10-28", 56.2),
      w("2026-11-02", 70.4, "confirmed"),
      w("2026-11-03", 70.2),
    ]);
    expect(t.filter((p) => p.restart).map((p) => p.day)).toEqual(["2026-10-27", "2026-11-02"]);
    expect(t.at(-1)!.kg).toBeCloseTo(70.38, 4);
    expect(t.some((p) => p.day > "2026-10-28" && p.day < "2026-11-02")).toBe(false);
  });

  it("starts at once on a first weigh-in confirmed against the profile, or one before the third", () => {
    expect(weightTrend([w("2026-11-02", 70.5, "confirmed")])).toEqual([
      { day: "2026-11-02", kg: 70.5, restart: true },
    ]);
    // Two weigh-ins are no trend yet; the confirmed third opens its own stretch.
    expect(
      weightTrend([w("2026-10-20", 70), w("2026-10-21", 70.2), w("2026-10-22", 56, "confirmed")]),
    ).toEqual([{ day: "2026-10-22", kg: 56, restart: true }]);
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

describe("freshRestart", () => {
  const before = [w("2026-10-20", 68.7), w("2026-10-21", 68.6), w("2026-10-22", 68.8)];
  it("is the confirmed weigh-in while its stretch is short, ignoring excluded ones", () => {
    const jump = w("2026-10-23", 56, "confirmed");
    expect(freshRestart(before)).toBeNull();
    expect(freshRestart([...before, jump])).toEqual(jump);
    expect(freshRestart([...before, jump, w("2026-10-24", 70, "excluded")])).toEqual(jump);
    const later = Array.from({ length: FRESH_STRETCH - 1 }, (_, k) =>
      w(addDays("2026-10-24", k), 56.1),
    );
    expect(freshRestart([...before, jump, ...later.slice(0, -1)])).toEqual(jump);
    expect(freshRestart([...before, jump, ...later])).toBeNull();
  });
});

// Twenty mornings, then 32 days without the scale, then one weigh-in.
describe("a gap of more than a week between weigh-ins", () => {
  const before = Array.from({ length: 20 }, (_, i) =>
    w(addDays("2026-10-01", i), Math.round((80 - 0.05 * i) * 100) / 100),
  );
  const back = w("2026-11-21", 81.5);
  const all = [...before, back];

  it("gives no day inside the gap and marks the weigh-in after it", () => {
    const t = weightTrend(all);
    expect(t.some((p) => p.day > "2026-10-20" && p.day < "2026-11-21")).toBe(false);
    expect(t.at(-2)?.day).toBe("2026-10-20");
    expect(t.at(-1)).toEqual({ day: "2026-11-21", kg: expect.closeTo(80.8478, 4), gap: true });
    expect(rateNow(t)).toBeNull();
  });

  it("keeps the numbers the weigh-in check and the targets read", () => {
    // As before the gap was cut from the line: the average still steps across it.
    expect(currentWeight(all, 80)).toBe(80.84775873800672);
    expect(outlierRef(all, "2026-11-22", 80)).toBe(80.84775873800672);
    expect(outlierRef(all, "2026-11-21", 80)).toBe(79.43329127320132);
    expect(currentWeight([...all, w("2026-11-22", 81.3)], 80)).toBe(80.89298286420605);
  });

  it("gives a rate again 14 days after it, and fills a gap of exactly 7 days", () => {
    const after = Array.from({ length: 14 }, (_, i) => w(addDays("2026-11-22", i), 81.5));
    expect(rateNow(weightTrend([...all, ...after.slice(0, -1)]))).toBeNull();
    expect(rateNow(weightTrend([...all, ...after]))).not.toBeNull();
    const week = weightTrend([...before, w("2026-10-27", 79)]);
    expect(week.slice(-7).map((p) => p.day)).toEqual(
      Array.from({ length: 7 }, (_, i) => addDays("2026-10-21", i)),
    );
    expect(week.some((p) => p.gap)).toBe(false);
  });

  it("reads no rate across a gap of 8 days, though the day 14 back was weighed", () => {
    const daily = (from: string, n: number) =>
      Array.from({ length: n }, (_, i) => w(addDays(from, i), 79));
    // 10-28 after 10-20: on 11-03, 14 days back is 10-20, the last day before the gap.
    expect(rateNow(weightTrend([...before, ...daily("2026-10-28", 7)]))).toBeNull();
    expect(rateNow(weightTrend([...before, ...daily("2026-10-28", 15)]))).not.toBeNull();
  });
});

describe("weighin.log op", () => {
  it("carries a weight in the 30–250 kg range and when it was typed, nothing else", () => {
    const op = {
      op: "weighin.log",
      id: "6f1c1d1e-8f7a-4c1b-9d55-0c7f0e9d2a11",
      kg: 62.4,
      at: "2026-11-09T00:30:00.000Z",
    };
    expect(syncOpSchema.parse(op)).toEqual(op);
    // A yes to the far-off question is never queued: the key is stripped.
    expect(syncOpSchema.parse({ ...op, confirm: true })).toEqual(op);
    for (const bad of [{ kg: 29.9 }, { kg: 250.1 }, { kg: "62,4" }, { at: "2026-11-09" }])
      expect(syncOpSchema.safeParse({ ...op, ...bad }).success, JSON.stringify(bad)).toBe(false);
  });
});

describe("stale rate", () => {
  it("gives no rate once the weigh-ins stopped more than 7 days before today", () => {
    // Daily from 09-28 to 10-25, 0.1 kg a day down, then nothing.
    const t = weightTrend(
      Array.from({ length: 28 }, (_, i) => w(addDays("2026-09-28", i), 75 - 0.1 * i)),
    );
    expect(trendRate(t, "2026-10-25")).not.toBeNull();
    expect(trendRate(t, "2026-11-01")).not.toBeNull(); // 7 days: still the gap rule's "no gap"
    for (const today of ["2026-11-02", "2026-11-09", "2026-11-16"])
      expect(trendRate(t, today)).toBeNull();
  });
});
