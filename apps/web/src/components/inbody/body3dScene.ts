import { INBODY_SEGMENTS, type InBodySegment } from "@forge/engine";
import {
  AlwaysStencilFunc,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  DataTexture,
  DirectionalLight,
  DoubleSide,
  Group,
  LoadingManager,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  NotEqualStencilFunc,
  PerspectiveCamera,
  PMREMGenerator,
  Raycaster,
  RedFormat,
  ReplaceStencilOp,
  Scene,
  type Texture,
  TubeGeometry,
  Vector2,
  Vector3,
  Vector4,
  type WebGLProgramParametersWithUniforms,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { Figure } from "./Body3D.tsx";
import { fitMeshOf, pack, partIdOf, partIdsOf, setFitted } from "./body3dAsset.ts";
import {
  type Body3DManifest,
  type Body3DPart,
  type BodyNumbers,
  createFitter,
  type FitResult,
  fitBody,
  heightOf,
  RING_SITES,
  type RingSite,
  type ShoulderTarget,
  type SiteTarget,
  type Vec3,
} from "./body3dFit.ts";
import {
  BONE_COUNT,
  createPoseRig,
  FLEX_M,
  type PoseName,
  type PoseRig,
  type PoseTarget,
  type PoseWeights,
  poseBody,
  poseBones,
  poseJoints,
  poseLayer,
  poseTarget,
  turnPose,
} from "./body3dPose.ts";
import { partTints, ringNormal, scaledRing, type WeekShares } from "./week3d.ts";

/**
 * Body3D's anatomical body, loaded only when it shows, so three.js and the 6 MB model stay out of
 * the main bundle and off every other screen: the écorché sculpt by Diego Luján García (CC BY 4.0,
 * public/body3d, built by tools/body3d) in its own colour and normal maps, sized to the owner by
 * body3dFit.ts (profile height, the 10 tape girths, the InBody segments), under a translucent skin
 * shell at the tape girth. The sculpt always shows in its own colours (the source's look), fibres
 * and tendons as painted: in muscle mode the shell draws only each InBody segment's outline in its
 * band's colour; in fat mode it shows as a thin envelope round the muscles, a pale film denser for
 * more fat, the band's colour on its edge. A tap names the muscle under it, or the girth of the
 * tape ring beside it. Frames run only while something moves: a drag, a pinch, the glide after a
 * flick, or one slow turn when first seen; never off screen or in a hidden tab.
 */

/** Solid "#rrggbb" colours: each segment's, and the neutral of the head and neck. */
export interface SceneColours {
  segments: Record<InBodySegment, string>;
  neutral: string;
  /** Each segment's band, 0 under, 1 normal, 2 over (null: no readings, all neutral). */
  levels: Record<InBodySegment, 0 | 1 | 2> | null;
}

/** What the body shows: the scan's view, its colours, and the page's light or dark. */
export interface SceneLook {
  mode: "lean" | "fat";
  colours: SceneColours;
  dark: boolean;
  /**
   * What shows: the muscles (the default), the skeleton under a faint film of them, or the muscles
   * as the week's training map (grey, each trained group in the `week` colour).
   */
  layer?: "muscle" | "skeleton" | "week";
  /** A tape ring's own colour, "#rrggbb": its grade against the site's standard. Others are plain. */
  rings?: Partial<Record<RingSite, string>>;
  /**
   * A site under its standard: how far out the standard's lower edge lies (lowCm / cm), drawn as a
   * faint see-through band round the site's own ring. A mark only: a tap never picks it.
   */
  edges?: Partial<Record<RingSite, number>>;
  /** The week layer: each group's share of its sets done, and the colour a trained muscle takes. */
  week?: { shares: WeekShares; colour: string };
}

/**
 * The figure as drawn now, row by row across the box: where it starts and ends, px; null where it
 * is not. What a callout needs to stay off the body.
 */
export interface BodyRows {
  rowPx: number;
  rows: Array<[from: number, to: number] | null>;
}

/** What a tap found, with where it landed in the box (px) and the figure there and then. */
export type Pick = { x: number; y: number; body?: BodyRows } & (
  | { kind: "part"; part: Body3DPart }
  | {
      kind: "site";
      site: RingSite;
      /** What the site was sized to: the girth, and whether it came from the tape. */
      target: SiteTarget | ShoulderTarget;
      /** The model's own tape reading there, cm. */
      cm: number;
      /** The ring's points furthest left and right on the screen. */
      ends?: { left: [x: number, y: number]; right: [x: number, y: number] };
    }
);

/** Both layers fitted to a body's numbers, as fitBody gives them. */
export type BodyFit = ReturnType<typeof fitBody>;

/** The model as loaded once per page: the manifest, the meshes and their fit. */
export interface BodyAssets {
  manifest: Body3DManifest;
  /** The sculpt's meshes, then the skeleton's: one list, fitted and posed together. */
  muscle: Mesh[];
  /** The skeleton file's meshes (the tail of `muscle`): drawn only while the skeleton shows. */
  skeleton?: Mesh[];
  skin: Mesh[];
  /** Every part by its id (the _part attribute's first channel). */
  parts: Map<number, Body3DPart>;
  /** Both layers fitted to these numbers, off the main thread where workers run. */
  fit: (numbers: BodyNumbers) => Promise<BodyFit>;
  /** The poses' skin weights, worked out once, the first time a pose is chosen. */
  pose: () => Promise<PoseRig>;
}

export interface SceneInput {
  /** A canvas of the caller's, with its WebGL 2 context (three.js needs 2). */
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  /** The figure's box: its size, the surface to drag, and where the canvas goes. */
  box: HTMLElement;
  /** The flat figure: its framing and label anchors, for a 172 cm body. */
  figure: Figure;
  /** A segment's HTML label, placed over its anchor at each frame; null when not shown. */
  label: (segment: InBodySegment) => HTMLElement | null;
  /**
   * The GPU dropped the context and it did not come back (a second loss within a minute, or no
   * restore within 5 s in view): the caller draws the flat figure instead.
   */
  onLost: () => void;
  /** The model's download so far, 0 to 1. */
  onProgress?: (share: number) => void;
  /** A tap's find, or null when it found nothing or the view moved on. */
  onPick?: (pick: Pick | null) => void;
  /** The model; loadBodyAssets() unless a test hands in its own. */
  assets?: Promise<BodyAssets>;
}

export interface Body3DScene {
  /** Settles once the model is loaded and fitted to the first numbers; fails if it cannot load. */
  ready: Promise<void>;
  /** Colours the body (new data, mode, or light/dark) and draws it. Nothing shows before. */
  update(look: SceneLook): void;
  /** Sizes the body to these numbers (again only when they change). */
  fit(numbers: BodyNumbers): void;
  /**
   * Picks a tape site as a tap on its ring would (its callout through onPick, at the ring's
   * nearest point to the viewer), or lets the pick go (null): the site buttons under the figure.
   */
  selectSite(site: RingSite | null): void;
  /** Turns the body to a pose, a view only: every tape and number stays the standing fit's. */
  setPose(name: PoseName): void;
  dispose(): void;
}

const BASE = `${import.meta.env.BASE_URL}body3d/`;
// Degrees, vertical. A long lens from far away: close up, a wide one bends the body (big head, curved
// trunk), which the owner saw.
const FOV = 14;
const TURN_MS = 7000; // the one slow turn when first seen
const RAD_PER_PX = 0.012; // a drag across a phone's card turns it about half way round
const GLIDE_MS = 320; // how fast a flick's spin dies down
const MAX_SPIN = 0.0125; // radians per ms: two turns a second
const SLOP_PX = 8; // travel before a touch turns or pans: less is a tap or a scroll
const TAP_MS = 400; // a longer press is not a tap
const RING_PX = 8; // a tap this close to a tape ring picks its girth (about 3 cm at full view)
const RING_M = 0.0014; // a tape ring's half thickness
const EDGE_M = 0.012; // a standard's lower edge: how tall its band stands, across the tape's plane
const EDGE_OPACITY = 0.32;
const EDGE_ORDER = 3; // drawn over the fat shell it stands outside of (the film is 2)
const TAPE_ORDER = 4; // and the tapes over it
const FIT_MS = 60_000; // a fit (the first waits on the worker building its fitters) that takes longer has failed
/** The fat shell's opacity face on and at the silhouette, by fat band (under, normal, over). */
const SHELL = [
  [0.06, 0.35],
  [0.08, 0.75],
  [0.15, 0.92],
] as const;
const LINE_PX = 1.25; // the segment outline's width, css px
const GUTTER_PX = 6; // a label's gap to the box's edge
const ROW_PX = 8; // how fine BodyRows reads the figure
const LOST_MS = 5000; // in view, how long a lost context may take to come back
const LOST_AGAIN_MS = 60_000; // a second loss this soon: give up
const BURIED_M = 0.06; // a bone this far behind the skin under the finger is not what was tapped
const MAX_ZOOM = 6; // close enough for a hand or the face to fill the card
const REF_HEIGHT_M = 1.72; // the flat figure's height: its anchors and framing scale from it
const POSE_MS = 400; // the turn between standing and a pose
const POSE_VIA_MS = 600; // from one pose to another, by way of standing
const PEEL_MS = 450; // a layer peeled away or laid back
/** Where labels go in a pose so an arm never crosses them, height (m): the arms leave the gutters' room elsewhere. */
const POSE_LABEL_Y: Partial<Record<PoseName, Partial<Record<InBodySegment, number>>>> = {
  biceps: { trunk: 0.77 },
  lats: { leftArm: 0.78, rightArm: 0.78 },
};

// ------------------------------------------------------------------------------------------------
// The model, loaded and prepared once per page: StrictMode's second mount and every return to the
// InBody screen reuse it (each mount fits it afresh from the rest shapes the fitters keep).

let loading: Promise<BodyAssets> | null = null;
const progress = new Set<(share: number) => void>();
const CACHE_PREFIX = "body3d-";

/** The manifest, fresh when the network answers, else the copy kept with the last bundle. */
export async function readManifest(): Promise<Body3DManifest> {
  const url = `${BASE}body3d.json`;
  try {
    const r = await fetch(url, { cache: "no-cache" });
    if (!r.ok) throw new Error(`body3d.json: ${r.status}`);
    return (await r.json()) as Body3DManifest;
  } catch (error) {
    if (typeof caches !== "undefined")
      for (const name of await caches.keys()) {
        if (!name.startsWith(CACHE_PREFIX)) continue;
        const kept = await (await caches.open(name)).match(url);
        if (kept) return (await kept.json()) as Body3DManifest;
      }
    throw error;
  }
}

/**
 * The bundle's files through Cache Storage, in a cache named by the build's version (a new build is
 * a new cache: old and new files never mix), as blob URLs for the loaders: downloaded once, they
 * work offline and cost no bytes on later launches. Null where there is no Cache Storage: the
 * loaders then fetch as usual. Older bundles' caches go once this one is in.
 */
export async function cachedFiles(manifest: Body3DManifest): Promise<Map<string, string> | null> {
  const { bundle } = manifest;
  if (!bundle || typeof caches === "undefined") return null;
  let cache: Cache;
  try {
    cache = await caches.open(CACHE_PREFIX + bundle.version);
  } catch {
    return null; // private mode, or storage refused
  }
  const files = Object.entries(bundle.sizes);
  const total = files.reduce((n, [, size]) => n + size, 0);
  let got = 0;
  const report = (bytes: number) => {
    got += bytes;
    for (const f of progress) f(Math.min(got / total, 1));
  };
  const urls = new Map<string, string>();
  await Promise.all(
    files.map(async ([file, size]) => {
      const url = `${BASE}${file}`;
      let blob = await (await cache.match(url))?.blob();
      if (blob) report(size);
      else {
        const r = await fetch(`${url}?v=${bundle.version}`);
        if (!r.ok || !r.body) throw new Error(`${file}: ${r.status}`);
        const chunks: Uint8Array<ArrayBuffer>[] = [];
        const reader = r.body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          report(value.length);
        }
        blob = new Blob(chunks, { type: r.headers.get("content-type") ?? "" });
        // A full disk costs the next launch a download, not this one its body.
        await cache.put(url, new Response(blob)).catch(() => {});
      }
      urls.set(new URL(url, location.href).href, URL.createObjectURL(blob));
    }),
  );
  await cache.put(`${BASE}body3d.json`, Response.json(manifest)).catch(() => {});
  for (const name of await caches.keys())
    if (name.startsWith(CACHE_PREFIX) && name !== CACHE_PREFIX + bundle.version)
      await caches.delete(name);
  return urls;
}

