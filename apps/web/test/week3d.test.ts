import { expect, it } from "vitest";
import type { Body3DPart } from "../src/components/inbody/body3dFit.ts";
import { siteGrades } from "../src/components/inbody/standards.ts";
import {
  edgeScales,
  partTints,
  ringNormal,
  scaledRing,
  weekShares,
} from "../src/components/inbody/week3d.ts";

const part = (id: number, group: Body3DPart["group"], kind: Body3DPart["kind"] = "muscle") =>
  ({ id, group, kind }) as Body3DPart;

it("reads a group's share as done over done plus planned, and leaves an untrained group out", () => {
  const shares = weekShares([
    { muscle: "chest", done: 6, planned: 6 },
    { muscle: "quads", done: 12, planned: 0 },
    { muscle: "lats", done: 0, planned: 10 },
    // A secondary muscle's half set counts.
    { muscle: "forearms", done: 0.5, planned: 0 },
    // Not in the plan and not trained: a row the engine never sends, and still grey.
    { muscle: "abs", done: 0, planned: 0 },
  ]);
  expect(shares).toEqual({ chest: 0.5, quads: 1, forearms: 1 });
});

it("tints each part by its group's share: grey for no group or no set, a trace of blue for one set", () => {
  const parts = [
    part(0, "chest"),
    part(1, "quads"),
    part(2, "lats"),
    part(3, null, "tendon"),
    part(4, null, "bone"),
    // One set of forty still reads as trained.
    part(6, "glutes"),
  ];
  const tints = partTints(parts, { chest: 0.5, quads: 1, glutes: 0.001 });
  // One byte per id up to the highest, a gap in the ids included.
  expect([...tints]).toEqual([128, 255, 0, 0, 0, 0, 1]);
  expect([...partTints(parts, {})]).toEqual([0, 0, 0, 0, 0, 0, 0]);
});

it("scales a ring about its centre, in its own plane", () => {
  // A 3-4-5 triangle tilted out of the level, off the origin.
  const ring = Float32Array.from([1, 1, 2, 4, 1, 2.3, 1, 5, 2.4]);
  const out = scaledRing(ring, 1.1);
  const point = (r: Float32Array, i: number) => [
    r[3 * i] ?? 0,
    r[3 * i + 1] ?? 0,
    r[3 * i + 2] ?? 0,
  ];
  const side = (r: Float32Array, a: number, b: number) =>
    Math.hypot(...point(r, a).map((x, k) => x - (point(r, b)[k] ?? 0)));
  // Every side 1.1 times as long: the tape round it reads 1.1 times as much.
  for (const [a, b] of [
    [0, 1],
    [1, 2],
    [2, 0],
  ] as const)
    expect(side(out, a, b)).toBeCloseTo(1.1 * side(ring, a, b), 5);
  // The same plane: the new points' offsets have no part along the ring's normal.
  const [a, b, c] = [point(ring, 0), point(ring, 1), point(ring, 2)];
  const u = b.map((x, k) => x - (a[k] ?? 0));
  const v = c.map((x, k) => x - (a[k] ?? 0));
  const normal = [
    (u[1] ?? 0) * (v[2] ?? 0) - (u[2] ?? 0) * (v[1] ?? 0),
    (u[2] ?? 0) * (v[0] ?? 0) - (u[0] ?? 0) * (v[2] ?? 0),
    (u[0] ?? 0) * (v[1] ?? 0) - (u[1] ?? 0) * (v[0] ?? 0),
  ];
  for (let i = 0; i < 3; i++)
    expect(
      point(out, i).reduce((sum, x, k) => sum + (x - (a[k] ?? 0)) * (normal[k] ?? 0), 0),
    ).toBeCloseTo(0, 5);
  for (const [i, x] of scaledRing(ring, 1).entries()) expect(x).toBeCloseTo(ring[i] ?? 0, 5);
});

