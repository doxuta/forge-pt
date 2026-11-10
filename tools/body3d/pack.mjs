// Stage 4: compress the meshes for the app: meshopt (EXT_meshopt_compression, read by three's GLTFLoader with the
// MeshoptDecoder from three/examples/jsm/libs, no extra wasm file): vertex reorder, 14-bit positions with one
// dequantisation transform for the whole scene, filtered normals and tangents, 12-bit UVs. _PART and _LIMB stay
// exact integers. The sculpt's own maps stay separate WebP files beside the .glb, linked from its materials by
// relative URI (EXT_texture_webp), so GLTFLoader shows the original look with no extra code and the browser
// caches each map on its own.
//   node pack.mjs <build dir> <public dir>
import { createHash } from "node:crypto";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const [build, pub] = process.argv.slice(2);
const require = createRequire(
  `${process.env.FORGE3D_NODE ?? `${process.env.HOME}/.cache/forge-3d/node`}/`,
);
const { NodeIO } = require("@gltf-transform/core");
const { ALL_EXTENSIONS } = require("@gltf-transform/extensions");
const { meshopt } = require("@gltf-transform/functions");
const { MeshoptEncoder, MeshoptDecoder } = require("meshoptimizer");

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });

for (const name of ["ecorche", "skin", "skeleton"]) {
  const doc = await io.read(`${build}/${name}.raw.glb`);
  await doc.transform(
    meshopt({ encoder: MeshoptEncoder, level: "high", quantizationVolume: "scene" }),
  );
  const out = `${pub}/${name}.glb`;
  await io.write(out, doc);
  if (name === "ecorche")
    linkTextures(out, JSON.parse(readFileSync(`${pub}/body3d.json`, "utf8")).textures);
  console.log(`${out}: ${(statSync(out).size / 1e6).toFixed(2)} MB`);
}

// The bundle's content version and each file's size, in the manifest: the app keeps the files in a
// Cache Storage cache named by the version (a new build is a new cache, never mixed with an old
// one) and shows the download's progress against the sizes.
{
  const manifest = JSON.parse(readFileSync(`${pub}/body3d.json`, "utf8"));
  delete manifest.bundle;
  const files = [
    manifest.files.muscle,
    manifest.files.skin,
    manifest.files.skeleton,
    ...new Set(Object.values(manifest.textures).flatMap((t) => [t.baseColor, t.normal])),
  ];
  const hash = createHash("sha256");
  const sizes = {};
  for (const f of files) {
    const bytes = readFileSync(`${pub}/${f}`);
    hash.update(f).update(bytes);
    sizes[f] = bytes.length;
  }
  hash.update(JSON.stringify(manifest));
  manifest.bundle = { version: hash.digest("hex").slice(0, 16), sizes };
  writeFileSync(`${pub}/body3d.json`, JSON.stringify(manifest));
  console.log(`bundle ${manifest.bundle.version}: ${files.length} files`);
}

/** Add the WebP maps to a .glb's materials by name, as external URIs (the binary chunk is untouched). */
function linkTextures(file, textures) {
  const glb = readFileSync(file);
  const jsonLen = glb.readUInt32LE(12);
  const json = JSON.parse(
    glb
      .subarray(20, 20 + jsonLen)
      .toString("utf8")
      .trimEnd(),
  );
  const bin = glb.subarray(20 + jsonLen);
  json.images = [];
  json.textures = [];
  json.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
  const texture = (uri) => {
    json.images.push({ uri, mimeType: "image/webp" });
    json.textures.push({
      sampler: 0,
      extensions: { EXT_texture_webp: { source: json.images.length - 1 } },
    });
    return json.textures.length - 1;
  };
  for (const m of json.materials) {
    const t = textures[m.name];
    if (!t) continue;
    m.pbrMetallicRoughness.baseColorTexture = { index: texture(t.baseColor) };
    m.normalTexture = { index: texture(t.normal) };
  }
  for (const key of ["extensionsUsed", "extensionsRequired"])
    json[key] = [...new Set([...(json[key] ?? []), "EXT_texture_webp"])];
  let text = Buffer.from(JSON.stringify(json));
  text = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(20 + text.length + bin.length, 8);
  head.writeUInt32LE(text.length, 12);
  head.writeUInt32LE(0x4e4f534a, 16);
  writeFileSync(file, Buffer.concat([head, text, bin]));
}
