// Stage 5b: thin the atlas bones and deep muscles to what a phone needs (meshoptimizer's simplifier, part by
// part, each to a triangle budget for its kind or its own, never past a 0.5 mm error), then drop unused
// vertices; each vertex's tendon flag goes with it.
//   node simplify_skeleton.mjs <build dir>
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const build = process.argv[2];
const require = createRequire(
  `${process.env.FORGE3D_NODE ?? `${process.env.HOME}/.cache/forge-3d/node`}/`,
);
const { MeshoptSimplifier } = require("meshoptimizer");
await MeshoptSimplifier.ready;

const BUDGET = {
  Rib: 1500,
  CostalCartilage: 500,
  Vertebra: 1600,
  Disc: 180,
  Sacrum: 4000,
  Coccyx: 500,
  Humerus: 3200,
  Femur: 3800,
  Kneecap: 280,
  Meniscus: 220,
  Manubrium: 1200,
  SternumBody: 1600,
  Xiphoid: 400,
};
const doc = JSON.parse(readFileSync(`${build}/skeleton_raw.json`, "utf8"));
const pos = new Float32Array(readFileSync(`${build}/skeleton_raw.pos.bin`).buffer.slice(0));
const idx = new Uint32Array(readFileSync(`${build}/skeleton_raw.idx.bin`).buffer.slice(0));
const tendon = new Uint8Array(readFileSync(`${build}/skeleton_raw.tendon.bin`).buffer.slice(0));
const outPos = [];
const outIdx = [];
const outTendon = [];
let nv = 0;
let nt = 0;
let before = 0;
for (const part of doc.parts) {
  const [v0, v1] = part.v;
  const [t0, t1] = part.t;
  const p = pos.slice(3 * v0, 3 * v1);
  const i = idx.slice(3 * t0, 3 * t1).map((x) => x - v0);
  before += i.length / 3;
  const target = Math.min(i.length, 3 * (part.budget ?? BUDGET[part.code]));
  const [simple] = MeshoptSimplifier.simplify(i, p, 3, target, 0.0005, ["ErrorAbsolute"]);
  const [remap, count] = MeshoptSimplifier.compactMesh(simple);
  const q = new Float32Array(count * 3);
  const flags = new Uint8Array(count);
  for (let k = 0; k < remap.length; k++) {
    if (remap[k] === 0xffffffff) continue;
    q.set(p.subarray(3 * k, 3 * k + 3), 3 * remap[k]);
    flags[remap[k]] = tendon[v0 + k];
  }
  outPos.push(q);
  outTendon.push(flags);
  outIdx.push(simple.map((x) => x + nv));
  part.v = [nv, nv + count];
  part.t = [nt, nt + simple.length / 3];
  nv += count;
  nt += simple.length / 3;
}
const cat = (arrays, Type) => {
  const out = new Type(arrays.reduce((n, a) => n + a.length, 0));
  let at = 0;
  for (const a of arrays) {
    out.set(a, at);
    at += a.length;
  }
  return out;
};
writeFileSync(`${build}/skeleton.pos.bin`, Buffer.from(cat(outPos, Float32Array).buffer));
writeFileSync(`${build}/skeleton.idx.bin`, Buffer.from(cat(outIdx, Uint32Array).buffer));
writeFileSync(`${build}/skeleton.tendon.bin`, Buffer.from(cat(outTendon, Uint8Array).buffer));
writeFileSync(`${build}/skeleton.json`, JSON.stringify(doc));
console.log(`skeleton: ${before} -> ${nt} triangles, ${nv} vertices, ${doc.parts.length} parts`);
