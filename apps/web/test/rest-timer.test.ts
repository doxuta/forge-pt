import { expect, it } from "vitest";
import { holeRadiusPx, RING } from "../src/components/RestRing.tsx";
import { mmss, remainingSec } from "../src/lib/restTimer.ts";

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

it("shows the rest as m:ss on both timers", () => {
  expect([mmss(90), mmss(5), mmss(119), mmss(600)]).toEqual(["1:30", "0:05", "1:59", "10:00"]);
});

it("keeps the ring's label inside its hole, even for a 10-minute rest (review RR-1)", () => {
  // jsdom has no layout, so this is the geometry: a generous 0.65 em a character (SF Pro
  // Rounded bold digits are about 0.6 em), and the block's corners checked against the circle,
  // whose chord is narrowest at the block's top and bottom edges. WebKit at 390 px measured
  // "10:00" 128 px wide, its farthest corner 74 px from the centre of a 95 px hole.
  const R = holeRadiusPx();
  const half = (RING.labelLine + RING.timeLine) / 2;
  const chord = 2 * Math.sqrt(R ** 2 - half ** 2);
  const widest = Math.max(mmss(600).length * RING.timePx, "Nghỉ".length * RING.labelPx) * 0.65;
  expect(widest).toBeLessThan(chord);
  expect(RING.r + RING.stroke / 2).toBeLessThanOrEqual(RING.view / 2); // the stroke is not clipped
});