it("grows a ring evenly all round, however its points are spread", () => {
  // A 2 by 2 square about (5, 1, 0), level, with nine more points crowded along its front side.
  const crowd = Array.from({ length: 9 }, (_, i) => [4 + (i + 1) * 0.2, 1, 1]);
  const ring = Float32Array.from([[4, 1, 1], ...crowd, [6, 1, 1], [6, 1, -1], [4, 1, -1]].flat());
  const out = scaledRing(ring, 1.5);
  const span = (axis: number) => {
    const xs = [...out].filter((_, i) => i % 3 === axis);
    return [Math.min(...xs), Math.max(...xs)];
  };
  // 3 by 3 about the same centre: the crowded side did not pull it forward.
  expect(span(0)[0]).toBeCloseTo(3.5, 5);
  expect(span(0)[1]).toBeCloseTo(6.5, 5);
  expect(span(2)[0]).toBeCloseTo(-1.5, 5);
  expect(span(2)[1]).toBeCloseTo(1.5, 5);
  expect(span(1)).toEqual([1, 1]);
  // Nothing to scale: nothing back, and no NaN.
  expect([...scaledRing(new Float32Array(), 2)]).toEqual([]);
});

it("finds the plane a ring lies in, whichever way it is tilted", () => {
  // Level, counter-clockwise seen from above: up.
  const level = Float32Array.from([0, 1, 0, 0, 1, 2, 2, 1, 2, 2, 1, 0]);
  expect(ringNormal(level)).toEqual([0, 1, 0]);
  // The same square stood on its side: its normal lies along x.
  const upright = Float32Array.from([3, 0, 0, 3, 2, 0, 3, 2, 2, 3, 0, 2]);
  const [x, y, z] = ringNormal(upright);
  expect(Math.abs(x)).toBeCloseTo(1, 6);
  expect(y).toBeCloseTo(0, 6);
  expect(z).toBeCloseTo(0, 6);
  // Tilted 45 degrees about x, and far from the origin: unit length, square to both its sides.
  const tilted = Float32Array.from([5, 5, 5, 7, 5, 5, 7, 6, 6, 5, 6, 6]);
  const n = ringNormal(tilted);
  expect(Math.hypot(...n)).toBeCloseTo(1, 6);
  expect(n[0]).toBeCloseTo(0, 6);
  expect(n[1] + n[2]).toBeCloseTo(0, 6);
  // No ring, or one squeezed to a line: a level tape's, never NaN.
  expect(ringNormal(new Float32Array())).toEqual([0, 1, 0]);
  expect(ringNormal(Float32Array.from([0, 0, 0, 1, 0, 0, 2, 0, 0]))).toEqual([0, 1, 0]);
});

it("gives a site under its standard its lower edge's scale, and no other site one", () => {
  // The owner's tape of 2026-11-08: chest and shoulders under their standards.
  const girths = {
    chest: 82,
    waist: 73,
    hip: 89,
    shoulder: 97.3,
    arm: 31,
    forearm: 24,
    wrist: 15,
    neck: 36.5,
    thigh: 51,
    calf: 33.5,
    ankle: 20,
  };
  const grades = siteGrades({ sex: "male", heightCm: 172 }, girths);
  const edges = edgeScales(grades);
  const below = grades.filter((g) => g.grade === "below").map((g) => g.site);
  expect(below).toContain("chest");
  expect(Object.keys(edges).sort()).toEqual([...below].sort());
  for (const g of grades) {
    const k = edges[g.site];
    if (k === undefined) continue;
    // The edge's tape reads the standard's low end: wider than his own, by a little.
    expect(k).toBeGreaterThan(1);
    expect(k * (g.cm ?? 0)).toBeCloseTo(g.std?.lowCm ?? 0, 6);
  }
  // Never measured, or the waist (a limit, no lower edge): nothing to draw.
  expect(edgeScales(siteGrades({ sex: "male", heightCm: 172 }, { waist: 60 }))).toEqual({});
});