/** The model's files from public/body3d, its meshes prepared for the fit. */
export function loadBodyAssets(): Promise<BodyAssets> {
  loading ??= (async () => {
    const manifest = await readManifest();
    const urls = await cachedFiles(manifest);
    // The loaders ask for the files by their usual paths (the .glb names its maps relative to its
    // own); the manager hands them the blobs.
    const manager = new LoadingManager();
    manager.setURLModifier((url) => urls?.get(new URL(url, location.href).href) ?? url);
    const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
    const [muscleGltf, skinGltf, skeletonGltf] = await Promise.all([
      loader.loadAsync(`${BASE}${manifest.files.muscle}`),
      loader.loadAsync(`${BASE}${manifest.files.skin}`),
      manifest.files.skeleton ? loader.loadAsync(`${BASE}${manifest.files.skeleton}`) : null,
    ]);
    for (const blob of urls?.values() ?? []) URL.revokeObjectURL(blob);
    const meshesOf = (root: Group) => {
      const out: Mesh[] = [];
      root.traverse((o) => {
        if (o instanceof Mesh) out.push(o);
      });
      return out;
    };
    const sculpt = meshesOf(muscleGltf.scene);
    const skeleton = skeletonGltf ? meshesOf(skeletonGltf.scene) : [];
    const muscle = [...sculpt, ...skeleton];
    const skin = meshesOf(skinGltf.scene);
    for (const m of muscle) m.material = muscleMaterial(m.material as MeshStandardMaterial);
    SHARED.uFibreRange.value = manifest.detail?.fibreRange ?? 1;
    // The maps stay sharp on surfaces seen at a slant (the flanks, a turned arm).
    for (const m of muscle) {
      const { map, normalMap } = m.material as MeshStandardMaterial;
      if (map) map.anisotropy = 8;
      if (normalMap) normalMap.anisotropy = 8;
    }
    markKinds(manifest, sculpt, skeleton);
    for (const m of skin) m.material = SKIN_MATERIAL;
    // The fit deforms vertices beyond any bounds the loader computed; culling buys nothing on one
    // body that always fills the view.
    for (const m of [...muscle, ...skin]) m.frustumCulled = false;
    const fit = fitterFor(manifest, muscle, skin);
    return {
      manifest,
      muscle,
      skeleton,
      skin,
      parts: new Map(manifest.parts.map((p) => [p.id, p])),
      fit,
      pose: fit.pose,
    };
  })();
  // A failed load (offline on a first visit) is tried again next time.
  forget(loading);
  return loading;
}

const SOFT = 0; // muscle, tendon and the rest: a faint film while the skeleton shows
const BONE = 1; // bone and cartilage: what the skeleton view draws
const STAND_IN = 2; // a sculpt bone the skeleton file replaces: muscle view only

/**
 * Each vertex's kind (the _kind attribute), for the skeleton view: the shaders keep or drop a
 * fragment by it, and a tap finds bones by it. The skeleton file's meshes are all bone; they stay
 * hidden until the skeleton shows, so the sculpt alone looks as it always did.
 */
function markKinds(manifest: Body3DManifest, sculpt: Mesh[], skeleton: Mesh[]) {
  const standIn = new Set(skeleton.length ? (manifest.skeleton?.replaces ?? []) : []);
  const kinds = manifest.parts.map((p) =>
    standIn.has(p.id) ? STAND_IN : p.kind === "bone" || p.kind === "cartilage" ? BONE : SOFT,
  );
  for (const m of sculpt) {
    const part = m.geometry.getAttribute("_part");
    const kind = new Uint8Array(part.count);
    for (let v = 0; v < part.count; v++) kind[v] = kinds[part.getX(v)] ?? SOFT;
    m.geometry.setAttribute("_kind", new BufferAttribute(kind, 1));
  }
  for (const m of skeleton) {
    const n = m.geometry.getAttribute("position").count;
    m.geometry.setAttribute("_kind", new BufferAttribute(new Uint8Array(n).fill(BONE), 1));
    m.userData.skeleton = true;
    m.visible = false;
  }
}

/** A load, or its fit worker, failed: the next mount starts afresh instead of reusing it. */
function forget(failed: Promise<BodyAssets>) {
  failed.catch(() => {
    if (loading === failed) loading = null;
  });
}

/**
 * The fit as a function of the numbers: in a worker of its own (reading the meshes, building the
 * fitters and fitting cost up to half a second apiece on a Mac, which would freeze a phone's page
 * for seconds), or here where there are no workers (tests). Call before the first fit changes
 * the meshes: both read the rest shapes.
 */
export function fitterFor(
  manifest: Body3DManifest,
  muscle: Mesh[],
  skin: Mesh[],
): ((numbers: BodyNumbers) => Promise<BodyFit>) & { pose: () => Promise<PoseRig> } {
  const { rig, parts } = manifest;
  const bones = manifest.skeleton?.joints;
  if (typeof Worker === "undefined") {
    const restMuscle = muscle.map(fitMeshOf);
    const ids = muscle.map(partIdsOf);
    const fitters = {
      muscle: createFitter(rig, restMuscle),
      skin: createFitter(rig, skin.map(fitMeshOf)),
    };
    let rigged: Promise<PoseRig> | null = null;
    return Object.assign(async (numbers: BodyNumbers) => fitBody(rig, fitters, numbers), {
      pose: () => {
        rigged ??= Promise.resolve(createPoseRig(rig, parts, restMuscle, ids, bones));
        return rigged;
      },
    });
  }
  const worker = new Worker(new URL("./body3dFit.worker.ts", import.meta.url), { type: "module" });
  const waiting = new Map<number, { resolve: (r: never) => void; reject: (e: Error) => void }>();
  let next = 0;
  // A worker that failed once (it could not load, or ran out of memory building the fitters) is
  // done: every fit after it fails at once, and the next mount loads the model again.
  let dead: Error | null = null;
  const fail = (error: Error) => {
    dead = error;
    worker.terminate();
    loading = null;
    for (const w of waiting.values()) w.reject(error);
    waiting.clear();
  };
  worker.onmessage = (
    e: MessageEvent<{ id: number; result?: BodyFit; pose?: PoseRig; error?: string }>,
  ) => {
    const w = waiting.get(e.data.id);
    waiting.delete(e.data.id);
    const answer = e.data.result ?? e.data.pose;
    if (answer) w?.resolve(answer as never);
    else w?.reject(new Error(e.data.error ?? "body3d fit failed"));
  };
  worker.onerror = () => fail(new Error("body3d fit worker failed"));
  worker.postMessage({
    type: "init",
    rig,
    parts,
    joints: bones,
    muscle: muscle.map(pack),
    skin: skin.map(pack),
  });
  const ask = <T>(message: { type: "fit"; numbers: BodyNumbers } | { type: "pose" }) =>
    new Promise<T>((resolve, reject) => {
      if (dead) return reject(dead);
      const id = next++;
      const timer = setTimeout(() => fail(new Error("body3d fit timed out")), FIT_MS);
      waiting.set(id, {
        resolve: ((r: T) => {
          clearTimeout(timer);
          resolve(r);
        }) as (r: never) => void,
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      });
      worker.postMessage({ ...message, id });
    });
  let rigged: Promise<PoseRig> | null = null;
  return Object.assign((numbers: BodyNumbers) => ask<BodyFit>({ type: "fit", numbers }), {
    pose: () => {
      rigged ??= ask<PoseRig>({ type: "pose" });
      return rigged;
    },
  });
}

// ------------------------------------------------------------------------------------------------
// Materials. One set of uniforms, shared by every patched material: only one body shows at a time.

