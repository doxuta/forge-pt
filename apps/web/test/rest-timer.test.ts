import { expect, it } from "vitest";
import { remainingSec } from "../src/lib/restTimer.ts";

it("computes remaining rest from timestamps so a locked phone does not drift", () => {
  expect(remainingSec(1_000_000, 90, 1_000_000 + 30_000)).toBe(60);
  expect(remainingSec(1_000_000, 90, 1_000_000 + 95_000)).toBe(0);
});

it("reads 0 exactly when the rest ends, never earlier", () => {
  expect(remainingSec(1_000_000, 90, 1_000_000 + 90_000)).toBe(0);
  expect(remainingSec(1_000_000, 90, 1_000_000 + 89_999)).toBe(1);
  expect(remainingSec(1_000_000, 90, 1_000_000 + 89_001)).toBe(1);
});

it("rounds a partial second up", () => {
  expect(remainingSec(1_000_000, 90, 1_000_000 + 29_500)).toBe(61);
});

it("never exceeds the full rest when now is before the start", () => {
  expect(remainingSec(1_000_000, 90, 1_000_000 - 5_000)).toBe(90);
});
