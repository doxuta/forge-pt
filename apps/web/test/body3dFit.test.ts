import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import type { Mesh, Object3D } from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { beforeAll, describe, expect, it } from "vitest";
import { fitMeshOf, partIdsOf, setFitted } from "../src/components/inbody/body3dAsset.ts";
import {
  type Body3DManifest,
  type BodyNumbers,
  bodyTargets,
  createFitter,
  type FitMesh,
  type FitResult,
  type Fitter,
  fitBody,
  LIMBS,
  latestGirths,
  type SegmentReadings,
  SITE_KEYS,
  type SiteKey,
  shoulderLevels,
  shoulderTarget,
  siteSegment,
  TAPE_SITES,
  type TapeSite,
} from "../src/components/inbody/body3dFit.ts";
import {
  BONE_COUNT,
  createPoseRig,
  type PoseName,
  type PoseRig,
  poseBody,
  poseBones,
  posedPoint,
  poseJoints,
  poseLayer,
  poseTarget,
  turnPose,
} from "../src/components/inbody/body3dPose.ts";

/**
 * The fit on the shipped asset (public/body3d, built by tools/body3d): load it as the app does
 * (GLTFLoader + MeshoptDecoder), fit three bodies, then tape-measure the result with a tape of this
 * file's own (plane from the mesh, section, Graham-scan hull), not the solver's.
 */

const PUBLIC = `${import.meta.dirname}/../public/body3d/`;
const manifest = JSON.parse(readFileSync(`${PUBLIC}body3d.json`, "utf8")) as Body3DManifest;
const rig = manifest.rig;

const OWNER: BodyNumbers = {
  heightCm: 172,
  sex: "male",
  // Tape of 2 Nov 2026.
  girths: {
    neck: 36.5,
    chest: 82,
    arm: 31,
    forearm: 24,
    wrist: 15,
    waist: 73,
    hip: 89,
    thigh: 51,
    calf: 33.5,
    ankle: 20,
  },
  // InBody270 of 3 Nov 2026.
  lean: {
    rightArm: { kg: 2.63, pct: 98.4 },
    leftArm: { kg: 2.71, pct: 101.5 },
    trunk: { kg: 22.6, pct: 106.3 },
    rightLeg: { kg: 8.32, pct: 112.1 },
    leftLeg: { kg: 8.21, pct: 110.7 },
  },
  fat: {
    rightArm: { kg: 0.2, pct: 41.9 },
    leftArm: { kg: 0.2, pct: 35.7 },
    trunk: { kg: 1.9, pct: 46.5 },
    rightLeg: { kg: 1.1, pct: 67 },
    leftLeg: { kg: 1.1, pct: 66 },
  },
};
const SLIM: BodyNumbers = {
  heightCm: 163,
  sex: "male",
  girths: {
    neck: 32.5,
    chest: 76,
    arm: 25,
    forearm: 21.5,
    wrist: 14.5,
    waist: 64,
    hip: 80,
    thigh: 43,
    calf: 30,
    ankle: 19,
  },
  lean: segments([2.0, 87], [2.05, 89], [17.8, 90], [6.2, 88], [6.15, 87]),
  fat: segments([0.15, 35], [0.15, 35], [1.2, 30], [0.8, 50], [0.8, 50]),
};
const BIG: BodyNumbers = {
  heightCm: 183,
  sex: "male",
  girths: {
    neck: 43,
    chest: 114,
    arm: 39,
    forearm: 31,
    wrist: 18.5,
    waist: 102,
    hip: 108,
    thigh: 64,
    calf: 42,
    ankle: 24.5,
  },
  lean: segments([4.1, 128], [4.2, 131], [31.5, 122], [11.4, 124], [11.3, 123]),
  fat: segments([1.6, 260], [1.6, 262], [14.5, 255], [4.4, 190], [4.4, 190]),
};
const SETS = { owner: OWNER, slim: SLIM, big: BIG };

function segments(...kgPct: Array<[number, number]>): SegmentReadings {
  const [rightArm, leftArm, trunk, rightLeg, leftLeg] = kgPct.map(([kg, pct]) => ({ kg, pct }));
  return { rightArm, leftArm, trunk, rightLeg, leftLeg };
}

/** A .glb's JSON chunk. */
const glbJson = (buf: Buffer) =>
  JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString("utf8")) as {
    images?: Array<{ uri: string }>;
    materials?: Array<{
      pbrMetallicRoughness?: { baseColorTexture?: unknown };
      normalTexture?: unknown;
    }>;
    [key: string]: unknown;
  };

/**
 * The .glb as the app loads it, minus its links to the WebP maps (jsdom decodes no images, and the fit
 * reads only geometry), in this realm's ArrayBuffer (GLTFLoader tells binary from JSON by instanceof).
 */
function geometryOnly(buf: Buffer): ArrayBuffer {
  const json = glbJson(buf);
  for (const key of ["images", "textures", "samplers"]) delete json[key];
  for (const m of json.materials ?? []) {
    delete m.normalTexture;
    delete m.pbrMetallicRoughness?.baseColorTexture;
  }
  for (const key of ["extensionsUsed", "extensionsRequired"])
    json[key] = (json[key] as string[] | undefined)?.filter((e) => e !== "EXT_texture_webp");
  const text = new TextEncoder().encode(JSON.stringify(json));
  const jsonLen = Math.ceil(text.length / 4) * 4;
  const bin = buf.subarray(20 + buf.readUInt32LE(12));
  const out = new ArrayBuffer(20 + jsonLen + bin.length);
  const view = new DataView(out);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, out.byteLength, true);
  view.setUint32(12, jsonLen, true);
  view.setUint32(16, 0x4e4f534a, true);
  const bytes = new Uint8Array(out);
  bytes.fill(0x20, 20, 20 + jsonLen);
  bytes.set(text, 20);
  bytes.set(bin, 20 + jsonLen);
  return out;
}

/** The meshes of a shipped .glb, loaded as the scene loads them. */
async function loadMeshes(file: string): Promise<Mesh[]> {
  const data = geometryOnly(readFileSync(`${PUBLIC}${file}`));
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data, "");
  const meshes: Mesh[] = [];
  gltf.scene.traverse((o: Object3D) => {
    if ((o as Mesh).isMesh) meshes.push(o as Mesh);
  });
  return meshes;
}
const load = async (file: string) => (await loadMeshes(file)).map(fitMeshOf);

// ------------------------------------------------------------------------------------------------
// This file's own tape: the site's plane carried onto the fitted mesh by the vertices that lie on
// it at rest, the section of the triangles inside the site's classes, and a Graham-scan hull.

type V3 = [number, number, number];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function grahamPerimeter(raw: Array<[number, number]>): number {
  // Neighbouring triangles cut the same edge twice: one point per micrometre, or a twin of the
  // pivot with a random angle would fold the scan back on itself.
  const seen = new Map<string, [number, number]>();
  for (const p of raw) seen.set(`${Math.round(p[0] * 1e6)},${Math.round(p[1] * 1e6)}`, p);
  const pts = [...seen.values()];
  const p0 = pts.reduce((a, b) => (b[1] < a[1] || (b[1] === a[1] && b[0] < a[0]) ? b : a));
  const rest = pts
    .filter((p) => p !== p0)
    .map((p) => ({
      p,
      a: Math.atan2(p[1] - p0[1], p[0] - p0[0]),
      d: Math.hypot(p[0] - p0[0], p[1] - p0[1]),
    }))
    .sort((x, y) => x.a - y.a || x.d - y.d);
  const st: Array<[number, number]> = [p0];
  const turn = (o: number[], a: number[], b: number[]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  for (const { p } of rest) {
    while (st.length >= 2 && turn(st[st.length - 2], st[st.length - 1], p) <= 0) st.pop();
    st.push(p);
  }
  let per = 0;
  for (let i = 0; i < st.length; i++) {
    const a = st[i];
    const b = st[(i + 1) % st.length];
    per += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return per;
}

interface Tape {
  cm: number;
  centre: V3;
}
/**
 * The tape at a rest plane (o, n) on a fitted copy of the meshes: the plane keeps its normal (the
 * fit only moves points level, so bones keep their direction) and moves along it as far as the ring
 * of rest vertices on it moved on average.
 */
function tapeOn(
  rest: FitMesh[],
  fitted: Float32Array[],
  scale: number,
  o: V3,
  n: V3,
  classes: readonly number[],
  radius: number | null,
): Tape {
  const inClass = (c: number) => classes.includes(c);
  let shift = 0;
  let count = 0;
  const centre: V3 = [0, 0, 0];
  rest.forEach((m, mi) => {
    const p = m.position;
    const q = fitted[mi];
    for (let v = 0; v < p.length / 3; v++) {
      const rx = p[3 * v] - o[0];
      const ry = p[3 * v + 1] - o[1];
      const rz = p[3 * v + 2] - o[2];
      if (Math.abs(rx * n[0] + ry * n[1] + rz * n[2]) > 0.003) continue;
      if (!inClass(m.cls[v]) || (radius !== null && Math.hypot(rx, ry, rz) > radius)) continue;
      for (let k = 0; k < 3; k++) {
        const moved = q[3 * v + k] / scale - p[3 * v + k];
        shift += moved * n[k];
        centre[k] += q[3 * v + k] / scale;
      }
      count++;
    }
  });
  if (count === 0) throw new Error("no ring of vertices on the rest plane");
  shift /= count;
  for (let k = 0; k < 3; k++) centre[k] /= count;
  const o2: V3 = [o[0] + shift * n[0], o[1] + shift * n[1], o[2] + shift * n[2]];
  const u: V3 = Math.abs(n[0]) < 0.9 ? [0, n[2], -n[1]] : [-n[2], 0, n[0]];
  const ul = Math.hypot(...u);
  const uu: V3 = [u[0] / ul, u[1] / ul, u[2] / ul];
  const vv: V3 = [
    n[1] * uu[2] - n[2] * uu[1],
    n[2] * uu[0] - n[0] * uu[2],
    n[0] * uu[1] - n[1] * uu[0],
  ];
  const pts: Array<[number, number]> = [];
  const reach = (radius ?? 2) * 1.6;
  rest.forEach((m, mi) => {
    const q = fitted[mi];
    const nv = q.length / 3;
    const d = new Float64Array(nv);
    for (let v = 0; v < nv; v++)
      d[v] =
        (q[3 * v] / scale - o2[0]) * n[0] +
        (q[3 * v + 1] / scale - o2[1]) * n[1] +
        (q[3 * v + 2] / scale - o2[2]) * n[2];
    const idx = m.index;
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t];
      const b = idx[t + 1];
      const c = idx[t + 2];
      const pos = (d[a] >= 0 ? 1 : 0) + (d[b] >= 0 ? 1 : 0) + (d[c] >= 0 ? 1 : 0);
      if (pos === 0 || pos === 3) continue;
      if (!inClass(m.cls[a]) || !inClass(m.cls[b]) || !inClass(m.cls[c])) continue;
      for (const [i, j] of [
        [a, b],
        [b, c],
        [c, a],
      ]) {
        if (d[i] >= 0 === d[j] >= 0) continue;
        const f = d[i] / (d[i] - d[j]);
        const x: V3 = [0, 0, 0];
        for (let k = 0; k < 3; k++)
          x[k] = (q[3 * i + k] + f * (q[3 * j + k] - q[3 * i + k])) / scale;
        if (Math.hypot(x[0] - centre[0], x[1] - centre[1], x[2] - centre[2]) > reach) continue;
        const r: V3 = [x[0] - o2[0], x[1] - o2[1], x[2] - o2[2]];
        pts.push([dot(r, uu), dot(r, vv)]);
      }
    }
  });
  return { cm: grahamPerimeter(pts) * scale * 100, centre };
}

