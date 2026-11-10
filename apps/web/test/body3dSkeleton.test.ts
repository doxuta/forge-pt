import { existsSync, readFileSync } from "node:fs";
import type { Mesh } from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { fitMeshOf, partIdsOf } from "../src/components/inbody/body3dAsset.ts";
import {
  type Body3DManifest,
  type BodyNumbers,
  createFitter,
  type FitMesh,
  fitBody,
  SITE_KEYS,
} from "../src/components/inbody/body3dFit.ts";
import {
  createPoseRig,
  poseBody,
  poseBones,
  poseJoints,
  poseLayer,
  poseTarget,
} from "../src/components/inbody/body3dPose.ts";
import { loadMeshes, PUBLIC } from "./body3dLoad.ts";

/**
 * The skeleton file (public/body3d/skeleton.glb, built by tools/body3d from Z-Anatomy): the bones and
 * the deep muscles the sculpt lacks, placed inside it. Loaded as the app loads it, appended to the sculpt's meshes: it
 * must ride the fit without changing it, stay under the skin, and turn rigidly in a pose.
 */

const manifest = JSON.parse(readFileSync(`${PUBLIC}body3d.json`, "utf8")) as Body3DManifest;
const rig = manifest.rig;

const OWNER: BodyNumbers = {
  heightCm: 172,
  sex: "male",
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
/** A big body: the chest a third wider than the owner's, so the cage is stretched the other way. */
const BIG: BodyNumbers = {
  heightCm: 183,
  sex: "male",
  girths: {
    neck: 43,
    chest: 114,
    arm: 39,
    forearm: 31,
    wrist: 18.5,
    waist: 98,
    hip: 106,
    thigh: 63,
    calf: 41,
    ankle: 24,
  },
  lean: null,
  fat: null,
};

type V3 = [number, number, number];

let sculptMeshes: Mesh[];
let boneMeshes: Mesh[];
let sculpt: FitMesh[];
let bones: FitMesh[];
let skin: FitMesh[];

beforeAll(async () => {
  sculptMeshes = await loadMeshes(manifest.files.muscle);
  boneMeshes = await loadMeshes(manifest.files.skeleton as string);
  // As the scene marks them on load: they ride the fit.
  for (const m of boneMeshes) m.userData.skeleton = true;
  sculpt = sculptMeshes.map(fitMeshOf);
  bones = boneMeshes.map(fitMeshOf);
  skin = (await loadMeshes(manifest.files.skin)).map(fitMeshOf);
}, 120_000);

/** Whether p lies inside a closed surface: the crossings of a ray from it, counted (three rays, the majority). */
function insideOf(position: Float32Array, index: Uint32Array | Uint16Array) {
  const dirs: V3[] = [
    [0.577, 0.577, 0.577],
    [-0.8, 0.5, 0.33],
    [0.2, -0.3, 0.93],
  ];
  return (p: V3) => {
    let votes = 0;
    for (const d of dirs) {
      let hits = 0;
      for (let t = 0; t < index.length; t += 3) {
        const a = 3 * (index[t] as number);
        const b = 3 * (index[t + 1] as number);
        const c = 3 * (index[t + 2] as number);
        // Möller–Trumbore
        const e1x = position[b] - position[a];
        const e1y = position[b + 1] - position[a + 1];
        const e1z = position[b + 2] - position[a + 2];
        const e2x = position[c] - position[a];
        const e2y = position[c + 1] - position[a + 1];
        const e2z = position[c + 2] - position[a + 2];
        const px = d[1] * e2z - d[2] * e2y;
        const py = d[2] * e2x - d[0] * e2z;
        const pz = d[0] * e2y - d[1] * e2x;
        const det = e1x * px + e1y * py + e1z * pz;
        if (Math.abs(det) < 1e-14) continue;
        const tx = p[0] - position[a];
        const ty = p[1] - position[a + 1];
        const tz = p[2] - position[a + 2];
        const u = (tx * px + ty * py + tz * pz) / det;
        if (u < 0 || u > 1) continue;
        const qx = ty * e1z - tz * e1y;
        const qy = tz * e1x - tx * e1z;
        const qz = tx * e1y - ty * e1x;
        const v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
        if (v < 0 || u + v > 1) continue;
        if ((e2x * qx + e2y * qy + e2z * qz) / det > 0) hits++;
      }
      if (hits % 2 === 1) votes++;
    }
    return votes >= 2;
  };
}

/** Every nth vertex of the meshes, as points. */
function sample(layers: Array<{ position: Float32Array }>, every: number): V3[] {
  const out: V3[] = [];
  for (const m of layers)
    for (let v = 0; v < m.position.length / 3; v += every)
      out.push([m.position[3 * v], m.position[3 * v + 1], m.position[3 * v + 2]]);
  return out;
}

describe("the skeleton file", () => {
  it("adds the bones and the deep muscles the sculpt lacks, each named, and says which stand-ins they replace", () => {
    expect(existsSync(`${PUBLIC}${manifest.files.skeleton}`)).toBe(true);
    const added = manifest.parts.filter((p) => p.shell.startsWith("z:"));
    const deep = added.filter((p) => p.deep);
    const hard = added.filter((p) => !p.deep);
    expect(hard).toHaveLength(106);
    for (const p of hard) {
      expect(p.vi && p.en && p.la).toBeTruthy();
      expect(["bone", "cartilage"]).toContain(p.kind);
    }
    // The layer under the sculpt's muscles: 36 muscles a side and the diaphragm, each named, each
    // in one of Forge's groups or in none.
    expect(deep).toHaveLength(73);
    for (const p of deep) {
      expect(p.vi && p.en && p.la).toBeTruthy();
      expect(p.kind).toBe("muscle");
      if (p.group) expect(manifest.groups).toContain(p.group);
    }
    for (const code of ["IcL", "LoT", "MfL", "QL"])
      expect(deep.find((p) => p.code === code)?.group).toBe("lower_back");
    // No sculpt part shares a deep muscle's code: the pose tells them apart by it.
    const sculptCodes = new Set(
      manifest.parts.filter((p) => !p.shell.startsWith("z:")).map((p) => p.code),
    );
    for (const p of deep) expect(sculptCodes.has(p.code)).toBe(false);
    const count = (code: string) => added.filter((p) => p.code === code).length;
    expect(count("Rib")).toBe(24);
    expect(count("Vertebra")).toBe(24);
    expect(count("Disc")).toBe(23);
    expect(count("Humerus")).toBe(2);
    expect(count("Femur")).toBe(2);
    // Ids run on from the sculpt's: the _part attribute indexes one list.
    manifest.parts.forEach((p, i) => {
      expect(p.id).toBe(i);
    });
    const ids = new Set<number>();
    for (const m of boneMeshes) for (const id of partIdsOf(m)) ids.add(id);
    expect([...ids].sort((a, b) => a - b)).toEqual(added.map((p) => p.id));
    // The stand-ins are the sculpt's own bone parts.
    const replaced = manifest.skeleton?.replaces ?? [];
    expect(replaced.length).toBe(8);
    for (const id of replaced) {
      expect(manifest.parts[id]?.kind).toBe("bone");
      expect(manifest.parts[id]?.shell.startsWith("z:")).toBe(false);
    }
    expect(manifest.skeleton?.credit).toContain("CC BY-SA 4.0");
  });

  it("places left and right alike, the joints where the bones are", () => {
    const j = manifest.skeleton?.joints ?? {};
    for (const bone of ["Humerus", "Femur"] as const) {
      const l = j[`${bone}L`];
      const r = j[`${bone}R`];
      if (!l || !r) throw new Error(`no ${bone} joints`);
      for (const key of ["head", "hinge"] as const) {
        expect(Math.abs(l[key][0] + r[key][0])).toBeLessThan(0.004);
        expect(Math.abs(l[key][1] - r[key][1])).toBeLessThan(0.002);
        expect(Math.abs(l[key][2] - r[key][2])).toBeLessThan(0.002);
      }
    }
    // The shoulder's centre within 2 cm of where the muscles put the arm's root, the hip's within 1.5 cm.
    const arm = rig.joints.leftArm;
    const head = j.HumerusL?.head as V3;
    expect(
      Math.hypot(head[0] - arm.root[0], head[1] - arm.y_root, head[2] - arm.root[1]),
    ).toBeLessThan(0.02);
    const leg = rig.joints.leftLeg;
    const hip = j.FemurL?.head as V3;
    expect(
      Math.hypot(hip[0] - leg.root[0], hip[1] - leg.y_root, hip[2] - leg.root[1]),
    ).toBeLessThan(0.015);
  });

  it("lies under the skin at rest", () => {
    const inside = insideOf(skin[0].position, skin[0].index);
    const pts = sample(bones, 97);
    expect(pts.length).toBeGreaterThan(500);
    const out = pts.filter((p) => !inside(p)).length;
    expect(out / pts.length).toBeLessThan(0.002);
  });
});

describe("the skeleton in the fit", () => {
  it("rides the fit without changing it: the sculpt and every tape exactly as without the bones", () => {
    for (const numbers of [OWNER, BIG]) {
      const alone = fitBody(
        rig,
        { muscle: createFitter(rig, sculpt), skin: createFitter(rig, skin) },
        numbers,
      );
      const both = fitBody(
        rig,
        { muscle: createFitter(rig, [...sculpt, ...bones]), skin: createFitter(rig, skin) },
        numbers,
      );
      for (const key of SITE_KEYS) {
        expect(both.muscle.sites[key].cm).toBe(alone.muscle.sites[key].cm);
        expect(both.skin?.sites[key].cm).toBe(alone.skin?.sites[key].cm);
      }
      sculpt.forEach((_, i) => {
        const a = alone.muscle.meshes[i].position;
        const b = both.muscle.meshes[i].position;
        let worst = 0;
        for (let k = 0; k < a.length; k++) worst = Math.max(worst, Math.abs(a[k] - b[k]));
        expect(worst).toBe(0);
      });
      // The bones, fitted, still under the fitted skin.
      const fittedSkin = both.skin?.meshes[0];
      if (!fittedSkin) throw new Error("no skin fit");
      const inside = insideOf(fittedSkin.position, skin[0].index);
      const pts = sample(both.muscle.meshes.slice(sculpt.length), 97);
      const out = pts.filter((p) => !inside(p)).length;
      expect(out / pts.length).toBeLessThan(0.005);
    }
  }, 240_000);
});

describe("the skeleton in a pose", () => {
  it("turns the humerus as one rigid bone about its head, and leaves the ribs, the spine and the trunk's deep muscles where they stand", () => {
    const all = [...sculpt, ...bones];
    const ids = [...sculptMeshes, ...boneMeshes].map(partIdsOf);
    const pose = createPoseRig(rig, manifest.parts, all, ids, manifest.skeleton?.joints);
    const fit = fitBody(
      rig,
      { muscle: createFitter(rig, all), skin: createFitter(rig, skin) },
      OWNER,
    );
    const joints = poseJoints(pose, fit.muscle);
    const target = poseTarget("biceps", joints, poseBody(fit.skin ?? fit.muscle));
    const moved = poseBones(pose, joints, target);
    const code = (id: number) => manifest.parts[id]?.code;
    let humerus = 0;
    let still = 0;
    boneMeshes.forEach((mesh, k) => {
      const mi = sculpt.length + k;
      const part = mesh.geometry.getAttribute("_part");
      const rest = fit.muscle.meshes[mi].position;
      const posed = poseLayer(rest, pose.muscle[mi], moved, target.flex, (v) => part.getY(v));
      const at = (a: Float32Array, v: number): V3 => [a[3 * v], a[3 * v + 1], a[3 * v + 2]];
      const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      // One left humerus's vertices: every pair as far apart posed as standing, and it did move.
      const left: number[] = [];
      for (let v = 0; v < part.count; v++) {
        const c = code(part.getX(v));
        if (c === "Humerus" && rest[3 * v] > 0) left.push(v);
        else if (c === "Rib" || c === "Vertebra" || c === "Sacrum" || c === "LoT" || c === "IO") {
          if (v % 53 === 0) {
            expect(dist(at(rest, v), at(posed, v))).toBeLessThan(1e-6);
            still++;
          }
        }
      }
      for (let i = 0; i + 211 < left.length; i += 211) {
        const [a, b] = [left[i] as number, left[i + 211] as number];
        expect(dist(at(posed, a), at(posed, b))).toBeCloseTo(dist(at(rest, a), at(rest, b)), 5);
        humerus++;
      }
      if (left.length) {
        const far = left.reduce(
          (m, v) => (rest[3 * v + 1] < rest[3 * m + 1] ? v : m),
          left[0] as number,
        );
        expect(dist(at(rest, far), at(posed, far))).toBeGreaterThan(0.2); // the elbow end swung up
      }
    });
    expect(humerus).toBeGreaterThan(5);
    expect(still).toBeGreaterThan(200);
  }, 120_000);
});
