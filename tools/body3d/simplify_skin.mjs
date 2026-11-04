// Stage 2b: simplify the marching-cubes skin to a light shell (meshoptimizer's simplifier, edge-collapse with a
// 1.5 mm error bound), then drop unused vertices.  node simplify_skin.mjs <build dir>
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const build = process.argv[2];
const require = createRequire(
  `${process.env.FORGE3D_NODE ?? `${process.env.HOME}/.cache/forge-3d/node`}/`,
);
const { MeshoptSimplifier } = require("meshoptimizer");
await MeshoptSimplifier.ready;

const pos = new Float32Array(readFileSync(`${build}/skin_raw.pos.bin`).buffer.slice(0));
const idx = new Uint32Array(readFileSync(`${build}/skin_raw.idx.bin`).buffer.slice(0));
const target = 70000 * 3;
const [out, err] = MeshoptSimplifier.simplify(idx, pos, 3, target, 0.0015, ["ErrorAbsolute"]);
const [remap, count] = MeshoptSimplifier.compactMesh(out);
const p2 = new Float32Array(count * 3);
for (let i = 0; i < remap.length; i++) {
  if (remap[i] === 0xffffffff) continue;
  p2.set(pos.subarray(i * 3, i * 3 + 3), remap[i] * 3);
}
writeFileSync(`${build}/skin.pos.bin`, Buffer.from(p2.buffer));
writeFileSync(`${build}/skin.idx.bin`, Buffer.from(out.buffer, out.byteOffset, out.byteLength));
console.log(
  `skin: ${idx.length / 3} -> ${out.length / 3} triangles, ${count} vertices, error ${(err * 1000).toFixed(2)} mm`,
);