const tapeAt = (rest: FitMesh[], r: FitResult, key: SiteKey) => {
  const s = rig.sites[key];
  return tapeOn(
    rest,
    r.meshes.map((m) => m.position),
    r.scale,
    s.origin,
    s.normal,
    s.classes,
    s.radius,
  ).cm;
};

/** Crown to soles, metres. */
function stature(r: FitResult): number {
  let lo = Infinity;
  let hi = -Infinity;
  for (const m of r.meshes)
    for (let i = 1; i < m.position.length; i += 3) {
      lo = Math.min(lo, m.position[i]);
      hi = Math.max(hi, m.position[i]);
    }
  return hi - lo;
}

let muscle: FitMesh[];
let skin: FitMesh[];
let fitters: { muscle: Fitter; skin: Fitter };
const fits = new Map<string, ReturnType<typeof fitBody>>();
const fitOf = (name: keyof typeof SETS) => {
  let f = fits.get(name);
  if (!f) {
    f = fitBody(rig, fitters, SETS[name]);
    fits.set(name, f);
  }
  return f;
};

beforeAll(async () => {
  muscle = await load(manifest.files.muscle);
  skin = await load(manifest.files.skin);
  fitters = { muscle: createFitter(rig, muscle), skin: createFitter(rig, skin) };
}, 120_000);

describe("the shipped body3d asset", () => {
  it("is the whole sculpt, every vertex labelled and weighted, the ten sites in place", () => {
    const verts = muscle.reduce((n, m) => n + m.position.length / 3, 0);
    const tris = muscle.reduce((n, m) => n + m.index.length / 3, 0);
    expect(verts).toBeGreaterThan(340_000);
    expect(tris).toBe(640_470);
    expect(manifest.parts.length).toBeGreaterThan(283);
    for (const p of manifest.parts) expect(p.vi && p.en && p.la && p.kind).toBeTruthy();
    expect(new Set(manifest.parts.map((p) => p.kind))).toEqual(
      new Set(["muscle", "tendon", "aponeurosis", "bone", "eye", "other"]),
    );
    for (const key of SITE_KEYS) expect(rig.sites[key]).toBeDefined();
    // The original look: every map the sculpt's materials link is beside the model.
    const images = glbJson(readFileSync(`${PUBLIC}${manifest.files.muscle}`)).images ?? [];
    expect(images).toHaveLength(28);
    for (const { uri } of images) expect(existsSync(`${PUBLIC}${uri}`)).toBe(true);
    // Every vertex has a fit class (0 trunk with head and neck, 1-4 the limbs).
    expect(Math.max(...muscle.map((m) => Math.max(...m.cls)))).toBe(4);
    // The rest model stands its own height.
    let lo = Infinity;
    let hi = -Infinity;
    for (const m of muscle)
      for (let i = 1; i < m.position.length; i += 3) {
        lo = Math.min(lo, m.position[i]);
        hi = Math.max(hi, m.position[i]);
      }
    expect(hi - lo).toBeCloseTo(rig.height, 3);
  });

  it("puts each tape where Forge's guide does", () => {
    const H = rig.height;
    const y = (k: SiteKey) => rig.sites[k].origin[1] / H;
    expect(y("chest")).toBeCloseTo(0.724, 2); // nipple line
    expect(y("waist")).toBeGreaterThan(y("hip"));
    expect(y("waist")).toBeLessThan(y("chest"));
    expect(y("neck")).toBeGreaterThan(0.82);
    expect(rig.sites.neck.normal[2]).toBeGreaterThan(0.2); // sloping down to the front
    for (const k of ["arm", "forearm", "wrist"] as const)
      expect(rig.sites[k].chain).toBe("rightArm");
    for (const k of ["thigh", "calf", "ankle"] as const)
      expect(rig.sites[k].chain).toBe("rightLeg");
    expect(y("arm")).toBeGreaterThan(y("forearm"));
    expect(y("forearm")).toBeGreaterThan(y("wrist"));
    expect(y("thigh")).toBeGreaterThan(y("calf"));
    expect(y("calf")).toBeGreaterThan(y("ankle"));
  });

  it("puts a fit back on the loaded meshes once: float positions, no dequantising transform left", async () => {
    const meshes = await loadMeshes(manifest.files.muscle);
    const fit = createFitter(rig, meshes.map(fitMeshOf)).fit(
      172,
      Object.fromEntries(SITE_KEYS.map((k) => [k, 30])) as Record<SiteKey, number>,
    );
    meshes.forEach((m, i) => {
      setFitted(m, fit.meshes[i]);
    });
    let lo = Infinity;
    let hi = -Infinity;
    for (const m of meshes) {
      m.updateMatrixWorld(true);
      expect(m.matrixWorld.elements).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
      expect(m.geometry.getAttribute("position").array).toBeInstanceOf(Float32Array);
      const box = m.geometry.boundingBox;
      if (!box) throw new Error("no bounding box");
      lo = Math.min(lo, box.min.y);
      hi = Math.max(hi, box.max.y);
    }
    expect(Math.abs((hi - lo) * 100 - 172)).toBeLessThan(0.5);
    expect(lo).toBeCloseTo(0, 4);
  }, 120_000);
});

