import { describe, expect, it } from "vitest";
import {
  addDays,
  ddmm,
  GIRTH,
  type GirthLog,
  measureDue,
  needsThird,
  readGirths,
  SITES,
  type Site,
  sessionValue,
  toConfirm,
  WAIST,
  waistToConfirm,
} from "../src/index.ts";

const A = "2026-12-31";
const at = (n: number, cm: number): GirthLog => ({ day: addDays(A, -n), cm });
const one = (
  site: Site,
  logs: GirthLog[],
  extra: Partial<Record<Site, GirthLog[]>> = {},
  today = A,
) => {
  const r = readGirths({ [site]: logs, ...extra }, today).find((s) => s.site === site);
  if (!r) throw new Error(site);
  return r;
};

describe("girth sites", () => {
  it("lists the eleven sites in the owner's order, each with its limits", () => {
    expect(SITES).toEqual([
      "chest",
      "waist",
      "hip",
      "shoulder",
      "arm",
      "forearm",
      "wrist",
      "neck",
      "thigh",
      "calf",
      "ankle",
    ]);
    expect(Object.keys(GIRTH).sort()).toEqual([...SITES].sort());
    expect(GIRTH.waist).toMatchObject({ minCm: WAIST.minCm, maxCm: WAIST.maxCm, mdcCm: 2.5 });
    expect(GIRTH.wrist).toMatchObject({ minCm: 10, maxCm: 30, mdcCm: 0.5 });
    expect(GIRTH.ankle).toMatchObject({ minCm: 15, maxCm: 40, mdcCm: 0.5 });
    expect(GIRTH.shoulder).toEqual({ minCm: 60, maxCm: 200, mdcCm: 3, confirmCm: 4, thirdCm: 1 });
  });
});

describe("sessionValue", () => {
  it("takes one reading, the mean of two, the median of three", () => {
    expect(sessionValue([82])).toBe(82);
    expect(sessionValue([82, 83])).toBe(82.5);
    expect(sessionValue([82, 83, 90])).toBe(83);
    expect(sessionValue([33.3, 33.4])).toBe(33.4); // 33.35 rounds to one decimal
    expect(sessionValue([])).toBeNull();
    expect(sessionValue([1, 2, 3, 4])).toBeNull();
  });
});

describe("needsThird", () => {
  it("asks for a third reading when two differ by more than the site allows", () => {
    expect(needsThird("chest", [90, 91.1])).toBe(true);
    expect(needsThird("chest", [90, 91])).toBe(false);
    expect(needsThird("arm", [33, 33.5])).toBe(false); // exactly 0.5, despite float noise
    expect(needsThird("arm", [33, 33.6])).toBe(true);
    expect(needsThird("wrist", [16, 16.6])).toBe(true);
    expect(needsThird("arm", [33])).toBe(false);
    expect(needsThird("arm", [33, 40, 33.2])).toBe(false); // the third is already there
  });
});

describe("toConfirm", () => {
  const logs = [
    { day: "2026-11-02", cm: 88 },
    { day: "2026-11-20", cm: 86.5 },
  ];
  it("is waistToConfirm with the waist's limits", () => {
    for (const [day, cm, fallback] of [
      ["2026-12-01", 83.4, 90],
      ["2026-12-01", 83.5, 90],
      ["2026-12-26", 80, 90],
      ["2026-11-20", 83, 90],
    ] as const)
      expect(toConfirm(logs, day, cm, fallback, WAIST.confirmCm, WAIST.confirmDays)).toEqual(
        waistToConfirm(logs, day, cm, fallback),
      );
  });
  it("asks for an arm 1.6 cm off a reading 3 days back, not for 1.5", () => {
    const arm = [{ day: "2026-12-01", cm: 33 }];
    const c = GIRTH.arm.confirmCm;
    expect(toConfirm(arm, "2026-12-04", 34.6, null, c, 35)).toEqual(arm[0]);
    expect(toConfirm(arm, "2026-12-04", 34.5, null, c, 35)).toBeNull();
    expect(toConfirm([], "2026-12-04", 50, null, c, 35)).toBeNull();
  });
});