const SHARED = {
  /** Each segment code's colour (0 trunk, 1–4 the limbs as body3dFit's LIMBS, 5 head and neck). */
  uTint: { value: Array.from({ length: 6 }, () => new Color()) },
  /** The outline's width, css px. It thins away closer in, as the labels go. */
  uLine: { value: 0 },
  /** The box's size, css px. */
  uBox: { value: new Vector2(1, 1) },
  /** The fitted wrist's and ankle's heights, m: hands and feet take no outline. */
  uEnds: { value: new Vector2() },
  /** The tapped part's id, -1 for none, and the colour it takes. */
  uSel: { value: -1 },
  uSelColour: { value: new Color() },
  /** Each segment code's fat shell opacity, face on and at the silhouette. */
  uShell: { value: Array.from({ length: 6 }, () => new Vector2()) },
  /** The fat shell's own colour, neutral whatever the band: the band shows on its edge. */
  uSkin: { value: new Color(0xeadbc8) },
  /**
   * How far the sculpt's soft parts are peeled away, 0 to 1 (at 1 they are the film, GHOST_MATERIAL,
   * and bone alone is solid). They go grain by grain as it rises.
   */
  uPeel: { value: 0 },
  /** The film's colour, and its opacity face on and at the silhouette. */
  uGhost: { value: new Color(0xd98880) },
  uGhostAlpha: { value: new Vector2(0.05, 0.5) },
  /**
   * The sculpt's baked detail: 1 draws it (fine fibres along each muscle's own, the creases'
   * occlusion, the relief's furrows and crests), 0 the maps alone. And the span its fibre
   * coordinates are stored over, metres.
   */
  uDetail: { value: 1 },
  uFibreRange: { value: 1 },
  /** Each eyeball on the fitted body: its centre and radius (0: none), and its part id. */
  uEye: { value: [new Vector4(), new Vector4()] },
  uEyePart: { value: new Vector2(-1, -1) },
  /** 1 while posed or on the way. At 0 the shaders draw the fit untouched. */
  uPosed: { value: 0 },
  /** Every bone's dual quaternion: rotation, dual part. */
  uBones: { value: new Float32Array(8 * BONE_COUNT) },
  /** How far the flexed shapes go, metres at the attribute's full scale: biceps, lats. */
  uFlex: { value: new Vector2() },
  /**
   * The week layer: 1 while it shows, the colour of a trained muscle, and one texel per part id
   * (week3d.ts partTints: 0 grey, else the colour's strength).
   */
  uWeek: { value: 0 },
  uWeekColour: { value: new Color() },
  uWeekMap: { value: weekMap(new Uint8Array(1)) },
};

/** A row of bytes as a texture read by part id (texelFetch: no filtering, no flip). */
function weekMap(bytes: Uint8Array): DataTexture {
  const map = new DataTexture(bytes, bytes.length, 1, RedFormat);
  map.needsUpdate = true;
  return map;
}

/** The pose's skinning, the sum poseLayer does on the CPU. _bone* are absent until a first pose. */
const POSE_VERTEX = `
attribute vec4 _boneIndex;
attribute vec4 _boneWeight;
attribute vec3 _flex;
uniform float uPosed;
uniform vec4 uBones[${2 * BONE_COUNT}];
uniform vec2 uFlex;
vec4 poseQ = vec4(0.0, 0.0, 0.0, 1.0);
vec4 poseD = vec4(0.0);
void poseBlend() {
  if (uPosed < 0.5) return;
  vec4 q0 = uBones[2 * int(_boneIndex.x)];
  vec4 r = vec4(0.0);
  vec4 d = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    float w = _boneWeight[i];
    if (w <= 0.0) continue;
    int b = 2 * int(_boneIndex[i]);
    float s = dot(q0, uBones[b]) < 0.0 ? -w : w;
    r += s * uBones[b];
    d += s * uBones[b + 1];
  }
  float l = length(r);
  poseQ = r / l;
  poseD = d / l;
}
vec3 poseDir(vec3 v) {
  return v + 2.0 * cross(poseQ.xyz, cross(poseQ.xyz, v) + poseQ.w * v);
}
vec3 posePoint(vec3 p) {
  return poseDir(p) + 2.0 * (poseQ.w * poseD.xyz - poseD.w * poseQ.xyz + cross(poseQ.xyz, poseD.xyz));
}`;

/** The segment code and part id of each vertex, to the fragment, unblended. */
function withPart(shader: WebGLProgramParametersWithUniforms) {
  Object.assign(shader.uniforms, SHARED);
  shader.vertexShader = shader.vertexShader
    .replace(
      "#include <common>",
      "#include <common>\nattribute vec2 _part;\nattribute float _kind;\nflat varying vec2 vPart;\nflat varying float vKind;",
    )
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPart = _part;\nvKind = _kind;");
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <common>",
    `#include <common>
flat varying vec2 vPart;
flat varying float vKind;
uniform float uPeel;
uniform vec3 uGhost;
uniform vec2 uGhostAlpha;
uniform vec3 uTint[6];
uniform float uSel;
uniform vec3 uSelColour;
uniform vec2 uShell[6];
uniform vec3 uSkin;`,
  );
}

/**
 * Fine muscle fibres, drawn from the baked fibre coordinates (x across the fibres, y along them,
 * metres): four sizes of strand, from 5 mm bundles down to 0.26 mm threads, each a cell of value
 * noise fifty times as long as it is wide, each fading out before its cells shrink to a pixel (so nothing shimmers far away
 * and more appears the closer the view). Returns the summed height; weight is how much of it is in.
 */
const FIBRE_FRAGMENT = `
varying vec2 vFibre;
varying vec4 vShade;
uniform float uDetail;
float fibreHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float fibreNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(fibreHash(i), fibreHash(i + vec2(1.0, 0.0)), f.x),
    mix(fibreHash(i + vec2(0.0, 1.0)), fibreHash(i + vec2(1.0, 1.0)), f.x),
    f.y);
}
float fibreStrands(vec2 c, out float weight) {
  float across = fwidth(c.x);
  float height = 0.0;
  float frequency = 190.0;
  float gain = 0.8;
  weight = 0.0;
  for (int octave = 0; octave < 4; octave++) {
    float a = gain * (1.0 - smoothstep(0.3, 0.75, across * frequency));
    if (a > 0.002) {
      height += a * fibreNoise(vec2(c.x * frequency, c.y * frequency * 0.02 + 13.7 * float(octave)));
      weight += a;
    }
    frequency *= 2.7;
    gain *= octave == 0 ? 1.25 : 0.55;
  }
  return height;
}`;

/**
 * The sculpt's own material, its colour and normal maps untouched. While a part is tapped, it
 * leans to a colour far from the sculpt's reds, its light and dark (its fibres) kept, and the rest
 * of the body goes a little greyer, so the pick reads at a glance in light and dark.
 */
/** The pose in a material's vertex shader (after withPart): positions, normals and tangents skinned. */
function withPose(shader: WebGLProgramParametersWithUniforms) {
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", `#include <common>\n${POSE_VERTEX}`)
    .replace("void main() {", "void main() {\n  poseBlend();")
    .replace(
      "#include <beginnormal_vertex>",
      `#include <beginnormal_vertex>
if (uPosed > 0.5) {
  objectNormal = poseDir(objectNormal);
  #ifdef USE_TANGENT
  objectTangent = poseDir(objectTangent);
  #endif
}`,
    )
    .replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
if (uPosed > 0.5) {
  int poseSeg = int(_part.y + 0.5);
  float poseFlex = poseSeg == 1 || poseSeg == 2 ? uFlex.x : poseSeg == 0 ? uFlex.y : 0.0;
  transformed = posePoint(transformed + _flex * poseFlex);
}`,
    );
}

function muscleMaterial(material: MeshStandardMaterial): MeshStandardMaterial {
  material.onBeforeCompile = (shader) => {
    withPart(shader);
    withPose(shader);
    // The skeleton view keeps bone alone: muscle goes to the film, a stand-in to the bone it stood for.
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vRest;
attribute vec2 _fibre;
attribute vec4 _shade;
uniform float uFibreRange;
varying vec2 vFibre;
varying vec4 vShade;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
vRest = position;
// Metres across and along the muscle's fibres; a mesh without the attribute (the bones) gets a
// zero mask in _shade, so its value here is never read.
vFibre = (_fibre - 0.5) * uFibreRange;
vShade = _shade;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vRest;
uniform vec4 uEye[2];
uniform vec2 uEyePart;
uniform float uWeek;
uniform vec3 uWeekColour;
uniform sampler2D uWeekMap;
${FIBRE_FRAGMENT}`,
      )
      // The fibres and the relief, on the colour: strands a little lighter than the gaps between
      // them, furrows darker and a deeper red, crests lifted. Tendon and bone (not red) keep theirs.
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
float tissue = smoothstep(0.08, 0.3, diffuseColor.r - diffuseColor.g);
// Tendon has fibres too, finer to the eye: the ivory ends of a muscle take the strands at a third.
float fibreMask = vShade.a * mix(0.35, 1.0, tissue) * uDetail;
float fibreWeight = 0.0;
float fibreHeight = fibreMask > 0.004 ? fibreStrands(vFibre, fibreWeight) : 0.0;
float fibreStrand = fibreWeight > 0.0 ? fibreHeight / fibreWeight : 0.5;
float groove = vShade.g * uDetail;
float ridge = vShade.b * uDetail;
diffuseColor.rgb *= 1.0 + fibreMask * min(fibreWeight, 1.0) * (fibreStrand - 0.5) * 0.42;
diffuseColor.rgb *= mix(vec3(1.0), vec3(0.74, 0.62, 0.62), groove * (0.45 + 0.55 * tissue));
diffuseColor.rgb *= 1.0 + 0.1 * ridge;`,
      )
      // A strand catches the light, a gap does not; a furrow is duller still.
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
roughnessFactor = clamp(
  roughnessFactor + fibreMask * min(fibreWeight, 1.0) * (0.5 - fibreStrand) * 0.3 + 0.2 * groove,
  0.05, 1.0);`,
      )
      // The strands as relief (a quarter of a millimetre high), on top of the sculpt's normal map:
      // the height's slope across the screen, turned into the surface (Mikkelsen's bump mapping, on
      // true lengths, so the relief keeps its depth at any zoom).
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
if (fibreMask > 0.004 && fibreWeight > 0.0) {
  float lift = fibreHeight * fibreMask * 0.00026;
  vec3 dpx = dFdx(-vViewPosition);
  vec3 dpy = dFdy(-vViewPosition);
  vec3 r1 = cross(dpy, normal);
  vec3 r2 = cross(normal, dpx);
  float det = dot(dpx, r1);
  vec3 slope = sign(det) * (dFdx(lift) * r1 + dFdy(lift) * r2);
  normal = normalize(abs(det) * normal - slope);
}`,
      )
      // The creases between the muscles: less of the room's light, and a little less of the lamps'.
      .replace(
        "#include <aomap_fragment>",
        `#include <aomap_fragment>
{
  float open = 1.0 - 0.9 * vShade.r * uDetail;
  reflectedLight.indirectDiffuse *= open;
  reflectedLight.indirectSpecular *= open * open;
  reflectedLight.directDiffuse *= mix(1.0, open, 0.4);
  reflectedLight.directSpecular *= mix(1.0, open, 0.6);
}`,
      )
      .replace(
        "void main() {",
        `void main() {
  // The sculpt's soft parts and its stand-in bones go grain by grain as they are peeled away (a
  // fixed grain per pixel, so nothing shimmers). Bone stays.
  if (abs(vKind - 1.0) > 0.5 && uPeel > 0.0) {
    float grain = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453);
    if (grain < uPeel) discard;
  }`,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      `#include <emissivemap_fragment>