describe.each(Object.keys(SETS) as Array<keyof typeof SETS>)("the %s body", (name) => {
  it("stands the profile height and reads every given girth on the skin, ±0.3 cm", () => {
    const { targets, skin: s } = fitOf(name);
    const numbers = SETS[name];
    if (!s) throw new Error("no skin fit");
    expect(Math.abs(stature(s) * 100 - numbers.heightCm)).toBeLessThan(0.5);
    const rows: string[] = [];
    for (const site of TAPE_SITES) {
      const tape = tapeAt(skin, s, site);
      rows.push(`${site} ${numbers.girths[site]} → ${tape.toFixed(2)}`);
      expect(targets[site].source).toBe("tape");
      expect(targets[site].skinCm).toBe(numbers.girths[site]);
      expect(Math.abs(tape - (numbers.girths[site] ?? 0))).toBeLessThan(0.3);
    }
    // The left limbs: the right tape times the InBody left/right volume ratio.
    for (const site of ["arm", "forearm", "wrist", "thigh", "calf", "ankle"] as const) {
      const key = `${site}L` as SiteKey;
      expect(Math.abs(tapeAt(skin, s, key) - targets[key].skinCm)).toBeLessThan(0.3);
    }
    console.info(`[body3d fit] ${name} skin: ${rows.join(", ")}`);
  }, 120_000);

  it("sizes the muscles to the girth minus 2π × the InBody fat, ±0.3 cm, at the same height", () => {
    const { targets, muscle: m } = fitOf(name);
    const numbers = SETS[name];
    expect(Math.abs(stature(m) * 100 - numbers.heightCm)).toBeLessThan(0.5);
    const rows: string[] = [];
    for (const key of SITE_KEYS) {
      const t = targets[key];
      expect(t.muscleCm).toBeCloseTo(t.skinCm - 2 * Math.PI * t.fatCm, 6);
      expect(t.fatCm).toBeGreaterThan(0.1);
      const tape = tapeAt(muscle, m, key);
      rows.push(`${key} ${t.muscleCm.toFixed(2)} → ${tape.toFixed(2)}`);
      expect(Math.abs(tape - t.muscleCm)).toBeLessThan(0.3);
    }
    console.info(`[body3d fit] ${name} muscle: ${rows.join(", ")}`);
  }, 120_000);

  it("moves no vertex apart from its neighbours: no tear, no kink, layers stay together", () => {
    const { muscle: m, skin: s } = fitOf(name);
    if (!s) throw new Error("no skin fit");
    for (const [rest, fitted] of [
      [muscle, m],
      [skin, s],
    ] as const) {
      // Per edge: how much more one end moved than the other, against the edge's length. A tear
      // or a fold shows as 1 or more (the edge flips or opens); a uniform scale s gives |s − 1|.
      const grads: number[] = [];
      rest.forEach((mesh, mi) => {
        const p = mesh.position;
        const q = fitted.meshes[mi].position;
        const k = fitted.scale;
        for (let t = 0; t < mesh.index.length; t += 3) {
          for (let e = 0; e < 3; e++) {
            const a = mesh.index[t + e];
            const b = mesh.index[t + ((e + 1) % 3)];
            if (a > b) continue;
            let l0 = 0;
            let dd = 0;
            for (let c = 0; c < 3; c++) {
              l0 += (p[3 * a + c] - p[3 * b + c]) ** 2;
              dd += (q[3 * a + c] / k - p[3 * a + c] - (q[3 * b + c] / k - p[3 * b + c])) ** 2;
            }
            // Edges under 0.2 mm are below the packed positions' resolution.
            if (l0 > 4e-8) grads.push(Math.sqrt(dd / l0));
          }
        }
      });
      grads.sort((x, y) => x - y);
      const at = (f: number) => grads[Math.floor(f * (grads.length - 1))];
      expect(at(1)).toBeLessThan(1);
      // The pinned shoulder ring is where the steepest shear now is (under 0.6 unpinned, below).
      expect(at(0.999)).toBeLessThan(0.68);
      console.info(
        `[body3d fit] ${name} edge gradient p99.9 ${at(0.999).toFixed(3)} max ${at(1).toFixed(3)}`,
      );
    }
    // Touching shells move together: vertices of different parts within 2 mm at rest (trunk and
    // limb, or the same limb) end up within 3 mm of where their neighbour's move would put them.
    const cell = 0.002;
    const grid = new Map<string, number[]>();
    const flat = muscle.flatMap((mesh, mi) =>
      Array.from({ length: mesh.cls.length }, (_, v) => [mi, v]),
    );
    const pos = (mi: number, v: number) => muscle[mi].position.subarray(3 * v, 3 * v + 3);
    flat.forEach(([mi, v], i) => {
      if (i % 3) return; // a third of the vertices is plenty
      const p = pos(mi, v);
      const key = `${Math.floor(p[0] / cell)},${Math.floor(p[1] / cell)},${Math.floor(p[2] / cell)}`;
      const list = grid.get(key);
      if (list) list.push(i);
      else grid.set(key, [i]);
    });
    let worst = 0;
    for (const list of grid.values()) {
      for (let x = 0; x < list.length; x++) {
        for (let y = x + 1; y < list.length; y++) {
          const [ma, va] = flat[list[x]];
          const [mb, vb] = flat[list[y]];
          const ca = muscle[ma].cls[va];
          const cb = muscle[mb].cls[vb];
          if (ca !== cb && ca !== 0 && cb !== 0) continue; // two limbs (the inner thighs) may press
          const da = [0, 1, 2].map(
            (k) => m.meshes[ma].position[3 * va + k] / m.scale - pos(ma, va)[k],
          );
          const db = [0, 1, 2].map(
            (k) => m.meshes[mb].position[3 * vb + k] / m.scale - pos(mb, vb)[k],
          );
          worst = Math.max(worst, Math.hypot(da[0] - db[0], da[1] - db[1], da[2] - db[2]));
        }
      }
    }
    expect(worst * 100).toBeLessThan(0.3);
    console.info(`[body3d fit] ${name} worst touching-layer split ${(worst * 1000).toFixed(2)} mm`);
  }, 120_000);

  it("keeps the muscles inside the skin shell", () => {
    const { muscle: m, skin: s } = fitOf(name);
    if (!s) throw new Error("no skin fit");
    // Skin vertices on a 1 cm grid, each with its area-weighted normal.
    const q = s.meshes[0].position;
    const idx = skin[0].index;
    const nrm = new Float32Array(q.length);
    for (let t = 0; t < idx.length; t += 3) {
      const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
      const e1 = [0, 1, 2].map((k) => q[3 * b + k] - q[3 * a + k]);
      const e2 = [0, 1, 2].map((k) => q[3 * c + k] - q[3 * a + k]);
      const n = [
        e1[1] * e2[2] - e1[2] * e2[1],
        e1[2] * e2[0] - e1[0] * e2[2],
        e1[0] * e2[1] - e1[1] * e2[0],
      ];
      for (const v of [a, b, c]) for (let k = 0; k < 3; k++) nrm[3 * v + k] += n[k];
    }
    const cell = 0.01;
    const key = (x: number, y: number, z: number) =>
      `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
    const grid = new Map<string, number[]>();
    for (let v = 0; v < q.length / 3; v++) {
      const k = key(q[3 * v], q[3 * v + 1], q[3 * v + 2]);
      const list = grid.get(k);
      if (list) list.push(v);
      else grid.set(k, [v]);
    }
    let outside = 0;
    let count = 0;
    for (const mesh of m.meshes) {
      const p = mesh.position;
      for (let v = 0; v < p.length / 3; v += 4) {
        const [x, y, z] = [p[3 * v], p[3 * v + 1], p[3 * v + 2]];
        let best = -1;
        let bd = Infinity;
        for (let i = -1; i <= 1; i++)
          for (let j = -1; j <= 1; j++)
            for (let k = -1; k <= 1; k++)
              for (const w of grid.get(key(x + i * cell, y + j * cell, z + k * cell)) ?? []) {
                const d = (q[3 * w] - x) ** 2 + (q[3 * w + 1] - y) ** 2 + (q[3 * w + 2] - z) ** 2;
                if (d < bd) [bd, best] = [d, w];
              }
        count++;
        if (best < 0) continue; // more than a centimetre from any skin vertex: deep inside
        const n = [nrm[3 * best], nrm[3 * best + 1], nrm[3 * best + 2]];
        const along =
          ((x - q[3 * best]) * n[0] + (y - q[3 * best + 1]) * n[1] + (z - q[3 * best + 2]) * n[2]) /
          (Math.hypot(...n) || 1);
        if (along > 0.002) outside++;
      }
    }
    // Under 1 % of the muscle surface more than 2 mm out through the shell.
    expect(outside / count).toBeLessThan(0.01);
    console.info(
      `[body3d fit] ${name} muscle >2 mm outside the shell: ${((100 * outside) / count).toFixed(2)} %`,
    );
  }, 120_000);

  it("runs smoothly between the sites: the skin's girth ratio never steps along a limb or the trunk", () => {
    const { skin: s } = fitOf(name);
    if (!s) throw new Error("no skin fit");
    const steps: Record<string, number> = {};
    for (const [chain, cls, y0, y1] of [
      ["rightArm", [2], rig.sites.wrist.origin[1] + 0.02, rig.sites.arm.origin[1] + 0.06],
      ["rightLeg", [4], rig.sites.ankle.origin[1], rig.sites.thigh.origin[1] + 0.08],
      ["trunk", [0, 3, 4], rig.sites.hip.origin[1], rig.sites.chest.origin[1] + 0.08],
    ] as const) {
      const c = rig.chains[chain];
      const at = (y: number): V3 => {
        const i = Math.round(y / 0.01);
        return [c.x[i], y, c.z[i]];
      };
      const ratios: number[] = [];
      for (let y = y0; y <= y1; y += 0.01) {
        const a = at(y + 0.02);
        const b = at(y - 0.02);
        const d: V3 = chain === "trunk" ? [0, 1, 0] : [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
        const l = Math.hypot(...d);
        const n: V3 = [d[0] / l, d[1] / l, d[2] / l];
        const restCm = tapeOn(
          skin,
          skin.map((m) => m.position),
          1,
          at(y),
          n,
          [...cls],
          0.25,
        ).cm;
        const fitCm = tapeOn(
          skin,
          s.meshes.map((m) => m.position),
          s.scale,
          at(y),
          n,
          [...cls],
          0.25,
        ).cm;
        ratios.push(fitCm / (restCm * s.scale));
      }
      // The ratio may run steeply where a site undoes the sculpt's own flare (the wrist), but it
      // never steps (≤ 8 % per cm) and never kinks (its slope changes ≤ 4 % per cm per cm).
      let step = 0;
      let kink = 0;
      for (let i = 1; i < ratios.length; i++) {
        step = Math.max(step, Math.abs(ratios[i] - ratios[i - 1]));
        if (i > 1) kink = Math.max(kink, Math.abs(ratios[i] - 2 * ratios[i - 1] + ratios[i - 2]));
      }
      steps[chain] = Math.round(step * 1000) / 1000;
      steps[`${chain} kink`] = Math.round(kink * 1000) / 1000;
      expect(step).toBeLessThan(0.08);
      expect(kink).toBeLessThan(0.04);
    }
    console.info(`[body3d fit] ${name} girth-ratio step and kink per cm ${JSON.stringify(steps)}`);
  }, 120_000);
});

/** Each muscle vertex's part code, per mesh, from the _part attribute. */
let codes: string[][];
beforeAll(async () => {
  const meshes = await loadMeshes(manifest.files.muscle);
  const byId = new Map(manifest.parts.map((p) => [p.id, p.code]));
  codes = meshes.map((m) => {
    const a = m.geometry.getAttribute("_part");
    return Array.from({ length: a.count }, (_, v) => byId.get(a.getX(v)) ?? "");
  });
}, 120_000);

/** Ray parity on the fitted shell, three rays per sampled deltoid point: two odd counts means inside. */
function deltoidOutside(m: FitResult, s: FitResult) {
  const tris: number[] = [];
  s.meshes.forEach((mesh, mi) => {
    const q = mesh.position;
    for (const i of skin[mi].index) tris.push(q[3 * i], q[3 * i + 1], q[3 * i + 2]);
  });
  // Crossings of the ray from o along axis a (0 x, 2 z) and sign d: odd means inside.
  const crossings = (o: V3, a: 0 | 2, d: 1 | -1) => {
    const b = a === 0 ? 2 : 0; // the other horizontal axis
    let n = 0;
    for (let t = 0; t < tris.length; t += 9) {
      const P = [0, 3, 6].map((i) => [tris[t + i], tris[t + i + 1], tris[t + i + 2]]);
      // The triangle's (y, b) projection must hold (o.y, o.b); then where it lies along a.
      const [p0, p1, p2] = P;
      const e = (u: number[], v: number[]) =>
        (v[1] - u[1]) * (o[b] - u[b]) - (v[b] - u[b]) * (o[1] - u[1]);
      const w0 = e(p1, p2);
      const w1 = e(p2, p0);
      const w2 = e(p0, p1);
      if (!((w0 >= 0 && w1 >= 0 && w2 >= 0) || (w0 <= 0 && w1 <= 0 && w2 <= 0))) continue;
      const sum = w0 + w1 + w2;
      if (sum === 0) continue;
      const at = (w0 * p0[a] + w1 * p1[a] + w2 * p2[a]) / sum;
      if ((at - o[a]) * d > 0) n++;
    }
    return n;
  };
  let outside = 0;
  let sampled = 0;
  m.meshes.forEach((mesh, mi) => {
    codes[mi].forEach((c, v) => {
      if (c !== "DE" || v % 10) return;
      const o: V3 = [mesh.position[3 * v], mesh.position[3 * v + 1], mesh.position[3 * v + 2]];
      sampled++;
      const odd = [crossings(o, 0, 1), crossings(o, 0, -1), crossings(o, 2, -1)].filter(
        (n) => n % 2 === 1,
      ).length;
      if (odd < 2) outside++;
    });
  });
  return { outside, sampled };
}

/** The rest muscle points of a part code (and side: the person's left is +x), model frame. */
const pointsOf = (code: string, side?: "L" | "R") => {
  const out: V3[] = [];
  muscle.forEach((mesh, mi) => {
    codes[mi].forEach((c, v) => {
      const x = mesh.position[3 * v];
      if (c === code && (!side || (side === "L" ? x > 0 : x < 0)))
        out.push([x, mesh.position[3 * v + 1], mesh.position[3 * v + 2]]);
    });
  });
  return out;
};

it("puts the neck tape just under the Adam's apple and the wrist tape at the styloid tips", () => {
  const k = rig.height / 1.75;
  // The prominence: the sculpt has no thyroid cartilage, so the front-most point of the sternohyoid
  // (the strap muscle on it) under the hyoid stands in.
  const hyoidLow = Math.min(...pointsOf("Hyoid").map((p) => p[1]));
  const strap = pointsOf("SH").filter((p) => p[1] < hyoidLow);
  const prominence = strap.reduce((a, b) => (b[2] > a[2] ? b : a));
  // Where the neck tape's plane crosses the front midline: the skin's front there (rest).
  const neck = rig.sites.neck;
  const front = (y: number) => {
    let z = -Infinity;
    skin.forEach((mesh) => {
      const p = mesh.position;
      for (let v = 0; v < p.length / 3; v++)
        if (Math.abs(p[3 * v]) < 0.01 && Math.abs(p[3 * v + 1] - y) < 0.003)
          z = Math.max(z, p[3 * v + 2]);
    });
    return z;
  };
  let y = neck.origin[1];
  for (let i = 0; i < 4; i++)
    y =
      neck.origin[1] -
      ((front(y) - neck.origin[2]) * neck.normal[2] - neck.origin[0] * neck.normal[0]) /
        neck.normal[1];
  const under = (prominence[1] - y) / k;
  console.info(
    `[body3d fit] neck tape's front ${(under * 100).toFixed(2)} cm under the prominence`,
  );
  expect(under).toBeGreaterThan(0.005);
  expect(under).toBeLessThan(0.015);
  // The wrist's plane through the mean of the radius and ulna tips (along the forearm), ±3 mm.
  for (const [key, side] of [
    ["wrist", "R"],
    ["wristL", "L"],
  ] as const) {
    const w = rig.sites[key];
    const tip = (code: string) =>
      pointsOf(code, side).reduce((a, b) => (dot(b, w.normal) < dot(a, w.normal) ? b : a));
    const [r, u] = [tip("Radius"), tip("Ulna")];
    const mean: V3 = [(r[0] + u[0]) / 2, (r[1] + u[1]) / 2, (r[2] + u[2]) / 2];
    const off = dot(mean, w.normal) - dot(w.origin as V3, w.normal);
    expect(Math.abs(off)).toBeLessThan(0.003);
  }
});

describe.each(["owner", "slim", "big"] as const)("the %s body's proportions", (name) => {
  it("keeps every deltoid point inside the shell (ray parity, three rays each)", () => {
    const { muscle: m, skin: s } = fitOf(name);
    if (!s) throw new Error("no skin fit");
    const { outside, sampled } = deltoidOutside(m, s);
    console.info(`[body3d fit] ${name} deltoid points outside the shell: ${outside} of ${sampled}`);
    expect(sampled).toBeGreaterThan(500);
    expect(outside).toBe(0);
  }, 120_000);

  it("keeps the forearm at least as thick as the wrist's tape all the way up from it", () => {
    const { targets, skin: s } = fitOf(name);
    if (!s) throw new Error("no skin fit");
    const w = rig.sites.wrist;
    const c = rig.chains.rightArm;
    let min = Infinity;
    for (let d = 0.005; d <= 0.07; d += 0.005) {
      const y = w.origin[1] + d;
      const i = Math.round(y / 0.01);
      const o: V3 = [c.x[i], y, c.z[i]];
      min = Math.min(
        min,
        tapeOn(
          skin,
          s.meshes.map((m) => m.position),
          s.scale,
          o,
          w.normal,
          w.classes,
          0.1,
        ).cm,
      );
    }
    console.info(
      `[body3d fit] ${name} slimmest skin 7 cm above the wrist ${min.toFixed(2)} (tape ${targets.wrist.skinCm})`,
    );
    expect(min).toBeGreaterThan(targets.wrist.skinCm - 0.3);
  }, 120_000);

  it("keeps a man's shoulder breadth and his chest ahead of his belly", () => {
    const { muscle: m, skin: s } = fitOf(name);
    if (!s) throw new Error("no skin fit");
    // Biacromial: the scapulae's width (acromion to acromion).
    let lo = Infinity;
    let hi = -Infinity;
    m.meshes.forEach((mesh, mi) => {
      codes[mi].forEach((code, v) => {
        if (code !== "Scapula") return;
        lo = Math.min(lo, mesh.position[3 * v]);
        hi = Math.max(hi, mesh.position[3 * v]);
      });
    });
    const ratio = (hi - lo) / (SETS[name].heightCm / 100);
    // The skin's front at the chest tape and over the belly (hip to just above the waist).
    const front = (y0: number, y1: number) => {
      let z = -Infinity;
      const q = s.meshes[0].position;
      for (let v = 0; v < q.length / 3; v++) {
        const y = q[3 * v + 1] / s.scale;
        if (y >= y0 && y <= y1 && skin[0].cls[v] === 0) z = Math.max(z, q[3 * v + 2]);
      }
      return z * 100;
    };
    const chest = front(rig.sites.chest.origin[1] - 0.01, rig.sites.chest.origin[1] + 0.01);
    const belly = front(rig.sites.hip.origin[1], rig.sites.waist.origin[1] + 0.03);
    console.info(
      `[body3d fit] ${name} biacromial ${((hi - lo) * 100).toFixed(1)} cm = ${ratio.toFixed(3)} H, chest front ${chest.toFixed(1)}, belly front ${belly.toFixed(1)}`,
    );
    // A real man is about 0.21 at the bone; the girdle gives this up to narrow the sculpt's bulky deltoids.
    expect(ratio).toBeGreaterThan(0.18);
    // Under 15 % fat (the owner, the slim body) the belly is not more than 1 cm proud of the chest.
    if (name !== "big") expect(belly - chest).toBeLessThan(1);
  }, 120_000);

  it("squeezes no shoulder or hand edge more than the tape asks", () => {
    const { muscle: m, skin: s, targets } = fitOf(name);
    if (!s) throw new Error("no skin fit");
    const squeezed = (rest: FitMesh[], fit: FitResult, y0: number, y1: number, only?: string[]) =>
      squeezedEdges(rest, fit, y0, y1, only);
    const cap = [squeezed(muscle, m, 1.35, 1.5), squeezed(skin, s, 1.35, 1.5)];
    // The hand bones: the wrist's own scale is the tape's demand (a 15 cm wrist on a sculpt of 20).
    const wristScale = targets.wrist.muscleCm / (fitters.muscle.restCm.wrist * m.scale);
    const hand = squeezed(muscle, m, 0, 2, ["HandB"]);
    console.info(
      `[body3d fit] ${name} shoulder cap edges >20 % shorter: muscle ${(cap[0].share * 100).toFixed(2)} %, skin ${(cap[1].share * 100).toFixed(2)} %, >30 %: ${cap[0].past30} and ${cap[1].past30}; hand bones worst ${hand.worst.toFixed(3)} against the wrist's scale ${wristScale.toFixed(3)}`,
    );
    // The ring asks the shoulders for about a fifth off a sculpt this broad, so a lean body has
    // that many edges past 20 %; what must not happen is a strip squeezed far past its neighbours
    // (the old fit, holding the chest's scale up to the shoulders, on a body with no ring asked:
    // over a thousand past 30 %, see the unpinned test).
    for (const c of cap) {
      expect(c.share).toBeLessThan(0.14);
      expect(c.past30 / c.n).toBeLessThan(0.03);
      expect(c.worst).toBeGreaterThan(0.55);
    }
    // The hand bones go as thin as the wrist's tape demands and only a little thinner.
    expect(hand.worst).toBeGreaterThan(Math.min(wristScale, 1) - 0.06);
  }, 120_000);
});

/** The edges in [y0, y1] (rest) against the height scale: how many are how much shorter. */
function squeezedEdges(rest: FitMesh[], fit: FitResult, y0: number, y1: number, only?: string[]) {
  let n = 0;
  let bad = 0;
  let worse = 0;
  let worst = 1;
  rest.forEach((mesh, mi) => {
    const p = mesh.position;
    const q = fit.meshes[mi].position;
    for (let t = 0; t < mesh.index.length; t += 3)
      for (let e = 0; e < 3; e++) {
        const a = mesh.index[t + e];
        const b = mesh.index[t + ((e + 1) % 3)];
        if (a > b || p[3 * a + 1] < y0 || p[3 * a + 1] > y1) continue;
        if (only && !only.includes(codes[mi][a])) continue;
        const l0 = Math.hypot(
          p[3 * a] - p[3 * b],
          p[3 * a + 1] - p[3 * b + 1],
          p[3 * a + 2] - p[3 * b + 2],
        );
        if (l0 < 1e-3) continue;
        const l1 =
          Math.hypot(
            q[3 * a] - q[3 * b],
            q[3 * a + 1] - q[3 * b + 1],
            q[3 * a + 2] - q[3 * b + 2],
          ) / fit.scale;
        n++;
        worst = Math.min(worst, l1 / l0);
        if (l1 / l0 < 0.8) bad++;
        if (l1 / l0 < 0.7) worse++;
      }
  });
  return { n, share: bad / Math.max(n, 1), past30: worse, worst };
}

describe("the shoulder ring", () => {
  /** This file's tape round a level: the whole section, trunk and both upper arms. */
  const hullAt = (rest: FitMesh[], fit: FitResult, y: number) =>
    tapeOn(
      rest,
      fit.meshes.map((m) => m.position),
      fit.scale,
      [0, y, 0],
      [0, 1, 0],
      [0, 1, 2],
      null,
    ).cm;
  /** The ring: the largest hull over the deltoid's height, as the fit reads it. */
  const ringAt = (rest: FitMesh[], fit: FitResult) =>
    Math.max(...shoulderLevels(rig).map((y) => hullAt(rest, fit, y)));
  const withGirths = (n: BodyNumbers, g: BodyNumbers["girths"]): BodyNumbers => ({
    ...n,
    girths: { ...n.girths, ...g },
  });
  /** The sites hold their ±0.3 cm on this file's tape, both layers. */
  const sitesHold = (fit: ReturnType<typeof fitBody>) => {
    if (!fit.skin) throw new Error("no skin fit");
    for (const key of SITE_KEYS) {
      expect(Math.abs(tapeAt(skin, fit.skin, key) - fit.targets[key].skinCm)).toBeLessThan(0.3);
      expect(Math.abs(tapeAt(muscle, fit.muscle, key) - fit.targets[key].muscleCm)).toBeLessThan(
        0.3,
      );
    }
  };
  /** The muscle and skin read their ring within ±0.5 cm, one inside the other. */
  /** The girdle at its cap: narrower than unmoved, still short of the estimate. */
  const ringCapped = (fit: ReturnType<typeof fitBody>, unmovedCm: number) => {
    if (!fit.skin || !fit.shoulder) throw new Error("no ring");
    expect(fit.muscle.skeleton.girdle).toBeCloseTo(0.025, 6);
    expect(ringAt(skin, fit.skin)).toBeGreaterThan(fit.shoulder.skinCm);
    expect(ringAt(skin, fit.skin)).toBeLessThan(unmovedCm - 5);
  };
  const ringHolds = (fit: ReturnType<typeof fitBody>, skinCm: number) => {
    if (!fit.skin || !fit.shoulder) throw new Error("no ring");
    const onSkin = ringAt(skin, fit.skin);
    const onMuscle = ringAt(muscle, fit.muscle);
    console.info(
      `[body3d fit] ring: target ${skinCm.toFixed(2)}, skin ${onSkin.toFixed(2)}, muscle ${onMuscle.toFixed(2)}, girdle ${(fit.muscle.skeleton.girdle * 100).toFixed(2)} cm`,
    );
    expect(Math.abs(onSkin - skinCm)).toBeLessThan(0.5);
    expect(Math.abs((fit.skin.shoulder?.cm ?? 0) - skinCm)).toBeLessThan(0.5);
    expect(onMuscle).toBeLessThan(onSkin);
    // One skeleton for both layers.
    expect(fit.skin.skeleton.girdle).toBe(fit.muscle.skeleton.girdle);
  };
  /** The hull at each centimetre around the ring, fitted over rest, as the smoothness test reads it. */
  const smooth = (fit: FitResult, rest: FitMesh[]) => {
    const y0 = rig.sites.chest.origin[1] + 0.01;
    const ratios: number[] = [];
    const rests = rest.map((m) => ({ position: m.position }));
    for (let y = y0; y <= rig.joints.rightArm.y_root + 0.04; y += 0.01) {
      const restCm = hullAt(rest, { ...fit, meshes: rests as never, scale: 1 }, y);
      ratios.push(hullAt(rest, fit, y) / (restCm * fit.scale));
    }
    let step = 0;
    let kink = 0;
    for (let i = 1; i < ratios.length; i++) {
      step = Math.max(step, Math.abs(ratios[i] - ratios[i - 1]));
      if (i > 1) kink = Math.max(kink, Math.abs(ratios[i] - 2 * ratios[i - 1] + ratios[i - 2]));
    }
    return { step, kink };
  };

  it("moves toward the chest × 1.186 estimate on the owner, the other tapes as they were", () => {
    const fit = fitOf("owner");
    expect(fit.shoulder?.source).toBe("estimate");
    expect(fit.shoulder?.skinCm).toBeCloseTo(82 * 1.186, 6);
    ringCapped(fit, 109.52);
    sitesHold(fit);
  }, 120_000);

  it("reads a measured 104 cm on the owner, smooth, the deltoids inside the skin", () => {
    const fit = fitBody(rig, fitters, withGirths(OWNER, { shoulder: 104 }));
    if (!fit.skin) throw new Error("no skin fit");
    expect(fit.shoulder?.source).toBe("tape");
    ringHolds(fit, 104);
    sitesHold(fit);
    expect(deltoidOutside(fit.muscle, fit.skin).outside).toBe(0);
    for (const [rest, layer] of [
      [skin, fit.skin],
      [muscle, fit.muscle],
    ] as const) {
      const { step, kink } = smooth(layer, rest);
      expect(step).toBeLessThan(0.08);
      expect(kink).toBeLessThan(0.04);
    }
  }, 120_000);

  it("puts the ring at the deltoids' widest: no dent, no level over the target there", () => {
    const { muscle: m, skin: s, shoulder } = fitOf("owner");
    if (!s || !shoulder) throw new Error("no ring");
    const y0 = rig.joints.rightArm.y_root - 0.11;
    const rows: string[] = [];
    let peak = { y: 0, x: 0 };
    const profile: number[] = [];
    for (let y = y0; y <= rig.joints.rightArm.y_root + 0.03; y += 0.01) {
      let x = 0;
      m.meshes.forEach((mesh, mi) => {
        codes[mi].forEach((c, v) => {
          if (c === "DE" && Math.abs(muscle[mi].position[3 * v + 1] - y) < 0.005)
            x = Math.max(x, Math.abs(mesh.position[3 * v]));
        });
      });
      profile.push(x);
      if (x > peak.x) peak = { y, x };
      const hull = hullAt(skin, s, y);
      rows.push(`${y.toFixed(2)} ${(x * 100).toFixed(1)} ${hull.toFixed(1)}`);
      // From the arm tape's end to the acromions, every level a tape could take.
      expect(hull).toBeLessThan(ringAt(skin, s) + (y < y0 + 0.04 ? 7 : 0.5));
    }
    console.info(`[body3d fit] the owner's level, deltoid half-width, hull: ${rows.join(", ")}`);
    // From the ring up the deltoid never narrows and widens again (a waist at the pinned plane).
    const from = Math.round((shoulderLevels(rig)[0] - y0) / 0.01);
    // Nor bulges again under it: the arm's own band carries the narrowing down past the deltoid.
    expect(Math.max(...profile.slice(0, from))).toBeLessThan(profile[from] + 0.002);
    const top = profile.indexOf(peak.x);
    for (let i = from + 1; i <= top; i++)
      expect(profile[i]).toBeGreaterThan(profile[i - 1] - 0.001);
    expect(Math.abs(hullAt(skin, s, peak.y) - ringAt(skin, s))).toBeLessThan(2.5);
  }, 120_000);

  it("stops the girdle where it still looks like a body: a smaller tape reads over, nothing folds", () => {
    const fit = fitBody(rig, fitters, withGirths(OWNER, { shoulder: 95 }));
    if (!fit.skin) throw new Error("no skin fit");
    const onSkin = ringAt(skin, fit.skin);
    console.info(
      `[body3d fit] a 95 cm tape reads ${onSkin.toFixed(2)}, girdle ${(fit.muscle.skeleton.girdle * 100).toFixed(2)} cm`,
    );
    expect(fit.muscle.skeleton.girdle).toBeCloseTo(0.025, 6);
    expect(onSkin).toBeGreaterThan(95);
    expect(onSkin).toBeLessThan(104.5);
    sitesHold(fit);
    expect(deltoidOutside(fit.muscle, fit.skin).outside).toBe(0);
    for (const [rest, layer] of [
      [skin, fit.skin],
      [muscle, fit.muscle],
    ] as const) {
      let worst = 0;
      rest.forEach((mesh, mi) => {
        const p = mesh.position;
        const q = layer.meshes[mi].position;
        for (let t = 0; t < mesh.index.length; t += 3)
          for (let e = 0; e < 3; e++) {
            const a = mesh.index[t + e];
            const b = mesh.index[t + ((e + 1) % 3)];
            let l0 = 0;
            let dd = 0;
            for (let c = 0; c < 3; c++) {
              l0 += (p[3 * a + c] - p[3 * b + c]) ** 2;
              dd +=
                (q[3 * a + c] / layer.scale -
                  p[3 * a + c] -
                  (q[3 * b + c] / layer.scale - p[3 * b + c])) **
                2;
            }
            if (l0 > 4e-8) worst = Math.max(worst, Math.sqrt(dd / l0));
          }
      });
      expect(worst).toBeLessThan(1);
    }
  }, 120_000);

  it("moves the girdle as one: the deltoid keeps its shape", () => {
    const moved = fitBody(rig, fitters, withGirths(OWNER, { shoulder: 95 }));
    const free = fitters.muscle.fit(
      172,
      Object.fromEntries(SITE_KEYS.map((k) => [k, moved.targets[k].muscleCm])) as Record<
        SiteKey,
        number
      >,
    );
    expect(free.skeleton.girdle).toBe(0);
    // Each side's deltoid against its unmoved self: as wide and as deep, the whole of it moved in.
    for (const sign of [1, -1]) {
      // From the belly out: what lies inward of it, on the clavicle and the scapular spine, is on the ramp.
      const spread = (fit: FitResult, axis: 0 | 2, from = 0.17) => {
        let lo = Infinity;
        let hi = -Infinity;
        let sum = 0;
        let n = 0;
        fit.meshes.forEach((mesh, mi) => {
          codes[mi].forEach((c, v) => {
            if (c !== "DE" || muscle[mi].position[3 * v] * sign < from) return;
            const x = mesh.position[3 * v + axis] / fit.scale;
            lo = Math.min(lo, x);
            hi = Math.max(hi, x);
            sum += x;
            n++;
          });
        });
        return { width: hi - lo, mean: sum / n };
      };
      const [a, b] = [spread(moved.muscle, 0), spread(free, 0)];
      console.info(
        `[body3d fit] deltoid ${sign} width ${(a.width * 100).toFixed(2)} against ${(b.width * 100).toFixed(2)} cm, moved ${((b.mean - a.mean) * sign * 100).toFixed(2)} cm`,
      );
      expect(a.width / b.width).toBeGreaterThan(0.95);
      expect((b.mean - a.mean) * sign).toBeGreaterThan(0.6 * moved.muscle.skeleton.girdle);
      expect(spread(moved.muscle, 2).width).toBeCloseTo(spread(free, 2).width, 2);
    }
    // Edges of the deltoid squeezed past a fifth, beyond what the arm's own tape does to them: those
    // on the ramp, at its origin on the clavicle and the scapular spine.
    const squeezed = squeezedEdges(muscle, moved.muscle, 1.2, 1.5, ["DE"]);
    const own = squeezedEdges(muscle, free, 1.2, 1.5, ["DE"]);
    console.info(
      `[body3d fit] deltoid edges >20 % shorter ${(squeezed.share * 100).toFixed(2)} % against ${(own.share * 100).toFixed(2)} %, worst ${squeezed.worst.toFixed(3)} against ${own.worst.toFixed(3)}`,
    );
    expect(squeezed.share - own.share).toBeLessThan(0.06);
    expect(squeezed.worst).toBeGreaterThan(own.worst - 0.1);
  }, 120_000);

  it("turns the normals with the girdle's move", () => {
    const { skin: s } = fitBody(rig, fitters, withGirths(OWNER, { shoulder: 95 }));
    if (!s) throw new Error("no skin fit");
    const y = shoulderLevels(rig)[1] * s.scale;
    const q = s.meshes[0].position;
    const n = s.meshes[0].normal;
    if (!n) throw new Error("no normals");
    const idx = skin[0].index;
    let wrong = 0;
    let count = 0;
    let far = 0;
    for (let t = 0; t < idx.length; t += 3) {
      const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]];
      if (Math.abs(q[3 * a + 1] - y) > 0.04) continue;
      const e1 = [0, 1, 2].map((k) => q[3 * b + k] - q[3 * a + k]);
      const e2 = [0, 1, 2].map((k) => q[3 * c + k] - q[3 * a + k]);
      const f = [
        e1[1] * e2[2] - e1[2] * e2[1],
        e1[2] * e2[0] - e1[0] * e2[2],
        e1[0] * e2[1] - e1[1] * e2[0],
      ];
      const l = Math.hypot(f[0], f[1], f[2]);
      if (!l) continue;
      const d = (f[0] * n[3 * a] + f[1] * n[3 * a + 1] + f[2] * n[3 * a + 2]) / l;
      count++;
      if (d < 0) wrong++;
      if (d < 0.9) far++;
    }
    expect(count).toBeGreaterThan(500);
    // No worse than the shell's creases give an unpinned fit (0.38 % and 12.9 % on this asset).
    expect(wrong / count).toBeLessThan(0.005);
    expect(far / count).toBeLessThan(0.15);
  }, 120_000);

  it("widens toward the estimate too, when the chest asks for more", () => {
    const fit = fitBody(rig, fitters, withGirths(OWNER, { chest: 110 }));
    if (!fit.skin) throw new Error("no skin fit");
    const free = fitters.skin.fit(
      172,
      Object.fromEntries(SITE_KEYS.map((k) => [k, fit.targets[k].skinCm])) as Record<
        SiteKey,
        number
      >,
      { ...fit.muscle.skeleton, girdle: 0 },
    );
    expect(ringAt(skin, free)).toBeLessThan(110 * 1.186);
    ringHolds(fit, 110 * 1.186);
  }, 120_000);

  it("keeps an unusual chest from dragging the shoulders: the estimate stays in the stature's range", () => {
    const low = fitBody(rig, fitters, withGirths(OWNER, { chest: 60 }));
    const high = fitBody(rig, fitters, withGirths(OWNER, { chest: 150 }));
    expect(low.shoulder?.skinCm).toBeCloseTo(0.56 * 172, 6);
    expect(high.shoulder?.skinCm).toBeCloseTo(0.8 * 172, 6);
    for (const fit of [low, high]) {
      if (!fit.skin) throw new Error("no skin fit");
      sitesHold(fit);
      // A 60 cm chest on 172 cm already pokes a few deltoid points out unpinned (39 of 1183).
      expect(deltoidOutside(fit.muscle, fit.skin).outside).toBeLessThan(25);
      expect(squeezedEdges(muscle, fit.muscle, 1.35, 1.5).worst).toBeGreaterThan(0.45);
    }
  }, 240_000);

  it("takes the slim and big bodies' estimates without breaking them", () => {
    const slim = fitOf("slim");
    expect(slim.shoulder?.skinCm).toBeCloseTo(0.56 * 163, 6); // 76 × 1.186 is under the floor
    ringCapped(slim, 102.82);
    const big = fitOf("big");
    expect(big.shoulder?.skinCm).toBeCloseTo(114 * 1.186, 6);
    ringHolds(big, 114 * 1.186);
  }, 120_000);

  it("ignores a shoulder out of range: back to the estimate", () => {
    const t = bodyTargets(rig, OWNER);
    expect(shoulderTarget(withGirths(OWNER, { shoulder: 500 }), t)?.source).toBe("estimate");
    expect(shoulderTarget(withGirths(OWNER, { shoulder: 95 }), t)?.skinCm).toBe(95);
  });

  it("changes nothing with neither chest nor shoulder", () => {
    const girths: BodyNumbers["girths"] = { ...OWNER.girths };
    delete girths.chest;
    const numbers = { ...OWNER, girths };
    const fit = fitBody(rig, fitters, numbers);
    expect(fit.shoulder).toBeNull();
    expect(fit.muscle.shoulder).toBeNull();
    expect(fit.skin?.shoulder).toBeNull();
    // A chest from the InBody or the standard body is no tape: no estimate from it.
    expect(fit.targets.chest.source).toBe("inbody");
    expect(fitBody(rig, fitters, { heightCm: 172, sex: "male", girths: {} }).shoulder).toBeNull();
    const plain = fitters.muscle.fit(
      172,
      Object.fromEntries(SITE_KEYS.map((k) => [k, fit.targets[k].muscleCm])) as Record<
        SiteKey,
        number
      >,
    );
    fit.muscle.meshes.forEach((m, i) => {
      expect(m.position).toEqual(plain.meshes[i].position);
    });
  }, 120_000);

  it.each(Object.keys(SETS) as Array<keyof typeof SETS>)(
    "holds the %s body's unpinned fit to the old limits: no shear past 0.6, no squeezed cap",
    (name) => {
      const { targets, muscle: m } = fitOf(name);
      const pick = (f: (t: (typeof targets)[SiteKey]) => number) =>
        Object.fromEntries(SITE_KEYS.map((k) => [k, f(targets[k])])) as Record<SiteKey, number>;
      const h = SETS[name].heightCm;
      const layers = [
        [
          muscle,
          fitters.muscle.fit(
            h,
            pick((t) => t.muscleCm),
          ),
        ],
        [
          skin,
          fitters.skin.fit(
            h,
            pick((t) => t.skinCm),
            { ...m.skeleton, girdle: 0 },
          ),
        ],
      ] as const;
      for (const [rest, fit] of layers) {
        const cap = squeezedEdges(rest, fit, 1.35, 1.5);
        expect(cap.share).toBeLessThan(0.005);
        expect(cap.past30).toBe(0);
        const grads: number[] = [];
        rest.forEach((mesh, mi) => {
          const p = mesh.position;
          const q = fit.meshes[mi].position;
          for (let t = 0; t < mesh.index.length; t += 3)
            for (let e = 0; e < 3; e++) {
              const a = mesh.index[t + e];
              const b = mesh.index[t + ((e + 1) % 3)];
              if (a > b) continue;
              let l0 = 0;
              let dd = 0;
              for (let c = 0; c < 3; c++) {
                l0 += (p[3 * a + c] - p[3 * b + c]) ** 2;
                dd +=
                  (q[3 * a + c] / fit.scale -
                    p[3 * a + c] -
                    (q[3 * b + c] / fit.scale - p[3 * b + c])) **
                  2;
              }
              if (l0 > 4e-8) grads.push(Math.sqrt(dd / l0));
            }
        });
        grads.sort((x, y) => x - y);
        expect(grads[Math.floor(0.999 * (grads.length - 1))]).toBeLessThan(0.6);
      }
    },
    120_000,
  );
});

