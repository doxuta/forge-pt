import { describe, expect, it } from "vitest";
import { parseKg, roundToIncrement } from "../src/index.ts";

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