// The week layer: every part loses its own colour and keeps its light and dark (its fibres), and a
// muscle trained this week takes the training colour, the more of its week done the fuller.
if (uWeek > 0.5) {
  float done = texelFetch(uWeekMap, ivec2(int(vPart.x + 0.5), 0), 0).r;
  float grey = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  // The grey lifts the dark reds to a mid grey and holds the ivory of tendon and bone under white,
  // so neither is lost on a white card.
  vec3 plain = vec3(0.7 * pow(grey, 0.6));
  vec3 trained = uWeekColour * min(0.25 + 2.6 * grey, 1.3);
  // One set already reads as trained (a fifth of the colour); the rest comes slowly at first, so a
  // quarter, a half and the whole of a week can be told apart.
  diffuseColor.rgb = done > 0.0 ? mix(plain, trained, mix(0.22, 1.0, pow(done, 1.3))) : plain;
}
// The sculpt's eyeballs are blank spheres: an iris and a pupil looking straight ahead, drawn where
// the sphere faces front (an iris of 13 mm and a pupil of 4.5 mm on this sculpt's 2 cm eyeball).
for (int eye = 0; eye < 2; eye++) {
  if (uEye[eye].w > 0.0 && abs(vPart.x - uEyePart[eye]) < 0.5) {
    float facing = normalize(vRest - uEye[eye].xyz).z;
    float iris = smoothstep(0.938, 0.946, facing);
    float ring = 1.0 - smoothstep(0.946, 0.962, facing);
    vec3 colour = mix(vec3(0.33, 0.2, 0.1), vec3(0.12, 0.07, 0.03), ring);
    colour = mix(colour, vec3(0.015), smoothstep(0.9915, 0.9935, facing));
    diffuseColor.rgb = mix(diffuseColor.rgb, colour, iris);
  }
}
if (uSel >= 0.0) {
  if (abs(vPart.x - uSel) < 0.5) {
    float rim = pow(1.0 - abs(dot(normalize(nonPerturbedNormal), normalize(vViewPosition))), 2.2);
    diffuseColor.rgb = mix(diffuseColor.rgb, uSelColour, 0.5);
    totalEmissiveRadiance += uSelColour * (0.05 + 0.4 * rim);
  } else if (uWeek < 0.5) {
    // Not on the week layer: its grey and blue are what it says, and stay as they are.
    float grey = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(grey), 0.35);
  }
}`,
    );
  };
  material.customProgramCacheKey = () => "body3d-muscle";
  return material;
}

const BONE_STENCIL = 2; // what a drawn bone leaves in the stencil (the outlines use 1)

/**
 * The muscles while the skeleton shows: the sculpt's soft parts as a faint film, denser toward the
 * silhouette, so the bones read through them and the body's outline stays. It takes the pose.
 */
const GHOST_MATERIAL = (() => {
  const m = new MeshStandardMaterial({
    roughness: 0.6,
    metalness: 0,
    transparent: true,
    depthWrite: false,
    // Never over a bone (the bones mark the stencil, see layers()): the film shows round them.
    stencilWrite: true,
    stencilFunc: NotEqualStencilFunc,
    stencilRef: BONE_STENCIL,
  });
  m.onBeforeCompile = (shader) => {
    withPart(shader);
    withPose(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "void main() {\n  if (vKind > 0.5) discard;")
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
{
  float edge = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
  diffuseColor.rgb = uGhost;
  diffuseColor.a = mix(uGhostAlpha.x, uGhostAlpha.y, edge * edge * edge) * uPeel;
}`,
      );
  };
  m.customProgramCacheKey = () => "body3d-ghost";
  return m;
})();

/**
 * The fat-and-skin shell at the tape girth, fat mode's envelope: a see-through pale neutral film
 * face on, denser toward the silhouette, both by the segment's fat band. Whatever the band, the
 * muscles keep their colours under it: fat inside its range never tints them.
 */
const SKIN_MATERIAL = (() => {
  const m = new MeshStandardMaterial({
    roughness: 0.45,
    metalness: 0,
    transparent: true,
    depthWrite: false,
  });
  m.onBeforeCompile = (shader) => {
    withPart(shader);
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <emissivemap_fragment>",
      `#include <emissivemap_fragment>
{
  int seg = int(vPart.y + 0.5);
  float edge = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
  diffuseColor.rgb = uSkin;
  diffuseColor.a = mix(uShell[seg].x, uShell[seg].y, edge * edge);
}`,
    );
  };
  m.customProgramCacheKey = () => "body3d-skin";
  return m;
})();

/**
 * Each segment's outline in its band's colour: the skin shell's back faces, pushed out a constant
 * width on the screen (the classic inverted hull), drawn only outside the shell's own silhouette
 * (OUTLINE_MASK marks it in the stencil, or they would show through the gaps between the muscles):
 * one clean line of even width, nowhere on the sculpt. None on the head and neck, the hands or the
 * feet: no segment's reading is about them, and their folds would be nothing but line.
 */
const OUTLINE_MASK = new MeshBasicMaterial({
  colorWrite: false,
  depthWrite: false,
  depthTest: false,
  stencilWrite: true,
  stencilFunc: AlwaysStencilFunc,
  stencilRef: 1,
  stencilZPass: ReplaceStencilOp,
});
const OUTLINE_MATERIAL = (() => {
  const m = new MeshBasicMaterial({
    side: BackSide,
    toneMapped: false,
    stencilWrite: true,
    stencilFunc: NotEqualStencilFunc,
    stencilRef: 1,
  });
  m.onBeforeCompile = (shader) => {
    withPart(shader);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform float uLine;\nuniform vec2 uBox;\nuniform vec2 uEnds;",
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
{
  // The line tapers away over the last centimetres to the wrist or the ankle.
  int seg = int(_part.y + 0.5);
  float end = seg == 1 || seg == 2 ? uEnds.x : seg == 3 || seg == 4 ? uEnds.y : -1.0;
  vec2 out2 = (projectionMatrix * modelViewMatrix * vec4(normal, 0.0)).xy;
  float l = length(out2);
  if (l > 0.0)
    gl_Position.xy += out2 / l * uLine * smoothstep(end, end + 0.05, position.y) * 2.0 / uBox * gl_Position.w;
}`,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
{
  int seg = int(vPart.y + 0.5);
  if (seg == 5) discard;
  diffuseColor.rgb = uTint[seg];
}`,
    );
  };
  m.customProgramCacheKey = () => "body3d-outline";
  return m;
})();

// Every tape is drawn with the see-through things and last of them (TAPE_ORDER), solid or not: a
// standard's edge stands in front of its tape, and its film must not dull the tape's colour.
const RING_MATERIAL = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 });
const RING_PICKED = new MeshBasicMaterial({ color: 0xffffff, transparent: true });
/** A graded ring's material, one per colour (a handful: the grades' tokens in light and dark). */
const RING_GRADED = new Map<string, MeshBasicMaterial>();
function gradedRing(colour: string): MeshBasicMaterial {
  let m = RING_GRADED.get(colour);
  if (!m) {
    m = new MeshBasicMaterial({ color: colour, transparent: true });
    RING_GRADED.set(colour, m);
  }
  return m;
}

/**
 * A standard's lower edge: a faint film, plain whatever the site's grade (the grade is the tape's
 * colour; this is only where the standard begins). Outside the body's outline its far wall shows
 * through the near one, so it reads strongest just where it stands clear of the body.
 */
const EDGE_MATERIAL = new MeshBasicMaterial({
  color: 0xffffff,
  transparent: true,
  opacity: EDGE_OPACITY,
  side: DoubleSide,
  depthWrite: false,
});

/**
 * A band standing on a closed path, half its height to either side along the path's own normal: its
 * outline from any side is the path's, which a tube's (wider by its radius) is not.
 */