describe("missing numbers", () => {
  const volume = (lean: { kg: number; pct: number }, fat: { kg: number; pct: number }) =>
    Math.sqrt(
      (lean.kg / 1.1 + fat.kg / 0.9) /
        (lean.kg / (lean.pct / 100) / 1.1 + fat.kg / (fat.pct / 100) / 0.9),
    );

  it("takes a missing girth from the InBody segment's % of the standard body, and fits it", () => {
    const girths: Partial<Record<TapeSite, number>> = { ...OWNER.girths };
    delete girths.arm;
    delete girths.thigh;
    delete girths.chest;
    const numbers = { ...OWNER, girths };
    const neutral = bodyTargets(rig, { heightCm: 172, sex: "male", girths: {} });
    const t = bodyTargets(rig, numbers);
    const lean = OWNER.lean as SegmentReadings;
    const fat = OWNER.fat as SegmentReadings;
    for (const site of ["arm", "thigh", "chest"] as const) {
      const seg = siteSegment(site);
      expect(neutral[site].source).toBe("neutral");
      expect(t[site].source).toBe("inbody");
      expect(t[site].skinCm).toBeCloseTo(neutral[site].skinCm * volume(lean[seg], fat[seg]), 6);
    }
    expect(t.waist.source).toBe("tape");
    const fit = fitBody(rig, fitters, numbers);
    if (!fit.skin) throw new Error("no skin fit");
    for (const site of ["arm", "thigh", "chest", "waist"] as const)
      expect(Math.abs(tapeAt(skin, fit.skin, site) - t[site].skinCm)).toBeLessThan(0.3);
  }, 120_000);

  it("falls back to a neutral body of the profile height when there is neither tape nor InBody", () => {
    const a = bodyTargets(rig, { heightCm: 172, sex: "male", girths: {} });
    const b = bodyTargets(rig, { heightCm: 186, sex: "male", girths: {}, lean: null, fat: null });
    for (const key of SITE_KEYS) {
      expect(a[key].source).toBe("neutral");
      // A neutral body is the same shape at any height.
      expect(b[key].skinCm / a[key].skinCm).toBeCloseTo(186 / 172, 6);
    }
    // A girth out of Forge's range is no tape.
    const bad = bodyTargets(rig, { ...OWNER, girths: { ...OWNER.girths, chest: 500 } });
    expect(bad.chest.source).toBe("inbody");
  });

  it("reads the latest tape of each site from the body view's series", () => {
    expect(
      latestGirths({
        waist: [
          { day: "2026-10-20", cm: 74 },
          { day: "2026-11-02", cm: 73 },
        ],
        arm: [{ day: "2026-11-02", cm: 31 }],
      }),
    ).toEqual({ waist: 73, arm: 31 });
    // A shoulder log, if the data ever carries one, is read the same way.
    expect(latestGirths({ shoulder: [{ day: "2026-11-02", cm: 95 }] })).toEqual({ shoulder: 95 });
  });

  it("weights only the four limb channels, in the attribute's order", () => {
    expect(LIMBS).toEqual(["leftArm", "rightArm", "leftLeg", "rightLeg"]);
  });
});

