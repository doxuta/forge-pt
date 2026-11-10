import { readFileSync } from "node:fs";
import type { Mesh } from "three";
import { beforeAll, describe, expect, it } from "vitest";
import type { Body3DManifest } from "../src/components/inbody/body3dFit.ts";
import { loadMeshes, PUBLIC } from "./body3dLoad.ts";

/**
 * The sculpt's baked detail (tools/body3d/build_detail.py): per vertex, two coordinates in metres
 * across and along the muscle's fibres (_fibre) and occlusion, groove, ridge and a fibre mask
 * (_shade). The shader draws strands at a constant "across", so that coordinate must really run
 * across the fibres at a metre per metre, square to the "along" one, wherever a muscle shows.
 */

const manifest = JSON.parse(readFileSync(`${PUBLIC}body3d.json`, "utf8")) as Body3DManifest;
let meshes: Mesh[];

beforeAll(async () => {
  meshes = await loadMeshes(manifest.files.muscle);
}, 120_000);

type V3 = [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] as number;

/** A scalar's gradient on a triangle: the vector in its plane whose dot with each edge is the scalar's change. */
function gradient(p: [V3, V3, V3], f: [number, number, number]): V3 {
  const e1 = sub(p[1], p[0]);
  const e2 = sub(p[2], p[0]);
  const n = cross(e1, e2);
  const nn = dot(n, n) || 1;
  const a = cross(e2, n);
  const b = cross(n, e1);
  const [d1, d2] = [f[1] - f[0], f[2] - f[0]];
  return [0, 1, 2].map((k) => ((a[k] as number) * d1 + (b[k] as number) * d2) / nn) as V3;
}

describe("the sculpt's baked detail", () => {
  it("carries a fibre coordinate pair and the shading on every mesh, and says its span", () => {
    expect(manifest.detail?.fibreRange).toBeGreaterThan(0.6);
    for (const m of meshes) {
      const fibre = m.geometry.getAttribute("_fibre");
      const shade = m.geometry.getAttribute("_shade");
      expect(fibre?.itemSize).toBe(2);
      expect(fibre?.normalized).toBe(true);
      expect(shade?.itemSize).toBe(4);
      expect(shade?.normalized).toBe(true);
      expect(fibre?.count).toBe(m.geometry.getAttribute("position").count);
    }
  });

  it("runs one coordinate across the fibres at a metre a metre, square to the one along them", () => {
    const range = manifest.detail?.fibreRange ?? 1;
    const kinds = manifest.parts.map((p) => p.kind);
    const across: number[] = [];
    const along: number[] = [];
    const square: number[] = [];
    let muscle = 0;
    let masked = 0;
    for (const m of meshes) {
      const g = m.geometry;
      const pos = g.getAttribute("position");
      const fibre = g.getAttribute("_fibre");
      const shade = g.getAttribute("_shade");
      const part = g.getAttribute("_part");
      const index = g.index;
      if (!index) throw new Error("no index");
      m.updateMatrix();
      const scale = m.scale.x; // the dequantising transform is a uniform scale and a shift
      for (let v = 0; v < pos.count; v += 7) {
        if (kinds[part.getX(v)] !== "muscle") continue;
        muscle++;
        if (shade.getW(v) > 0.3) masked++;
      }
      for (let t = 0; t < index.count; t += 3 * 23) {
        const ids = [index.getX(t), index.getX(t + 1), index.getX(t + 2)] as const;
        // A muscle's open face: sure of its fibres, not buried under a neighbour.
        if (ids.some((v) => kinds[part.getX(v)] !== "muscle")) continue;
        if (ids.some((v) => shade.getW(v) < 0.6 || shade.getX(v) > 0.25)) continue;
        const p = ids.map((v) => [
          pos.getX(v) * scale,
          pos.getY(v) * scale,
          pos.getZ(v) * scale,
        ]) as [V3, V3, V3];
        const coord = (k: 0 | 1) =>
          ids.map((v) => ((k === 0 ? fibre.getX(v) : fibre.getY(v)) - 0.5) * range) as [
            number,
            number,
            number,
          ];
        const gx = gradient(p, coord(0));
        const gy = gradient(p, coord(1));
        const [lx, ly] = [Math.hypot(...gx), Math.hypot(...gy)];
        if (!(lx > 0) || !(ly > 0)) continue;
        across.push(lx);
        along.push(ly);
        square.push(Math.abs(dot(gx, gy)) / (lx * ly));
      }
    }
    // Nearly every muscle vertex knows its fibres.
    expect(masked / muscle).toBeGreaterThan(0.9);
    expect(across.length).toBeGreaterThan(3000);
    // A unit gradient: a strand 1 mm wide in the shader is 1 mm wide on the body.
    expect(median(across)).toBeGreaterThan(0.8);
    expect(median(across)).toBeLessThan(1.2);
    expect(median(along)).toBeGreaterThan(0.8);
    expect(median(along)).toBeLessThan(1.2);
    // And across is across: square to along on most of the surface.
    expect(median(square)).toBeLessThan(0.15);
    const skewed = square.filter((c) => c > 0.5).length / square.length;
    expect(skewed).toBeLessThan(0.12);
  });

  it("darkens the creases, not the open faces", () => {
    let open = 0;
    let n = 0;
    for (const m of meshes) {
      const shade = m.geometry.getAttribute("_shade");
      const normal = m.geometry.getAttribute("normal");
      const pos = m.geometry.getAttribute("position");
      for (let v = 0; v < shade.count; v += 11) {
        // The front of the chest and thighs, facing the viewer: the model's most open surfaces.
        if (normal.getZ(v) / Math.hypot(normal.getX(v), normal.getY(v), normal.getZ(v)) < 0.9)
          continue;
        if (pos.getZ(v) * m.scale.x + m.position.z < 0.05) continue;
        n++;
        if (shade.getX(v) < 0.2) open++;
      }
    }
    expect(n).toBeGreaterThan(300);
    expect(open / n).toBeGreaterThan(0.7);
  });
});
