import { describe, expect, it } from "vitest";
import { cutLoad, minLoadKg, parseKg, roundToIncrement } from "../src/index.ts";
import { bench, lateralRaise } from "./fixtures.ts";

describe("parseKg", () => {
  it("parses Vietnamese decimal commas and rejects junk", () => {
    expect(parseKg("62,5")).toBe(62.5);
    expect(parseKg(" 80 ")).toBe(80);
    expect(parseKg("62.5")).toBe(62.5);
    expect([parseKg("abc"), parseKg("-5"), parseKg("0"), parseKg("600")]).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });

  it("enforces the format and the (0, 500] range", () => {
    expect(parseKg("500")).toBe(500);
    expect(parseKg("0,5")).toBe(0.5);
    const junk = ["", "62,555", "1,000", "62,", "1e2", "1000", "500,5"];
    expect(junk.map(parseKg)).toEqual(junk.map(() => null));
  });
});

describe("roundToIncrement", () => {
  it("rounds to the machine increment", () => {
    expect(roundToIncrement(92.6, 2.5, "down")).toBe(92.5);
    expect(roundToIncrement(84, 2.5, "nearest")).toBe(85);
    expect(roundToIncrement(31, 2, "down")).toBe(30);
    expect(roundToIncrement(57.49999999999999, 2.5, "down")).toBe(57.5);
  });
});

describe("cutLoad", () => {
  const stack = { equipment: ["lat_pulldown"], incrementKg: 5 }; // a 5 kg weight stack
  const smith = { equipment: ["smith"], incrementKg: 2.5 }; // a bar on a machine, no 20 kg floor

  it("rounds a cut down while that stays within 1.5 times the share", () => {
    expect(cutLoad(80, 0.1, bench)).toBe(70); // 72 → 70 takes off 12.5 %
    expect(cutLoad(37.5, 0.1, bench)).toBe(32.5); // 33.75 → 32.5 takes off 13.3 %
    expect(cutLoad(80, 0.2, bench)).toBe(62.5); // 64 → 62.5 takes off 21.9 %
    expect(cutLoad(80, 0.05, bench)).toBe(75);
    expect(cutLoad(40, 0.2, smith)).toBe(30); // 32 → 30 takes off 25 %
    // 31.5 → 30 takes off 14.3 %, under 1.5 x 10 % (the spec's example says 32.5: CUT_OVERSHOOT).
    expect(cutLoad(35, 0.1, bench)).toBe(30);
    // The builder passes 1 - 0.9 (0.09999…): the same answers.
    expect(cutLoad(35, 1 - 0.9, bench)).toBe(30);
    expect(cutLoad(80, 1 - 0.9, bench)).toBe(70);
  });

  it("takes the nearest step when rounding down would cut much more than meant", () => {
    expect(cutLoad(60, 0.1, stack)).toBe(55); // 54 → 50 would take off 16.7 %
    expect(cutLoad(20, 0.1, smith)).toBe(17.5); // 18 is 17.5 either way
  });

  it("keeps the load when the nearest step is the load itself", () => {
    expect(cutLoad(30, 0.05, stack)).toBe(30); // 28.5: 25 is -17 %, the nearest step is 30
    expect(cutLoad(4, 0.05, lateralRaise)).toBe(4); // 3.8: 2 kg would be -50 %
    expect(cutLoad(4, 0.1, lateralRaise)).toBe(4);
    expect(cutLoad(2.5, 0.1, bench)).toBe(2.5); // never 0 kg
    expect(cutLoad(1, 0.1, lateralRaise)).toBe(1); // an off-step load under one step stays
  });

  it("never takes a barbell lift under the empty 20 kg bar", () => {
    expect(minLoadKg(bench, 20)).toBe(20);
    expect(minLoadKg(bench, 17.5)).toBe(0);
    expect(minLoadKg(bench, null)).toBe(0);
    expect(minLoadKg(smith, 40)).toBe(0);
    for (const share of [0.05, 0.1, 0.2]) expect(cutLoad(20, share, bench), String(share)).toBe(20);
    expect(cutLoad(22.5, 0.2, bench)).toBe(20); // 18 → 17.5, floored at the bar
    expect(cutLoad(22.5, 0.05, bench)).toBe(22.5); // 21.4: 20 would be -11 %, the nearest is 22.5
    expect(cutLoad(40, 0.2, bench)).toBe(30);
  });
});