describe("the poses", () => {
  // The fit as it stood before poses existed, every array and tape reading: a pose changes none.
  const FIT_DIGEST: Record<keyof typeof SETS, string> = {
    owner: "7b8c176525dffd599b85f1f8744f8bf55c779814408d645a8344530c565a59e0",
    slim: "d8d4764290042dbec82d87ef4067c7e23d7f29201bed425c4f2d085939e8f2be",
    big: "ceb838a7dfd1104d49f5fd7d0a65b039ab576a2c3c5017fb43f462c94b3f0c6c",
  };
  const digest = (r: ReturnType<typeof fitBody>) => {
    const h = createHash("sha256");
    for (const layer of [r.muscle, r.skin as FitResult]) {
      for (const m of layer.meshes)
        for (const a of [m.position, m.normal, m.tangent])
          if (a) h.update(Buffer.from(a.buffer, a.byteOffset, a.byteLength));
      for (const k of SITE_KEYS) {
        const ring = layer.sites[k].ring;
        h.update(String(layer.sites[k].cm));
        h.update(Buffer.from(ring.buffer, ring.byteOffset, ring.byteLength));
      }
    }
    return h.digest("hex");
  };
  const NAMES = Object.keys(SETS) as Array<keyof typeof SETS>;
  // Each side's bones, as body3dPose.ts numbers them.
  const SIDE = (BONE_COUNT - 1) / 2;
  const GH = (side: number) => 1 + side * SIDE + 1;
  const ELBOW = (side: number) => 1 + side * SIDE + 3;
  const WRIST = (side: number) => 1 + side * SIDE + 5;

  let segments: Array<(v: number) => number>;
  let pose: PoseRig;
  beforeAll(async () => {
    const meshes = await loadMeshes(manifest.files.muscle);
    segments = meshes.map((m) => {
      const part = m.geometry.getAttribute("_part");
      return (v: number) => part.getY(v);
    });
    pose = createPoseRig(rig, manifest.parts, muscle, meshes.map(partIdsOf));
  });
  const posedOn = (name: keyof typeof SETS, which: PoseName) => {
    const fit = fitBody(rig, fitters, SETS[name]);
    const joints = poseJoints(pose, fit.muscle);
    const target = poseTarget(which, joints, poseBody(fit.skin as FitResult));
    const bones = poseBones(pose, joints, target);
    const place = (b: number) => posedPoint(bones, b, joints[b] as V3);
    return { fit, joints, target, bones, place };
  };
  const layerOf = (p: ReturnType<typeof posedOn>, mi: number) =>
    poseLayer(
      p.fit.muscle.meshes[mi].position,
      pose.muscle[mi],
      p.bones,
      p.target.flex,
      segments[mi],
    );
  const len = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

  it("leaves the fit byte for byte what it was, and a pose changes none of it", () => {
    for (const name of NAMES) {
      const fit = fitBody(rig, fitters, SETS[name]);
      expect(digest(fit)).toBe(FIT_DIGEST[name]);
      const joints = poseJoints(pose, fit.muscle);
      const bones = poseBones(
        pose,
        joints,
        poseTarget("biceps", joints, poseBody(fit.skin as FitResult)),
      );
      fit.muscle.meshes.forEach((m, mi) => {
        poseLayer(m.position, pose.muscle[mi], bones, [1, 1], segments[mi]);
      });
      // The tape readings and every array stay the standing fit's after posing.
      expect(digest(fit)).toBe(FIT_DIGEST[name]);
    }
  });

  it("draws standing as the fit itself", () => {
    for (const name of NAMES) {
      const p = posedOn(name, "stand");
      p.fit.muscle.meshes.forEach((m, mi) => {
        expect(Buffer.from(layerOf(p, mi).buffer)).toEqual(
          Buffer.from(m.position.buffer, m.position.byteOffset, m.position.byteLength),
        );
      });
      expect(p.target.flex).toEqual([0, 0]);
    }
  });

  it("gives every vertex weights that sum to one", () => {
    for (const w of pose.muscle)
      for (let v = 0; v < w.weights.length; v += 4) {
        const sum =
          (w.weights[v] as number) +
          (w.weights[v + 1] as number) +
          (w.weights[v + 2] as number) +
          (w.weights[v + 3] as number);
        if (sum !== 255) throw new Error(`weights of vertex ${v / 4} sum to ${sum}`);
      }
  });

  it("keeps each arm bone's length in every pose, on every body", () => {
    for (const name of NAMES)
      for (const which of ["biceps", "lats"] as const) {
        const p = posedOn(name, which);
        for (const side of [0, 1]) {
          const j = p.joints;
          expect(len(p.place(GH(side)), p.place(ELBOW(side)))).toBeCloseTo(
            len(j[GH(side)] as V3, j[ELBOW(side)] as V3),
            5,
          );
          expect(len(p.place(ELBOW(side)), p.place(WRIST(side)))).toBeCloseTo(
            len(j[ELBOW(side)] as V3, j[WRIST(side)] as V3),
            5,
          );
        }
      }
  });

  it("raises the arms for the double biceps: elbows out at shoulder height, fists up beside the head", () => {
    for (const name of NAMES) {
      const p = posedOn(name, "biceps");
      const k = p.fit.muscle.scale;
      for (const side of [0, 1]) {
        const sg = side === 0 ? 1 : -1;
        const [sh, el, wr] = [p.place(GH(side)), p.place(ELBOW(side)), p.place(WRIST(side))];
        expect(Math.abs(el[1] - sh[1])).toBeLessThan(0.05 * k);
        expect(sg * (el[0] - sh[0])).toBeGreaterThan(0.25 * k);
        expect(wr[1] - el[1]).toBeGreaterThan(0.2 * k);
        expect(sg * wr[0]).toBeGreaterThan(0.25 * k); // clear of the head
      }
      expect(p.target.flex[0]).toBe(1);
    }
  });

  it("puts the hands at the waist's side for the lat spread, elbows out and forward", () => {
    for (const name of NAMES) {
      const p = posedOn(name, "lats");
      const { waist } = poseBody(p.fit.skin as FitResult);
      for (const side of [0, 1]) {
        const sg = side === 0 ? 1 : -1;
        const [sh, el, wr] = [p.place(GH(side)), p.place(ELBOW(side)), p.place(WRIST(side))];
        expect(Math.abs(wr[1] - waist.y)).toBeLessThan(0.03);
        expect(sg * wr[0] - waist.halfWidth).toBeGreaterThan(0.03);
        expect(sg * wr[0] - waist.halfWidth).toBeLessThan(0.08);
        expect(sg * (el[0] - sh[0])).toBeGreaterThan(0.1);
        expect(el[2]).toBeGreaterThan(sh[2]);
      }
      expect(p.target.flex[1]).toBe(1);
    }
  });

  const cross2 = (o: [number, number], a: [number, number], b: [number, number]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  /** The hull of these points, counter-clockwise. */
  const hullOf = (pts: Array<[number, number]>) => {
    const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = (list: Array<[number, number]>) => {
      const h: Array<[number, number]> = [];
      for (const p of list) {
        while (h.length >= 2 && cross2(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop();
        h.push(p);
      }
      return h.slice(0, -1);
    };
    return [...half(s), ...half(s.reverse())];
  };
  const inHull = (hull: Array<[number, number]>, x: number, z: number) =>
    hull.every((a, i) => cross2(a, hull[(i + 1) % hull.length], [x, z]) >= 0);

  /** Forearm and hand points inside the trunk's sections (head and neck among them), every 2 cm. */
  const pointsThrough = (p: ReturnType<typeof posedOn>) => {
    const layers = muscle.map((_, mi) => layerOf(p, mi));
    const slices = new Map<number, Array<[number, number]>>();
    muscle.forEach((m, mi) => {
      const q = layers[mi];
      for (let v = 0; v < m.cls.length; v += 3) {
        if (m.cls[v] !== 0) continue;
        const y = Math.round((q[3 * v + 1] as number) / 0.02);
        const list = slices.get(y) ?? [];
        list.push([q[3 * v] as number, q[3 * v + 2] as number]);
        slices.set(y, list);
      }
    });
    const hulls = new Map([...slices].map(([y, pts]) => [y, pts.length > 2 ? hullOf(pts) : null]));
    let through = 0;
    muscle.forEach((m, mi) => {
      const q = layers[mi];
      const w = pose.muscle[mi];
      for (let v = 0; v < m.cls.length; v += 3) {
        if (m.cls[v] !== 1 && m.cls[v] !== 2) continue;
        // Mostly on the forearm or past it (bone numbers within a side).
        const bone = ((w.bones[4 * v] as number) - 1) % SIDE;
        if (bone < 3 || (w.weights[4 * v] as number) < 200) continue;
        const y = Math.round((q[3 * v + 1] as number) / 0.02);
        const hull = hulls.get(y);
        if (hull && inHull(hull, q[3 * v] as number, q[3 * v + 2] as number)) through++;
      }
    });
    return through;
  };

  it("keeps the arm's bones through the girdle's move, and a measured body's poses hold", () => {
    const numbers = { ...OWNER, girths: { ...OWNER.girths, shoulder: 95 } };
    const fit = fitBody(rig, fitters, numbers);
    // The owner's unmoved reading as a tape, so the girdle stays put.
    const free = fitBody(rig, fitters, { ...OWNER, girths: { ...OWNER.girths, shoulder: 109.52 } });
    const k = fit.muscle.scale;
    const [a, b] = [poseJoints(pose, fit.muscle), poseJoints(pose, free.muscle)];
    const rest = (u: number, v: number) =>
      len(pose.anchors[u].rest as V3, pose.anchors[v].rest as V3) * k;
    for (const side of [0, 1]) {
      // The forearm and hand move whole; the humerus tilts, closer to its true length than unmoved.
      expect(len(a[ELBOW(side)] as V3, a[WRIST(side)] as V3)).toBeCloseTo(
        len(b[ELBOW(side)] as V3, b[WRIST(side)] as V3),
        3,
      );
      const upper = len(a[GH(side)] as V3, a[ELBOW(side)] as V3);
      const unmoved = len(b[GH(side)] as V3, b[ELBOW(side)] as V3);
      const whole = rest(GH(side), ELBOW(side));
      console.info(
        `[body3d fit] humerus ${(upper * 100).toFixed(2)} cm, unmoved ${(unmoved * 100).toFixed(2)}, rest × height ${(whole * 100).toFixed(2)}`,
      );
      expect(Math.abs(upper - whole)).toBeLessThan(Math.abs(unmoved - whole));
    }
    for (const which of ["biceps", "lats"] as const) {
      const joints = poseJoints(pose, fit.muscle);
      const target = poseTarget(which, joints, poseBody(fit.skin as FitResult));
      const p = { fit, joints, target, bones: poseBones(pose, joints, target) };
      expect(pointsThrough({ ...p, place: () => [0, 0, 0] as V3 })).toBe(0);
      let worst = 0;
      muscle.forEach((m, mi) => {
        const before = fit.muscle.meshes[mi].position;
        const after = poseLayer(before, pose.muscle[mi], p.bones, target.flex, segments[mi]);
        const { index } = m;
        for (let t = 0; t < index.length; t += 3)
          for (let e = 0; e < 3; e++) {
            const i = 3 * (index[t + e] as number);
            const j = 3 * (index[t + ((e + 1) % 3)] as number);
            const long = Math.hypot(
              after[i] - after[j],
              after[i + 1] - after[j + 1],
              after[i + 2] - after[j + 2],
            );
            if (long < 0.012) continue;
            worst = Math.max(
              worst,
              long /
                Math.hypot(
                  before[i] - before[j],
                  before[i + 1] - before[j + 1],
                  before[i + 2] - before[j + 2],
                ),
            );
          }
      });
      expect(worst).toBeLessThan(4);
    }
  }, 120_000);

  it("never puts a forearm or a hand through the trunk or the head", () => {
    for (const name of NAMES)
      for (const which of ["biceps", "lats"] as const)
        expect([name, which, pointsThrough(posedOn(name, which))]).toEqual([name, which, 0]);
  }, 120_000);

  it("keeps them out on the way between poses too", () => {
    const turns = [
      ["stand", "biceps"],
      ["biceps", "stand"],
      ["stand", "lats"],
      ["lats", "stand"],
      ["biceps", "lats"],
      ["lats", "biceps"],
    ] as const;
    for (const name of NAMES)
      for (const [from, to] of turns) {
        const p = posedOn(name, from);
        const body = poseBody(p.fit.skin as FitResult);
        const stand = poseTarget("stand", p.joints, body);
        const via = from !== "stand" && to !== "stand";
        for (const t of [0.2, 0.4, 0.6, 0.8]) {
          const target = turnPose(
            p.target,
            poseTarget(to, p.joints, body),
            stand,
            via,
            to === "stand",
            t,
          );
          const between = { ...p, target, bones: poseBones(pose, p.joints, target) };
          expect([name, from, to, t, pointsThrough(between)]).toEqual([name, from, to, t, 0]);
        }
      }
  }, 240_000);

  it("stretches no long edge past what a muscle can read as stretched", () => {
    for (const name of NAMES)
      for (const which of ["biceps", "lats"] as const) {
        const p = posedOn(name, which);
        let worst = 0;
        muscle.forEach((m, mi) => {
          const a = p.fit.muscle.meshes[mi].position;
          const b = layerOf(p, mi);
          const { index } = m;
          for (let t = 0; t < index.length; t += 3)
            for (let e = 0; e < 3; e++) {
              const i = 3 * (index[t + e] as number);
              const j = 3 * (index[t + ((e + 1) % 3)] as number);
              const after = Math.hypot(
                (b[i] as number) - (b[j] as number),
                (b[i + 1] as number) - (b[j + 1] as number),
                (b[i + 2] as number) - (b[j + 2] as number),
              );
              // A torn triangle is a long edge; a sculpt's tiny ones may stretch unseen.
              if (after < 0.012) continue;
              const before = Math.hypot(
                (a[i] as number) - (a[j] as number),
                (a[i + 1] as number) - (a[j + 1] as number),
                (a[i + 2] as number) - (a[j + 2] as number),
              );
              worst = Math.max(worst, after / before);
            }
        });
        expect(worst).toBeLessThan(4);
      }
  }, 120_000);
});
