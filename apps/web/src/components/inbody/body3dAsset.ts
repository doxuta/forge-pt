import {
  BufferAttribute,
  BufferGeometry,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  type TypedArray,
} from "three";
import type { FitLayer, FitMesh } from "./body3dFit.ts";

/**
 * Glue between a loaded body3d .glb (GLTFLoader with the MeshoptDecoder) and the fit. The packed
 * meshes are quantised (int16 positions under one dequantising node transform, int8 normals and
 * tangents); the fit wants rest positions in the model's frame (metres, y up, soles at 0) and gives
 * back float ones.
 */

/**
 * A loaded mesh as the fit reads it, in the frame of the mesh's parent (the glTF scene). Call once on
 * the untouched mesh and keep the result: the fit always starts from the rest shape.
 */
export function fitMeshOf(mesh: Mesh): FitMesh {
  mesh.updateMatrix();
  const e = mesh.matrix.elements;
  const g = mesh.geometry;
  const pos = g.getAttribute("position");
  const n = pos.count;
  const position = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    position[3 * i] = e[0] * x + e[4] * y + e[8] * z + e[12];
    position[3 * i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
    position[3 * i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
  }
  // The dequantising transform is a uniform scale and a shift: directions only need normalising.
  const unit = (name: "normal" | "tangent", size: 3 | 4) => {
    const a = g.getAttribute(name);
    if (!a) return null;
    const out = new Float32Array(size * n);
    for (let i = 0; i < n; i++) {
      const x = a.getX(i);
      const y = a.getY(i);
      const z = a.getZ(i);
      const l = Math.hypot(x, y, z) || 1;
      out[size * i] = x / l;
      out[size * i + 1] = y / l;
      out[size * i + 2] = z / l;
      if (size === 4) out[4 * i + 3] = a.getW(i) < 0 ? -1 : 1;
    }
    return out;
  };
  const part = g.getAttribute("_part");
  const cls = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const code = part.getY(i);
    cls[i] = code === 5 ? 0 : code;
  }
  const limb = g.getAttribute("_limb").array;
  const index = g.index?.array;
  if (
    !(limb instanceof Uint8Array) ||
    !(index instanceof Uint32Array || index instanceof Uint16Array)
  )
    throw new Error(`body3d: ${mesh.name} lacks the packed _limb weights or an index`);
  return {
    position,
    normal: unit("normal", 3),
    tangent: unit("tangent", 4),
    limb,
    cls,
    index,
    passive: mesh.userData.skeleton === true,
  };
}

/** Put a fitted layer on its mesh: float attributes in the model's frame, no local transform. */
export function setFitted(mesh: Mesh, layer: FitLayer): void {
  const g = mesh.geometry;
  g.setAttribute("position", new BufferAttribute(layer.position, 3));
  if (layer.normal) g.setAttribute("normal", new BufferAttribute(layer.normal, 3));
  if (layer.tangent) g.setAttribute("tangent", new BufferAttribute(layer.tangent, 4));
  mesh.position.set(0, 0, 0);
  mesh.quaternion.identity();
  mesh.scale.set(1, 1, 1);
  mesh.updateMatrix();
  g.computeBoundingBox();
  g.computeBoundingSphere();
}

/** The part id under each vertex (65535: none, the skin), for picking and colouring. */
export function partIdOf(mesh: Mesh, vertex: number): number {
  return mesh.geometry.getAttribute("_part").getX(vertex);
}

/** Every vertex's part id, as the pose's rig reads them. */
export function partIdsOf(mesh: Mesh): Uint16Array {
  const part = mesh.geometry.getAttribute("_part");
  const out = new Uint16Array(part.count);
  for (let i = 0; i < part.count; i++) out[i] = part.getX(i);
  return out;
}

// ------------------------------------------------------------------------------------------------
// The meshes handed to the fit worker: what the scene packs, the worker unpacks.

/** A loaded attribute as it lies in memory: interleaved or not, quantised or not. */
export interface PackedAttribute {
  array: TypedArray;
  itemSize: number;
  normalized: boolean;
  /** Elements from one vertex to the next (itemSize when not interleaved), and the first's offset. */
  stride: number;
  offset: number;
}
/** A loaded mesh's transform and attributes, enough for fitMeshOf. */
export interface PackedMesh {
  position: number[];
  quaternion: number[];
  scale: number[];
  attributes: Record<string, PackedAttribute>;
  index: TypedArray | null;
  /** A mesh of the skeleton file: it rides the fit (FitMesh.passive). */
  skeleton: boolean;
}

/** The mesh again, as fitMeshOf reads it (in the fit worker). */
export function unpack(p: PackedMesh): Mesh {
  const g = new BufferGeometry();
  for (const [name, a] of Object.entries(p.attributes))
    g.setAttribute(
      name,
      a.stride === a.itemSize && a.offset === 0
        ? new BufferAttribute(a.array, a.itemSize, a.normalized)
        : new InterleavedBufferAttribute(
            new InterleavedBuffer(a.array, a.stride),
            a.itemSize,
            a.offset,
            a.normalized,
          ),
    );
  if (p.index) g.setIndex(new BufferAttribute(p.index, 1));
  const mesh = new Mesh(g);
  mesh.position.fromArray(p.position);
  mesh.quaternion.fromArray(p.quaternion);
  mesh.scale.fromArray(p.scale);
  mesh.userData.skeleton = p.skeleton;
  return mesh;
}

/** A loaded mesh's raw attributes and transform, for the worker to read (no copy here). */
export function pack(mesh: Mesh): PackedMesh {
  const g = mesh.geometry;
  const attributes: Record<string, PackedAttribute> = {};
  for (const [name, a] of Object.entries(g.attributes)) {
    attributes[name] =
      "isInterleavedBufferAttribute" in a && a.isInterleavedBufferAttribute
        ? {
            array: a.data.array,
            itemSize: a.itemSize,
            normalized: a.normalized,
            stride: a.data.stride,
            offset: a.offset,
          }
        : {
            array: a.array,
            itemSize: a.itemSize,
            normalized: a.normalized,
            stride: a.itemSize,
            offset: 0,
          };
  }
  return {
    position: mesh.position.toArray(),
    quaternion: mesh.quaternion.toArray(),
    scale: mesh.scale.toArray(),
    attributes,
    index: g.index?.array ?? null,
    skeleton: mesh.userData.skeleton === true,
  };
}