function band(path: Vector3[], normal: Vec3, height: number): BufferGeometry {
  const n = path.length;
  const position = new Float32Array(6 * n);
  const index: number[] = [];
  const half = new Vector3(...normal).multiplyScalar(height / 2);
  path.forEach((p, i) => {
    position.set([p.x + half.x, p.y + half.y, p.z + half.z], 6 * i);
    position.set([p.x - half.x, p.y - half.y, p.z - half.z], 6 * i + 3);
    const [a, b] = [2 * i, 2 * ((i + 1) % n)];
    index.push(a, a + 1, b, b, a + 1, b + 1);
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(position, 3));
  g.setIndex(index);
  return g;
}

/** A closed ring's corners cut twice (Chaikin): a tape's smooth path, not the hull's polygon. */
function smoothRing(ring: Float32Array): Vector3[] {
  let pts: Vector3[] = [];
  for (let i = 0; i < ring.length; i += 3)
    pts.push(new Vector3(ring[i] ?? 0, ring[i + 1] ?? 0, ring[i + 2] ?? 0));
  for (let pass = 0; pass < 2 && pts.length >= 3; pass++)
    pts = pts.flatMap((a, i) => {
      const b = pts[(i + 1) % pts.length] ?? a;
      return [a.clone().lerp(b, 0.25), a.clone().lerp(b, 0.75)];
    });
  return pts;
}

// ------------------------------------------------------------------------------------------------

export function mountBody({
  canvas,
  gl,
  box,
  figure,
  label,
  onLost,
  onPick = () => {},
  onProgress,
  assets,
}: SceneInput): Body3DScene {
  if (onProgress) progress.add(onProgress);
  const load = assets ?? loadBodyAssets();
  // three's types still name the WebGL 1 context; since r163 it takes (and needs) WebGL 2.
  const renderer = new WebGLRenderer({
    canvas,
    context: gl as unknown as WebGLRenderingContext,
    antialias: true,
    alpha: true,
  });
  // Every pixel of a phone's screen: the fibres are finer than two a point.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 3));
  renderer.setClearColor(0x000000, 0); // the card shows through
  renderer.toneMapping = NeutralToneMapping;

  const camera = new PerspectiveCamera(FOV, 1, 1, 30);
  const scene = new Scene();
  // The light the sculpt was made under, more or less: a soft room, a warm key from the front
  // high and right, a cool rim from behind for the silhouette.
  const key = new DirectionalLight(0xfff3e8, 2.2);
  key.position.set(2.2, 3.6, 3.2);
  const rim = new DirectionalLight(0xcfe0ff, 2.2);
  rim.position.set(-2.6, 2.4, -3.2);
  const rim2 = new DirectionalLight(0xffd9bf, 1.1);
  rim2.position.set(3, 1.5, -2.5);
  scene.add(key, rim, rim2);
  let environment: Texture | null = null;

  const body = new Group();
  const shell = new Group();
  const contour = new Group();
  const rings = new Group();
  const ghost = new Group(); // the sculpt again as a film: the skeleton view's muscles
  ghost.visible = false;
  body.add(shell, contour, rings, ghost);
  // Hidden until fitted: the sculpt at its own rest girths must never show, then jump.
  body.visible = false;
  scene.add(body);

  let width = 0;
  let height = 0;
  let painted = false; // nothing is drawn before the first colours
  let lineOn = false; // readings to show: each segment outlined in its band's colour
  let contourOn = true; // standing: a pose hides the outlines
  let standing = true; // no pose drawn or on the way
  let skeletonOn = false; // the skeleton shows (look.layer)
  let layerNow: SceneLook["layer"] = "muscle"; // the layer last painted
  let edgesNow = ""; // the edges the rings were built with
  /** The peel under way from one view to the other (uPeel), and how far along it is. */
  let peeling: { from: number; to: number; t: number } | null = null;
  let look: SceneLook | null = null;
  let angle = 0; // radians about the vertical; 0 faces the viewer
  let velocity = 0; // radians per ms, while a flick glides
  let zoom = 1; // 1: the whole body; MAX_ZOOM: a hand fills the card
  const target = new Vector2(); // what the camera looks at, metres, in the body's plane
  let scale = 1; // the fitted body's height against the flat figure's
  const reduced = !window.matchMedia("(prefers-reduced-motion: no-preference)").matches;
  let turn = reduced ? 1 : 0; // the opening turn's progress; 1 = done
  let touched = false; // a finger went down: the opening turn is not started again
  // The fingers on the box: where each went down and last was.
  const fingers = new Map<number, { x0: number; y0: number; x: number; y: number; t0: number }>();
  // One finger: whether it has gone far enough to turn (or pan) and its last move's time.
  let drag: { id: number; t: number; moving: boolean } | null = null;
  // Two fingers: the zoom, the target and the fingers' spread and midpoint when the pinch began.
  let pinch: { zoom: number; target: Vector2; spread: number; mid: Vector2 } | null = null;
  let dirty = false;
  let visible = false;
  let raf = 0;
  let last = -1; // the last frame's time; -1 when the frames start again
  let disposed = false;
  let lost = false; // the GPU took the context away
  let lostAt = Number.NEGATIVE_INFINITY;
  let lostTimer: ReturnType<typeof setTimeout> | undefined;
  let model: BodyAssets | null = null;
  /** The last fit: the skin's tape readings, and both layers' rings. */
  let result: BodyFit | null = null;
  let fitted: FitResult | null = null;
  /** The rings shown: round the muscles in muscle mode (the shell is hidden), else the skin. */
  let ringSet: FitResult | null = null;
  let targets: Record<string, SiteTarget> | null = null;
  let wanted: BodyNumbers | null = null;
  let lastFit = "";
  let picked: { site: RingSite | null } = { site: null };
  // The shoulder is a ring of its own, on the skin whichever layer shows: the tape lies there.
  const ringOf = (site: RingSite) =>
    site === "shoulder" ? result?.skin?.shoulder?.ring : ringSet?.sites[site].ring;
  const readingOf = (site: RingSite) =>
    site === "shoulder" ? result?.skin?.shoulder?.cm : fitted?.sites[site].cm;
  const targetOf = (site: RingSite) => (site === "shoulder" ? result?.shoulder : targets?.[site]);
  const at = new Vector3();
  const ray = new Raycaster();
  /** What the pose works from: its weights, this fit's joints, and the choice. */
  let poseRig: PoseRig | null = null;
  let joints: Vec3[] | null = null;
  let poseName: PoseName = "stand";
  /** The pose drawn now, and a turn under way from one to the next. */
  let drawnPose: PoseTarget | null = null;
  let turning: {
    from: PoseTarget;
    to: PoseTarget;
    stand: PoseTarget;
    via: boolean;
    t: number;
  } | null = null;
  let posePassed: PoseName = "stand"; // the pose last chosen, before this one
  /** The posed sculpt the CPU reads, made when a tap needs it (three never draws these). */
  let posedCopies: Mesh[] = [];
  let posedBones: Float32Array | null = null;

  const view = () => ({ y: figure.view.y * scale, height: figure.view.height * scale });

  function place() {
    const { y, height: h } = view();
    // The fitted body stands on the floor at its own height; the camera keeps the flat figure's
    // framing, scaled. It zooms with the lens, never by moving in, so the proportions hold.
    const distance = h / 2 / Math.tan(MathUtils.degToRad(FOV / 2));
    camera.position.set(target.x, y + target.y, distance);
    camera.lookAt(target.x, y + target.y, 0);
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
  }

  /** Keeps the view on the body: at zoom 1 centred, closer in free to move as far as the edges. */
  function clampTarget() {
    const { height: h } = view();
    const free = 1 - 1 / zoom;
    const hx = ((h * width) / Math.max(height, 1) / 2) * free;
    const hy = (h / 2) * free;
    target.set(MathUtils.clamp(target.x, -hx, hx), MathUtils.clamp(target.y, -hy, hy));
  }

  function resize() {
    width = box.clientWidth;
    height = box.clientHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
    SHARED.uBox.value.set(Math.max(width, 1), Math.max(height, 1));
  }

  function draw() {
    if (!painted || !width || !height) return;
    body.rotation.y = angle;
    place();
    // The outlines read on the whole body; closer in, the sculpt alone, as the labels go.
    SHARED.uLine.value = lineOn ? LINE_PX * (1 - MathUtils.smoothstep(zoom, 1.2, 2.2)) : 0;
    contour.visible = contourOn && SHARED.uLine.value > 0.01;
    renderer.render(scene, camera);
    // Each label stands in the gutter on its segment's side of the screen, level with its anchor:
    // off the body at any turn. Side on, the segment's side is about to change: it fades out,
    // swaps gutters, then back. Close in, they would cover what the zoom is for: they fade.
    const cos = Math.cos(angle);
    const shown =
      MathUtils.smoothstep(Math.abs(cos), 0.1, 0.35) * (1 - MathUtils.smoothstep(zoom, 1.15, 1.5));
    for (const s of INBODY_SEGMENTS) {
      const el = label(s);
      if (!el) continue;
      const [x, restY] = figure.anchors[s];
      const y = POSE_LABEL_Y[poseName]?.[s] ?? restY;
      at.set(target.x, y * scale, 0).project(camera);
      const right = x * cos > 0;
      const half = el.offsetWidth / 2;
      const left = right ? width - GUTTER_PX - half : GUTTER_PX + half;
      const rise = el.offsetHeight / 2 + 2;
      const top = MathUtils.clamp(((1 - at.y) / 2) * height, rise, height - rise);
      el.style.transform = `translate(${left}px, ${top}px) translate(-50%, -50%)`;
      el.style.opacity = shown === 1 ? "" : `${shown}`;
      el.dataset.side = right ? "right" : "left";
    }
  }

  const gliding = () => !drag && !pinch && (velocity !== 0 || turn < 1);
  const wantsFrames = () =>
    visible &&
    !document.hidden &&
    !lost &&
    (dirty || gliding() || turning !== null || peeling !== null);

  /** Starts the frames again after a rest; while they run, each frame asks for the next. */
  function kick() {
    if (raf || !wantsFrames()) return;
    last = -1;
    raf = requestAnimationFrame(frame);
  }

  function frame(now: number) {
    // The first frame after a rest steps one nominal frame; the others, the time since the last.
    const dt = last < 0 ? 16 : MathUtils.clamp(now - last, 0, 50);
    last = now;
    if (!drag && !pinch && turn < 1) {
      turn = Math.min(1, turn + dt / TURN_MS);
      angle = turn < 1 ? Math.PI * (1 - Math.cos(Math.PI * turn)) : 0; // eased, once round
    } else if (!drag && !pinch && velocity) {
      angle += velocity * dt;
      velocity *= Math.exp(-dt / GLIDE_MS);
      if (Math.abs(velocity) < 2e-5) velocity = 0;
    }
    if (peeling) {
      peeling.t = Math.min(1, peeling.t + dt / PEEL_MS);
      const k = peeling.t * peeling.t * (3 - 2 * peeling.t);
      SHARED.uPeel.value = peeling.from + k * (peeling.to - peeling.from);
      if (peeling.t >= 1) peeling = null;
      layers();
    }
    if (turning) {
      turning.t = Math.min(1, turning.t + dt / (turning.via ? POSE_VIA_MS : POSE_MS));
      const { from, to, stand, via, t } = turning;
      showPose(turnPose(from, to, stand, via, poseName === "stand", t));
      if (turning.t >= 1) settlePose();
    }
    dirty = false;
    draw();
    raf = wantsFrames() ? requestAnimationFrame(frame) : 0;
  }

  /** The bones of this pose on the uniforms: nothing else changes from frame to frame. */
  function showPose(target: PoseTarget) {
    if (!poseRig || !joints) return;
    drawnPose = target;
    SHARED.uBones.value.set(poseBones(poseRig, joints, target));
    const ratio = flexRatio();
    SHARED.uFlex.value.set(target.flex[0] * ratio[0] * FLEX_M, target.flex[1] * ratio[1] * FLEX_M);
    SHARED.uPosed.value = 1;
    posedCopies = [];
    posedBones = null;
  }

  /** The flexed shapes scale with the fitted arm and chest. */
  function flexRatio(): [number, number] {
    const fit = result?.muscle;
    if (!fit || !model) return [1, 1];
    const { sites } = model.manifest.rig;
    return [
      fit.sites.arm.cm / sites.arm.rest.muscleCm,
      fit.sites.chest.cm / sites.chest.rest.muscleCm,
    ];
  }

  /** A turn has landed: standing again is the fit itself, with the rings back. */
  function settlePose() {
    turning = null;
    if (poseName !== "stand") {
      prepareCopies();
      return;
    }
    SHARED.uPosed.value = 0;
    drawnPose = null;
    posedCopies = [];
    standingOnly(true);
  }

  /** The tape rings, the shell and the segment outlines belong to the standing body. */
  function standingOnly(on: boolean) {
    standing = on;
    layers();
  }

  /** What shows beside the sculpt: all of it belongs to the standing muscle view. */
  function layers() {
    // The tapes and the scan's outlines are the scan's view: the week layer shows training alone.
    const plain = standing && !skeletonOn && look?.layer !== "week";
    rings.visible = plain;
    shell.visible = plain && look?.mode === "fat";
    contourOn = plain;
    // What lies under the sculpt is drawn while any of it shows through, a peel under way included.
    const under = SHARED.uPeel.value > 0;
    ghost.visible = under;
    for (const m of model?.skeleton ?? []) m.visible = under;
    for (const m of model?.muscle ?? []) {
      const material = m.material as MeshStandardMaterial;
      material.stencilWrite = under;
      material.stencilRef = BONE_STENCIL;
      material.stencilFunc = AlwaysStencilFunc;
      material.stencilZPass = ReplaceStencilOp;
    }
  }

  /** Peels to the view asked for: over PEEL_MS, or at once with Reduce Motion or before a first paint. */
  function peelTo(at: number, now: boolean) {
    if (SHARED.uPeel.value === at && !peeling) return;
    if (now) {
      peeling = null;
      SHARED.uPeel.value = at;
    } else peeling = { from: SHARED.uPeel.value, to: at, t: 0 };
    layers();
    redraw();
  }

  /** The chosen pose, from the one drawn now: a brief turn, or at once with Reduce Motion. */
  function goToPose() {
    if (!poseRig || !joints || !result) return;
    const body = poseBody(result.skin ?? result.muscle);
    const to = poseTarget(poseName, joints, body);
    if (reduced) {
      showPose(to);
      settlePose();
    } else {
      const stand = poseTarget("stand", joints, body);
      const from = drawnPose ?? stand;
      showPose(from);
      turning = { from, to, stand, via: posePassed !== "stand" && poseName !== "stand", t: 0 };
    }
    redraw();
  }

  function attachWeights(meshes: Mesh[], weights: PoseWeights[]) {
    meshes.forEach((m, i) => {
      const w = weights[i];
      if (!w) return;
      m.geometry.setAttribute("_boneIndex", new BufferAttribute(w.bones, 4));
      m.geometry.setAttribute("_boneWeight", new BufferAttribute(w.weights, 4, true));
      m.geometry.setAttribute("_flex", new BufferAttribute(w.flex, 3, true));
    });
  }

  function choosePose(name: PoseName) {
    if (name === poseName) return;
    posePassed = poseName;
    poseName = name;
    turn = 1; // the opening turn gives way to what was asked for
    unpick();
    if (name !== "stand") standingOnly(false);
    if (poseRig) {
      goToPose();
      return;
    }
    model?.pose().then((rigged) => {
      if (disposed || !model) return;
      poseRig = rigged;
      attachWeights(model.muscle, rigged.muscle);
      if (result) joints = poseJoints(rigged, result.muscle);
      goToPose();
    }, onLost);
  }

  /** One mesh of the sculpt at the pose's positions, kept until the pose changes. */
  function posedCopy(i: number): Mesh | null {
    const m = model?.muscle[i];
    const w = poseRig?.muscle[i];
    if (!m || !w || !poseRig || !joints || !drawnPose) return null;
    if (posedCopies[i]) return posedCopies[i];
    const ratio = flexRatio();
    const part = m.geometry.getAttribute("_part");
    posedBones ??= poseBones(poseRig, joints, drawnPose);
    const position = poseLayer(
      m.geometry.getAttribute("position").array as Float32Array,
      w,
      posedBones,
      [drawnPose.flex[0] * ratio[0], drawnPose.flex[1] * ratio[1]],
      (v) => part.getY(v),
    );
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(position, 3));
    g.setAttribute("_part", part);
    const kind = m.geometry.getAttribute("_kind");
    if (kind) g.setAttribute("_kind", kind);
    g.setIndex(m.geometry.index);
    const copy = new Mesh(g, m.material);
    copy.userData.skeleton = m.userData.skeleton;
    copy.matrixAutoUpdate = false;
    posedCopies[i] = copy;
    return copy;
  }

  /** The whole sculpt as posed now, for the ray and for the room a callout looks for. */
  function posed() {
    return (model?.muscle ?? []).flatMap((_, i) => posedCopy(i) ?? []);
  }

  /** A pose has landed: its copies, one mesh per task, so a first tap finds them made. */
  function prepareCopies(i = 0) {
    const pose = drawnPose;
    setTimeout(() => {
      if (disposed || turning || pose !== drawnPose || i >= (model?.muscle.length ?? 0)) return;
      posedCopy(i);
      prepareCopies(i + 1);
    });
  }

  function redraw() {
    dirty = true;
    kick();
  }

  /** A pointer's place in the box, px. */
  function local(e: PointerEvent) {
    const r = box.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  /** The body's plane point under a box point at the given zoom and target. */
  function planeAt(x: number, y: number, z: number, t: Vector2) {
    const { height: h } = view();
    const half = h / 2 / z;
    const aspect = width / Math.max(height, 1);
    return new Vector2(
      t.x + ((x / width) * 2 - 1) * half * aspect,
      t.y + (1 - (y / height) * 2) * half,
    );
  }

  /** Close in: one finger pans up and down, so the page must not take it for a scroll. */
  function setZoom(z: number) {
    zoom = MathUtils.clamp(z, 1, MAX_ZOOM);
    box.style.touchAction = zoom > 1.01 ? "none" : "";
  }

  function startPinch() {
    const [a, b] = [...fingers.values()];
    if (!a || !b) return;
    pinch = {
      zoom,
      target: target.clone(),
      spread: Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1),
      mid: new Vector2((a.x + b.x) / 2, (a.y + b.y) / 2),
    };
  }

  // A touch stops a glide and holds the opening turn (frame() waits while a finger is down). Only
  // a finger that goes SLOP_PX sideways ends that turn: after a tap, or a scroll the browser takes
  // over (pointercancel), the turn goes on and ends facing front, every label in view.
  function down(e: PointerEvent) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const p = local(e);
    fingers.set(e.pointerId, { x0: p.x, y0: p.y, x: p.x, y: p.y, t0: e.timeStamp });
    touched = true;
    try {
      box.setPointerCapture(e.pointerId);
    } catch {
      // A pointer the browser no longer tracks (it lifted already): its events still arrive.
    }
    velocity = 0;
    if (fingers.size === 2) {
      // A second finger: the turn under the first ends, and the two zoom.
      drag = null;
      turn = 1;
      startPinch();
      unpick();
    } else if (fingers.size === 1 && e.isPrimary) {
      drag = { id: e.pointerId, t: e.timeStamp, moving: false };
    }
  }

  function move(e: PointerEvent) {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    const p = local(e);
    const [dx, dy] = [p.x - f.x, p.y - f.y];
    f.x = p.x;
    f.y = p.y;
    if (pinch && fingers.size === 2) {
      const [a, b] = [...fingers.values()];
      if (!a || !b) return;
      const spread = Math.max(Math.hypot(a.x - b.x, a.y - b.y), 1);
      const mid = new Vector2((a.x + b.x) / 2, (a.y + b.y) / 2);
      // The body's point under the fingers' first midpoint stays under their midpoint now.
      const anchor = planeAt(pinch.mid.x, pinch.mid.y, pinch.zoom, pinch.target);
      setZoom((pinch.zoom * spread) / pinch.spread);
      const now = planeAt(mid.x, mid.y, zoom, target);
      target.add(anchor.sub(now));
      clampTarget();
      redraw();
      return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moving) {
      const panning = zoom > 1.01 && Math.abs(p.y - f.y0) > SLOP_PX;
      if (Math.abs(p.x - f.x0) <= SLOP_PX && !panning) return;
      drag.moving = true;
      turn = 1; // the finger turns it now: the opening turn ends where it is
      unpick();
      // The finger moved past the slop before this event: count from where it went down.
      const step0 = (p.x - f.x0 - dx) * RAD_PER_PX;
      angle += step0;
    }
    const step = dx * RAD_PER_PX;
    // Smoothed, over at least half a frame and at most two turns a second: moves that arrive in a
    // burst must not fling it.
    const speed = (0.7 * step) / Math.max(e.timeStamp - drag.t, 8) + 0.3 * velocity;
    velocity = MathUtils.clamp(speed, -MAX_SPIN, MAX_SPIN);
    angle += step;
    if (zoom > 1.01) {
      target.y += (dy / height) * (view().height / zoom);
      clampTarget();
    }
    drag.t = e.timeStamp;
    redraw();
  }

  function up(e: PointerEvent) {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    fingers.delete(e.pointerId);
    if (pinch) {
      // One finger left of a pinch: nothing more until it lifts too.
      if (fingers.size < 2) pinch = null;
      velocity = 0;
      kick();
      return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    const tap = !drag.moving && e.type === "pointerup" && e.timeStamp - f.t0 < TAP_MS;
    // No glide after a pause, when a scroll took the touch over, or with Reduce Motion on.
    if (reduced || e.type !== "pointerup" || e.timeStamp - drag.t > 80) velocity = 0;
    drag = null;
    if (tap) pick(f.x, f.y);
    kick();
  }

  /** The tape ring beside a box point, or the part under it; null for neither. */
  function pick(x: number, y: number) {
    if (!model || !fitted || !ringSet || !targets) return;
    body.updateMatrixWorld();
    camera.updateMatrixWorld();
    let best: { site: RingSite; d: number } | null = null;
    // The rings belong to the standing body: no ring is there to tap in a pose.
    for (const site of rings.visible ? RING_SITES : []) {
      const ring = ringOf(site) ?? new Float32Array();
      for (let i = 0; i < ring.length; i += 3) {
        at.set(ring[i] ?? 0, ring[i + 1] ?? 0, ring[i + 2] ?? 0)
          .applyMatrix4(body.matrixWorld)
          .project(camera);
        const d = Math.hypot(((at.x + 1) / 2) * width - x, ((1 - at.y) / 2) * height - y);
        if (d < RING_PX && (!best || d < best.d)) best = { site, d };
      }
    }
    if (best) {
      const target = targetOf(best.site);
      if (target) {
        settle();
        onPick({
          kind: "site",
          site: best.site,
          target,
          cm: readingOf(best.site) ?? 0,
          x,
          y,
          body: rowsNow(),
          ends: ringEnds(best.site),
        });
      }
      select(-1, best.site);
      return;
    }
    ray.setFromCamera(new Vector2((x / width) * 2 - 1, 1 - (y / height) * 2), camera);
    const copies = SHARED.uPosed.value ? posed() : null;
    for (const c of copies ?? []) c.matrixWorld.copy(body.matrixWorld);
    // The nearest thing drawn there: in the skeleton view a bone (the film over it is not a
    // target), else the sculpt (the skeleton's own meshes are hidden inside it).
    const hit = ray.intersectObjects(copies ?? model.muscle, false).find((h) => {
      if (!h.face || !(h.object instanceof Mesh)) return false;
      if (!skeletonOn) return !h.object.userData.skeleton;
      return h.object.geometry.getAttribute("_kind")?.getX(h.face.a) === BONE;
    });
    let part =
      hit?.face && hit.object instanceof Mesh
        ? model.parts.get(partIdOf(hit.object, hit.face.a))
        : undefined;
    // A ray through a gap between muscles (the abdominal midline has no piece of its own) reaches
    // the spine deep inside: a bone far behind the skin is not what the finger is on.
    if (part?.kind === "bone" && hit && !skeletonOn) {
      const skin = ray.intersectObjects(model.skin, false)[0];
      if (skin && hit.distance - skin.distance > BURIED_M) part = undefined;
    }
    if (part) {
      settle();
      onPick({ kind: "part", part, x, y, body: rowsNow() });
    } else onPick(null);
    select(part ? part.id : -1, null);
  }

  /** A pick holds the body where it is: a callout points at something that stays. */
  function settle() {
    turn = 1;
    velocity = 0;
  }

  /** The figure as drawn now, row by row across the box (a sample of the shell's points). */
  function rowsNow(): BodyRows {
    const rows: BodyRows["rows"] = Array.from(
      { length: Math.ceil(height / ROW_PX) + 1 },
      () => null,
    );
    body.updateMatrixWorld();
    camera.updateMatrixWorld();
    // In a pose the skin stays behind: the sculpt shows where the figure is (it has more points).
    const copies = SHARED.uPosed.value ? posed() : null;
    for (const m of copies ?? model?.skin ?? []) {
      const p = m.geometry.getAttribute("position");
      for (let i = 0; i < p.count; i += copies ? 25 : 5) {
        at.fromBufferAttribute(p, i).applyMatrix4(body.matrixWorld).project(camera);
        const x = ((at.x + 1) / 2) * width;
        const r = Math.floor((((1 - at.y) / 2) * height) / ROW_PX);
        if (r < 0 || r >= rows.length) continue;
        const row = rows[r];
        rows[r] = row ? [Math.min(row[0], x), Math.max(row[1], x)] : [x, x];
      }
    }
    return { rowPx: ROW_PX, rows };
  }

  /** A ring's points furthest left and right on the screen. */
  function ringEnds(site: RingSite): NonNullable<Extract<Pick, { kind: "site" }>["ends"]> {
    const ring = ringOf(site) ?? new Float32Array();
    let left: [number, number] = [Number.POSITIVE_INFINITY, 0];
    let right: [number, number] = [Number.NEGATIVE_INFINITY, 0];
    for (let i = 0; i < ring.length; i += 3) {
      at.set(ring[i] ?? 0, ring[i + 1] ?? 0, ring[i + 2] ?? 0)
        .applyMatrix4(body.matrixWorld)
        .project(camera);
      const x = ((at.x + 1) / 2) * width;
      const y = ((1 - at.y) / 2) * height;
      if (x < left[0]) left = [x, y];
      if (x > right[0]) right = [x, y];
    }
    return { left, right };
  }

  /** The view moved on: the callout goes, and the marks with it. */
  function unpick() {
    onPick(null);
    if (SHARED.uSel.value !== -1 || picked.site) select(-1, null);
  }

  /** A site's callout at its ring's point nearest the viewer, as a tap there would show it. */
  function pickSite(site: RingSite | null) {
    if (!site) {
      unpick();
      return;
    }
    if (!fitted || !ringSet || !targets || !rings.visible) return;
    body.rotation.y = angle;
    place();
    body.updateMatrixWorld();
    camera.updateMatrixWorld();
    const ring = ringOf(site);
    if (!ring?.length) return;
    const near = new Vector3();
    let best = -Infinity;
    for (let i = 0; i < ring.length; i += 3) {
      at.set(ring[i] ?? 0, ring[i + 1] ?? 0, ring[i + 2] ?? 0).applyMatrix4(body.matrixWorld);
      if (at.z > best) [best, near.x, near.y, near.z] = [at.z, at.x, at.y, at.z];
    }
    near.project(camera);
    const target = targetOf(site);
    if (target) {
      settle();
      onPick({
        kind: "site",
        site,
        target,
        cm: readingOf(site) ?? 0,
        x: ((near.x + 1) / 2) * width,
        y: ((1 - near.y) / 2) * height,
        body: rowsNow(),
        ends: ringEnds(site),
      });
    }
    select(-1, site);
  }

  /** Marks the tapped part, or the tapped ring. */
  function select(part: number, site: RingSite | null) {
    SHARED.uSel.value = part;
    picked = { site };
    paintRings();
    redraw();
  }

  /** Each ring in its colour: the picked one in the ink, a graded one in its grade's, else plain. */
  const ringMaterial = (site: RingSite) => {
    const grade = look?.rings?.[site];
    return site === picked.site ? RING_PICKED : grade ? gradedRing(grade) : RING_MATERIAL;
  };
  function paintRings() {
    // A standard's edge is not the tape: picked or graded, it stays as it is.
    for (const r of rings.children)
      if (r instanceof Mesh && !r.userData.edge)
        r.material = ringMaterial(r.userData.site as RingSite);
  }

  const pointer = [
    ["pointerdown", down],
    ["pointermove", move],
    ["pointerup", up],
    ["pointercancel", up],
    ["lostpointercapture", up],
  ] as const;
  for (const [type, handler] of pointer) box.addEventListener(type, handler);

  const seen = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? false;
    kick();
  });
  seen.observe(box);
  const sized = new ResizeObserver(() => {
    resize();
    clampTarget();
    draw();
  });
  sized.observe(box);
  /** The restore's deadline runs only in view: iOS restores a hidden page's context on its return. */
  function watchRestore() {
    clearTimeout(lostTimer);
    lostTimer = undefined;
    if (lost && !document.hidden) lostTimer = setTimeout(onLost, LOST_MS);
  }
  function contextLost(e: Event) {
    e.preventDefault(); // or the browser never restores it
    const now = performance.now();
    if (now - lostAt < LOST_AGAIN_MS) {
      onLost();
      return;
    }
    lostAt = now;
    lost = true;
    cancelAnimationFrame(raf);
    raf = 0;
    watchRestore();
  }
  function contextRestored() {
    lost = false;
    watchRestore();
    // three makes its GPU state anew and uploads the meshes and maps again on the next draw;
    // the room's light was only on the GPU.
    lightRoom();
    if (model) warmUp(model.muscle).catch(onLost);
    redraw();
  }
  function shownAgain() {
    watchRestore();
    kick();
  }
  document.addEventListener("visibilitychange", shownAgain);
  canvas.addEventListener("webglcontextlost", contextLost);
  canvas.addEventListener("webglcontextrestored", contextRestored);

  resize();
  canvas.className = "absolute inset-0 size-full";
  box.prepend(canvas);

  /** The look's colours and lights on the shared uniforms. */
  function paint() {
    if (!look) return;
    const { colours, mode, dark } = look;
    const order = ["trunk", "leftArm", "rightArm", "leftLeg", "rightLeg"] as const;
    const codes = [...order.map((s) => colours.segments[s]), colours.neutral];
    for (const [i, c] of codes.entries()) SHARED.uTint.value[i]?.set(c);
    // Muscle mode: the sculpt as it is, each segment outlined in its band's colour. Fat mode: the
    // shell over it as the envelope, as dense as each segment's fat band, and the same outline.
    lineOn = colours.levels !== null;
    // Another layer: what was picked on the last one (a ring, a bone) may not be there now.
    if (layerNow !== (look.layer ?? "muscle")) {
      layerNow = look.layer ?? "muscle";
      skeletonOn = layerNow === "skeleton";
      unpick();
    }
    SHARED.uWeek.value = layerNow === "week" ? 1 : 0;
    if (look.week && model) {
      SHARED.uWeekColour.value.set(look.week.colour);
      const map = SHARED.uWeekMap.value;
      (map.image.data as Uint8Array).set(partTints(model.parts.values(), look.week.shares));
      map.needsUpdate = true;
    }
    peelTo(skeletonOn ? 1 : 0, reduced || !painted);
    layers();
    // The film: pale on the dark card, the sculpt's own red on the white one.
    SHARED.uGhost.value.set(dark ? 0xe8a59c : 0xb5483c);
    SHARED.uGhostAlpha.value.set(dark ? 0.07 : 0.07, dark ? 0.55 : 0.6);
    for (const [i, s] of [...order, null].entries()) {
      const level = s && colours.levels ? colours.levels[s] : 0;
      const [face, edge] = SHELL[level];
      SHARED.uShell.value[i]?.set(face, edge);
    }
    // Lit like the source's own renders: a key light for the relief, little room light (more
    // flattens the fibres and washes the red out on a white card).
    // The pale bones need less of both on the white card, or they wash out against it.
    renderer.toneMappingExposure = dark ? 1.05 : skeletonOn ? 0.8 : 0.95;
    scene.environmentIntensity = dark ? 0.4 : skeletonOn ? 0.3 : 0.45;
    rim.intensity = dark ? 2.6 : 1.6;
    // The tapes: mid grey on the white card, light on the dark one; the picked one in the ink.
    RING_MATERIAL.color.set(dark ? 0xebebf5 : 0x6c6c70);
    EDGE_MATERIAL.color.set(dark ? 0xebebf5 : 0x6c6c70);
    RING_PICKED.color.set(dark ? 0xff9230 : 0xc2410c);
    // The dark scheme's ink in both: the light one's is too near the sculpt's reds to read on them.
    SHARED.uSelColour.value.set(0xff9230);
    const shown = mode === "fat" ? (result?.skin ?? result?.muscle) : result?.muscle;
    if (shown && (shown !== ringSet || edgesNow !== JSON.stringify(look.edges ?? {})))
      buildRings(shown);
    else paintRings();
  }

  /**
   * Fits the model to the numbers waiting, if both are there and they changed. A fit still running
   * when newer numbers come is dropped on arrival.
   */
  function refit() {
    if (!model || !wanted) return;
    const k = JSON.stringify(wanted);
    if (k === lastFit) return;
    lastFit = k;
    const numbers = wanted;
    model.fit(numbers).then((r) => {
      if (disposed || k !== lastFit || !model) return;
      apply(r, numbers);
      tryReady();
    }, rejectReady);
  }

  /** Thin tubes round the shown layer at each of the 10 sites, along the tape's smoothed path. */
  function buildRings(layer: FitResult) {
    ringSet = layer;
    edgesNow = JSON.stringify(look?.edges ?? {});
    for (const old of rings.children) if (old instanceof Mesh) old.geometry.dispose();
    rings.clear();
    for (const site of RING_SITES) {
      const ring = ringOf(site) ?? new Float32Array();
      const points = smoothRing(ring);
      if (points.length < 3) continue;
      const tube = new Mesh(
        new TubeGeometry(new CatmullRomCurve3(points, true), 128, RING_M, 6, true),
        ringMaterial(site),
      );
      tube.userData.site = site;
      tube.renderOrder = TAPE_ORDER;
      rings.add(tube);
      // Under its standard: the standard's lower edge, the same ring that much wider, as a film.
      const k = look?.edges?.[site];
      if (!k || !(k > 1)) continue;
      const path = new CatmullRomCurve3(smoothRing(scaledRing(ring, k)), true).getSpacedPoints(128);
      const edge = new Mesh(band(path.slice(0, -1), ringNormal(ring), EDGE_M), EDGE_MATERIAL);
      edge.userData = { site, edge: true };
      edge.renderOrder = EDGE_ORDER;
      rings.add(edge);
    }
  }

  /** Where the eyeballs are on this fit (each a sphere: its points' mean and their mean distance). */
  function placeEyes(r: BodyFit) {
    if (!model) return;
    const eyes = model.manifest.parts.filter((p) => p.kind === "eye").slice(0, 2);
    eyes.forEach((eye, i) => {
      const sum = [0, 0, 0];
      const points: number[] = [];
      model?.muscle.forEach((m, mi) => {
        const part = m.geometry.getAttribute("_part");
        const p = r.muscle.meshes[mi]?.position;
        if (!p || m.userData.skeleton) return;
        for (let v = 0; v < part.count; v++) {
          if (part.getX(v) !== eye.id) continue;
          for (let k = 0; k < 3; k++) sum[k] = (sum[k] ?? 0) + (p[3 * v + k] ?? 0);
          points.push(p[3 * v] ?? 0, p[3 * v + 1] ?? 0, p[3 * v + 2] ?? 0);
        }
      });
      const n = points.length / 3;
      const [cx, cy, cz] = sum.map((x) => x / Math.max(n, 1)) as [number, number, number];
      let radius = 0;
      for (let k = 0; k < points.length; k += 3)
        radius += Math.hypot(
          (points[k] ?? 0) - cx,
          (points[k + 1] ?? 0) - cy,
          (points[k + 2] ?? 0) - cz,
        );
      SHARED.uEye.value[i]?.set(cx, cy, cz, n ? radius / n : 0);
      SHARED.uEyePart.value.setComponent(i, eye.id);
    });
  }

  /** A fit's shapes on the meshes, its rings, the camera to its height. */
  function apply(r: BodyFit, numbers: BodyNumbers) {
    if (!model) return;
    placeEyes(r);
    model.muscle.forEach((m, i) => {
      const layer = r.muscle.meshes[i];
      if (layer) setFitted(m, layer);
    });
    model.skin.forEach((m, i) => {
      const layer = r.skin?.meshes[i];
      if (layer) setFitted(m, layer);
    });
    result = r;
    // The tape reads the skin: its readings are what a tap shows, whichever rings are drawn.
    fitted = r.skin ?? r.muscle;
    targets = r.targets;
    scale = heightOf(numbers) / 100 / REF_HEIGHT_M;
    SHARED.uEnds.value.set(fitted.sites.wrist.origin[1], fitted.sites.ankle.origin[1]);
    buildRings(look?.mode === "fat" ? fitted : r.muscle);
    clampTarget();
    if (poseRig) {
      joints = poseJoints(poseRig, r.muscle);
      if (poseName !== "stand") {
        const to = poseTarget(poseName, joints, poseBody(fitted));
        turning = null;
        showPose(to);
        prepareCopies();
      }
    }
    redraw();
  }

  let resolveReady: () => void = () => {};
  let rejectReady: (e: unknown) => void = () => {};
  const ready = new Promise<void>((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });
  // The caller may never wait on it (a test, an unmount mid-load): a failure is still handled.
  ready.catch(() => {});

  let warm = false;
  function tryReady() {
    if (!model || !fitted || !painted || !warm || body.visible) return;
    body.visible = true;
    // The poses' weights, ready before a first press, in the worker's spare time.
    model.pose().catch(() => {});
    // The opening turn starts with the body in view, not behind the loading line.
    if (!reduced && !touched) turn = 0;
    resolveReady();
    redraw();
  }

  /**
   * The GPU's share of the first frame, spread out while the fit runs: one map uploaded per frame,
   * the shaders compiled in parallel where the browser can. Done at once, it stalls the page for a
   * third of a second on a Mac.
   */
  async function warmUp(meshes: Mesh[]) {
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const maps = new Set<Texture>();
    for (const m of meshes) {
      const material = m.material as MeshStandardMaterial;
      if (material.map) maps.add(material.map);
      if (material.normalMap) maps.add(material.normalMap);
    }
    for (const map of maps) {
      if (disposed) return;
      renderer.initTexture(map);
      await nextFrame();
    }
    if (disposed) return;
    await renderer.compileAsync(scene, camera);
    warm = true;
    tryReady();
  }

  /** The room's light, rendered on the GPU: gone with a lost context, made again after one. */
  function lightRoom() {
    environment?.dispose();
    const pmrem = new PMREMGenerator(renderer);
    environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    scene.environment = environment;
  }

  load.then(
    (loaded) => {
      if (disposed) return;
      model = loaded;
      SHARED.uWeekMap.value.dispose();
      SHARED.uWeekMap.value = weekMap(partTints(loaded.parts.values(), {}));
      lightRoom();
      paint();
      for (const m of loaded.muscle) body.add(m);
      for (const m of loaded.muscle) {
        if (m.userData.skeleton) continue;
        const film = new Mesh(m.geometry, GHOST_MATERIAL);
        film.frustumCulled = false;
        film.renderOrder = 2; // over the bones
        ghost.add(film);
      }
      layers();
      for (const m of loaded.skin) {
        shell.add(m);
        // Mask, then line: both opaque, so the render order is theirs alone.
        const mask = new Mesh(m.geometry, OUTLINE_MASK);
        const line = new Mesh(m.geometry, OUTLINE_MATERIAL);
        mask.renderOrder = -1;
        line.renderOrder = 1;
        mask.frustumCulled = line.frustumCulled = false;
        contour.add(mask, line);
      }
      refit();
      warmUp(loaded.muscle).catch(rejectReady);
    },
    (e: unknown) => rejectReady(e),
  );

  return {
    ready,
    update(next) {
      look = next;
      paint();
      painted = true;
      draw();
      tryReady();
    },
    fit(numbers) {
      wanted = numbers;
      refit();
      tryReady();
    },
    selectSite: pickSite,
    setPose: choosePose,
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      raf = 0;
      seen.disconnect();
      sized.disconnect();
      clearTimeout(lostTimer);
      if (onProgress) progress.delete(onProgress);
      document.removeEventListener("visibilitychange", shownAgain);
      canvas.removeEventListener("webglcontextlost", contextLost);
      canvas.removeEventListener("webglcontextrestored", contextRestored);
      for (const [type, handler] of pointer) box.removeEventListener(type, handler);
      for (const r of rings.children) if (r instanceof Mesh) r.geometry.dispose();
      ghost.clear();
      // The model stays loaded for the next mount: its GPU copies go with this context, and
      // disposing them tells this renderer to forget them (the arrays stay).
      if (model) {
        for (const m of [...model.muscle, ...model.skin]) {
          m.removeFromParent();
          m.geometry.dispose();
          const material = m.material as MeshStandardMaterial;
          material.map?.dispose();
          material.normalMap?.dispose();
          material.dispose();
        }
      }
      SHARED.uSel.value = -1;
      SHARED.uPosed.value = 0;
      SHARED.uPeel.value = 0;
      SHARED.uWeek.value = 0;
      SHARED.uWeekMap.value.dispose();
      environment?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
