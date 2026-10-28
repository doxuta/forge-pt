import { describe, expect, it } from "vitest";
import { adjustNextSetLoad, targetRirFor } from "../src/index.ts";
import { bench, lateralRaise } from "./fixtures.ts";

describe("autoreg", () => {
  it("adjusts the next set by 2.5% per RIR of deviation", () => {
    expect(adjustNextSetLoad(80, 2, 4, 8, 2.5)).toBe(85);
    expect(adjustNextSetLoad(80, 2, 0, 8, 2.5)).toBe(75);
    expect(adjustNextSetLoad(80, 2, 3, 8, 2.5)).toBe(80);
    expect(adjustNextSetLoad(40, 2, 6, 15, 1)).toBe(40);
    expect(adjustNextSetLoad(100, 1, 7, 6, 2.5)).toBe(110);
  });

  it("targets RIR 2 on compounds and 1 on isolations, never below the risk-class floor", () => {
    expect(targetRirFor(bench)).toBe(2);
    expect(targetRirFor(lateralRaise)).toBe(1);
    expect(targetRirFor({ ...lateralRaise, riskClass: "A" })).toBe(2);
  });
});