describe("ddmm", () => {
  it("writes a day as day/month", () => expect(ddmm("2026-11-02")).toBe("02/11"));
});

describe("measureDue", () => {
  it("is due with no measurement, or once the cadence has passed", () => {
    expect(measureDue(null, A, 7)).toBe(true);
    expect(measureDue(addDays(A, -6), A, 7)).toBe(false);
    expect(measureDue(addDays(A, -7), A, 7)).toBe(true);
    expect(measureDue(addDays(A, -2), A, 3)).toBe(false);
    expect(measureDue(addDays(A, -3), A, 3)).toBe(true);
  });
});

describe("readGirths", () => {
  it("reads every site, in order, as never measured when there is nothing", () => {
    const all = readGirths({}, A);
    expect(all.map((s) => s.site)).toEqual(SITES);
    expect(all.every((s) => s.state === "never" && s.last === null && s.now === null)).toBe(true);
  });

  it("calls a change of exactly the site's error a change, and one under it the same", () => {
    expect(one("waist", [at(28, 80), at(0, 82.5)])).toMatchObject({ state: "up", d4w: 2.5 });
    expect(one("waist", [at(28, 80), at(0, 82.4)])).toMatchObject({ state: "same", d4w: 2.4 });
    expect(one("waist", [at(28, 82.5), at(0, 80)])).toMatchObject({ state: "down", d4w: -2.5 });
    // The screenshot of the prototype: 78.0 against 79.2 is within the tape's error.
    expect(one("waist", [at(30, 79.2), at(2, 78)])).toMatchObject({ state: "same", d4w: -1.2 });
    expect(one("arm", [at(30, 33), at(1, 34)])).toMatchObject({ state: "up", d4w: 1 });
    // Halves round away from zero, either way.
    expect(one("hip", [at(30, 90), at(28, 90.5), at(0, 88.5)])).toMatchObject({ d4w: -1.8 });
  });

  it("compares the mean of the last 14 days with the 14 days four weeks before", () => {
    // A-28 is in the earlier window, A-27 is not; A-13 is in the latest window, A-14 is not.
    expect(one("arm", [at(28, 30), at(27, 99), at(13, 31), at(0, 33)])).toMatchObject({
      now: 32,
      d4w: 2,
    });
    expect(one("arm", [at(41, 30), at(42, 10), at(14, 99), at(0, 31)])).toMatchObject({
      now: 31,
      d4w: 1,
    });
  });

  it("measures the windows from the latest day of any site", () => {
    // The arm was not measured in the last session (A from the chest), so it is skipped.
    const r = one("arm", [at(30, 33), at(20, 33.5)], { chest: [at(0, 95)] });
    expect(r).toMatchObject({ state: "skipped", now: null, d4w: null });
    expect(r.last).toEqual(at(20, 33.5));
  });

  it("lets a change go stale once nothing was taped in the 14 days before today", () => {
    const waist = [at(28, 84), at(0, 80)];
    expect(one("waist", waist, {}, addDays(A, 13))).toMatchObject({ state: "down", d4w: -4 });
    // 2.5 months on, the old 4 cm is no "4 weeks" change: skipped, with the last tape kept.
    const old = one("waist", waist, {}, addDays(A, 77));
    expect(old).toMatchObject({ state: "skipped", now: null, d4w: null });
    expect(old.last).toEqual(at(0, 80));
    // Another site taped lately: the waist, not taped with it, is skipped the same way.
    expect(one("waist", waist, { arm: [at(-72, 33)] }, addDays(A, 77))).toMatchObject({
      state: "skipped",
    });
  });

  it("has a new site with a latest value and no earlier one", () => {
    expect(one("calf", [at(0, 37)])).toMatchObject({ state: "new", now: 37, d4w: null });
    expect(one("calf", [at(10, 36), at(0, 37)])).toMatchObject({ state: "new", now: 36.5 });
  });

  it("keeps the last log for each site, whatever the input order", () => {
    expect(one("neck", [at(0, 38), at(30, 37)]).last).toEqual(at(0, 38));
  });
});
