import { readFileSync } from "node:fs";
import type { Mesh, Object3D } from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

/** The shipped 3D body's files (public/body3d), read in tests as the app loads them. */
export const PUBLIC = `${import.meta.dirname}/../public/body3d/`;

export const glbJson = (buf: Buffer) =>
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
export function geometryOnly(buf: Buffer): ArrayBuffer {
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
export async function loadMeshes(file: string): Promise<Mesh[]> {
  const data = geometryOnly(readFileSync(`${PUBLIC}${file}`));
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data, "");
  const meshes: Mesh[] = [];
  gltf.scene.traverse((o: Object3D) => {
    if ((o as Mesh).isMesh) meshes.push(o as Mesh);
  });
  return meshes;
}
