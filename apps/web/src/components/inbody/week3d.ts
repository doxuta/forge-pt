import type { Muscle } from "@forge/engine";
import type { Body3DPart, RingSite } from "./body3dFit.ts";
import type { SiteGrade } from "./standards.ts";

/**
 * What the 3D body draws beyond the scan, as plain numbers (no three.js here, so Body3D can read
 * them without loading it): the "Tuần này" layer's tint per muscle, and where the lower edge of a
 * standard lies for a tape site under it. Display only: nothing here advises.
 */

/** Each muscle group's share of its week's sets already done, above 0 up to 1. Absent: none done. */
export type WeekShares = Partial<Record<Muscle, number>>;

/** The week's volume rows (Tuần này's own) as shares: done / (done + planned). */
export function weekShares(
  volume: ReadonlyArray<{ muscle: Muscle; done: number; planned: number }>,
): WeekShares {
  const out: WeekShares = {};
  for (const { muscle, done, planned } of volume)
    if (done > 0) out[muscle] = Math.min(1, done / (done + Math.max(planned, 0)));
  return out;
}

/**
 * One byte per part id, the scene's lookup row: 0 leaves the part grey (no group, or a group with
 * no set done this week), 1 to 255 is the training colour's strength (255: the week's sets all done).
 */
export function partTints(parts: Iterable<Body3DPart>, shares: WeekShares): Uint8Array {
  const all = [...parts];
  const out = new Uint8Array(all.reduce((n, p) => Math.max(n, p.id + 1), 1));
  for (const p of all) {
    const share = p.group ? (shares[p.group] ?? 0) : 0;
    if (share > 0) out[p.id] = Math.max(1, Math.round(Math.min(share, 1) * 255));
  }
  return out;
}

/**
 * A closed ring (x, y, z per point) scaled about its centre: the same shape, in its own plane. The
 * centre is the tape's own (each stretch between two points counts by its length), so a ring with
 * more points on one side still grows evenly all round.
 */
export function scaledRing(ring: Float32Array, k: number): Float32Array {
  const n = ring.length / 3;
  const at = (i: number, axis: number) => ring[3 * (i % n) + axis] ?? 0;
  const sum = [0, 0, 0];
  let length = 0;
  for (let i = 0; i < n; i++) {
    const stretch = Math.hypot(...[0, 1, 2].map((axis) => at(i + 1, axis) - at(i, axis)));
    for (let axis = 0; axis < 3; axis++)
      sum[axis] = (sum[axis] ?? 0) + (stretch * (at(i, axis) + at(i + 1, axis))) / 2;
    length += stretch;
  }
  if (!(length > 0)) return ring.slice();
  const centre = sum.map((x) => x / length);
  return ring.map((x, i) => (centre[i % 3] ?? 0) + (x - (centre[i % 3] ?? 0)) * k);
}

/** The unit normal of a closed ring's plane (Newell's sum: a ring not quite flat gets its best one). */
export function ringNormal(ring: Float32Array): [x: number, y: number, z: number] {
  const n = ring.length / 3;
  const at = (i: number, axis: number) => ring[3 * (i % n) + axis] ?? 0;
  const sum: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < n; i++)
    for (const axis of [0, 1, 2] as const) {
      const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
      sum[axis] += (at(i, u) - at(i + 1, u)) * (at(i, v) + at(i + 1, v));
    }
  const length = Math.hypot(...sum);
  // Nothing to stand on (no ring, or all its points in a line): up, as a level tape's.
  return length > 0 ? [sum[0] / length, sum[1] / length, sum[2] / length] : [0, 1, 0];
}

/**
 * For each tape site under its standard, how far out the standard's lower edge lies: lowCm / cm,
 * always above 1. A site in or over its standard, or with no standard, has none.
 */
export function edgeScales(grades: readonly SiteGrade[]): Partial<Record<RingSite, number>> {
  const out: Partial<Record<RingSite, number>> = {};
  for (const { site, cm, std, grade } of grades)
    if (grade === "below" && cm && std?.lowCm) out[site] = std.lowCm / cm;
  return out;
}
