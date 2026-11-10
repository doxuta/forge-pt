import type {
  Body3DPart,
  Body3DRig,
  FitLayer,
  FitMesh,
  FitResult,
  SkeletonJoints,
  Vec3,
} from "./body3dFit.ts";

/**
 * The anatomical body in a pose. A view only: the fit (body3dFit.ts) stays what the numbers and tapes
 * read; this skins its muscles. The sculpt has no rig, so one is derived here from its labelled
 * bones: each vertex gets up to four bones from where it lies, the trunk's muscles by which one
 * they are, and the GPU blends them as dual quaternions (body3dScene.ts), which keep an elbow's or
 * a shoulder's volume where matrix blending would pinch it. poseLayer is the same sum on the CPU,
 * for taps and for the tests. The skin shell does not follow: one surface cannot leave a hanging
 * arm's armpit without a web of skin, so it stays out of a pose (the scene hides it).
 */

export const POSES = ["stand", "biceps", "lats"] as const;
export type PoseName = (typeof POSES)[number];

const FINGERS = 4;
const SIDE_BONES = 6 + 3 * FINGERS + 2;
/**
 * The root, then each side's: girdle, humerus (the shoulder's swing), the upper arm's far end (the
 * swing and its turn about itself), forearm, the forearm's far end, hand, fingers, thumb. Each turn
 * about a bone's own length spreads along it: taken all at the joint, it would carry the deltoid
 * off the shoulder.
 */
export const BONE_COUNT = 1 + 2 * SIDE_BONES;
const GIRDLE = 0;
const HUMERUS = 1;
const UPPER = 2;
const FOREARM = 3;
const TWIST = 4;
const HAND = 5;
const FINGER = 6; // three bones per finger, index first
const THUMB = FINGER + 3 * FINGERS; // two bones
const boneOf = (side: 0 | 1, b: number) => 1 + side * SIDE_BONES + b;

type Q = [x: number, y: number, z: number, w: number];
const ID: Q = [0, 0, 0, 1];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vec3): Vec3 => mul(a, 1 / (Math.hypot(...a) || 1));
const qmul = (a: Q, b: Q): Q => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
function rotate(q: Q, v: Vec3): Vec3 {
  const u: Vec3 = [q[0], q[1], q[2]];
  const c = cross(u, add(cross(u, v), mul(v, q[3])));
  return add(v, mul(c, 2));
}
const qinverse = (q: Q): Q => [-q[0], -q[1], -q[2], q[3]];
const qaxis = (axis: Vec3, angle: number): Q => {
  const [x, y, z] = unit(axis);
  const s = Math.sin(angle / 2);
  return [x * s, y * s, z * s, Math.cos(angle / 2)];
};
/** The shortest rotation taking unit a to unit b. */
function qfromTo(a: Vec3, b: Vec3): Q {
  const c = cross(a, b);
  const w = 1 + dot(a, b);
  if (w < 1e-6)
    return qaxis(Math.abs(a[0]) < 0.9 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0]), Math.PI);
  const l = Math.hypot(c[0], c[1], c[2], w);
  return [c[0] / l, c[1] / l, c[2] / l, w / l];
}
/** The rotation about axis taking v's direction across it to target's. */
function qtwist(axis: Vec3, v: Vec3, target: Vec3): Q {
  const a = unit(sub(v, mul(axis, dot(v, axis))));
  const b = unit(sub(target, mul(axis, dot(target, axis))));
  return qaxis(axis, Math.atan2(dot(cross(a, b), axis), dot(a, b)));
}
function qslerp(a: Q, b: Q, t: number): Q {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const s = d < 0 ? -1 : 1;
  d = Math.abs(d);
  const th = Math.acos(Math.min(d, 1));
  const [p, r] =
    th < 1e-4
      ? [1 - t, t]
      : [Math.sin((1 - t) * th) / Math.sin(th), Math.sin(t * th) / Math.sin(th)];
  const q: Q = [
    p * a[0] + s * r * b[0],
    p * a[1] + s * r * b[1],
    p * a[2] + s * r * b[2],
    p * a[3] + s * r * b[3],
  ];
  const l = Math.hypot(...q);
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
}
const smooth = (x: number, a: number, b: number) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

// ------------------------------------------------------------------------------------------------
// The rig, from the rest shapes

/** A pivot and the vertices round it, which carry it through the fit. */
interface Anchor {
  rest: Vec3;
  /** Five numbers per vertex: mesh index, vertex, its rest offset from the pivot. */
  at: number[];
}
/** One finger's joints, rest metres: base of the metacarpal, knuckle, two more, tip. */
type Chain = [Vec3, Vec3, Vec3, Vec3, Vec3];
/** Skin data of one mesh, for its geometry: bones and weights (4 per vertex), and the flex move. */
export interface PoseWeights {
  bones: Uint8Array;
  weights: Uint8Array;
  /** The flexed shape's move at full flex, xyz per vertex, in FLEX_M units. */
  flex: Int8Array;
}
export interface PoseRig {
  /** Each bone's parent (-1: the root) and its pivot. */
  parent: Int16Array;
  anchors: Anchor[];
  muscle: PoseWeights[];
}
/** The flex attribute's full scale, rest metres. */
export const FLEX_M = 0.03;

/** Where each side's joints lie at rest, read from the labelled bones. */
interface SideRest {
  sc: Vec3;
  gh: Vec3;
  elbow: Vec3;
  wrist: Vec3;
  /** Index, middle, ring, little. */
  fingers: Chain[];
  thumb: Chain;
  /** Unit, along the upper arm, the forearm, and the bisector at the elbow. */
  u: Vec3;
  f: Vec3;
  n: Vec3;
  upperLength: number;
  foreLength: number;
  /** Along the hand, from the wrist. */
  g: Vec3;
  /** Where the lat meets the humerus. */
  latInsertion: Vec3;
  /** Each finger's bone shell: its part id, and which ray (fingers then thumb) it is. */
  rayOfPart: Map<number, number>;
}

function restJoints(
  rig: Body3DRig,
  parts: readonly Body3DPart[],
  meshes: readonly FitMesh[],
  partIds: readonly Uint16Array[],
  bones?: SkeletonJoints,
): [SideRest, SideRest] {
  const collect = (want: (p: Body3DPart, x: Vec3) => boolean) => {
    const out: Vec3[] = [];
    meshes.forEach((m, mi) => {
      const ids = partIds[mi] as Uint16Array;
      for (let v = 0; v < ids.length; v++) {
        const part = parts[ids[v] as number];
        if (!part) continue;
        const x: Vec3 = [
          m.position[3 * v] as number,
          m.position[3 * v + 1] as number,
          m.position[3 * v + 2] as number,
        ];
        if (want(part, x)) out.push(x);
      }
    });
    return out;
  };
  const centre = (pts: Vec3[], or: Vec3): Vec3 =>
    pts.length
      ? mul(
          pts.reduce<Vec3>((sum, p) => add(sum, p), [0, 0, 0]),
          1 / pts.length,
        )
      : or;
  const side = (s: "L" | "R"): SideRest => {
    const j = rig.joints[s === "L" ? "leftArm" : "rightArm"];
    // With the humerus placed (the skeleton file), the arm turns about its head's own centre and
    // its hinge: a bone drawn there must stay in its socket. Without it, where the muscles suggest.
    const placed = bones?.[s === "L" ? "HumerusL" : "HumerusR"];
    const gh: Vec3 = placed ? [...placed.head] : [j.root[0], j.y_root, j.root[1]];
    const near = (code: string, y: number) =>
      collect((p, x) => p.code === code && p.side === s && Math.abs((x[1] as number) - y) < 0.012);
    const ulna = centre(near("Ulna", j.y_elbow), gh);
    const radius = centre(near("Radius", j.y_elbow), gh);
    const elbow: Vec3 = placed ? [...placed.hinge] : mul(add(ulna, radius), 0.5);
    // The hand's shells: the carpal block (short and dense), and the five rays, each a whole finger.
    const shells = new Map<number, Vec3[]>();
    meshes.forEach((m, mi) => {
      const ids = partIds[mi] as Uint16Array;
      for (let v = 0; v < ids.length; v++) {
        const part = parts[ids[v] as number];
        if (part?.code !== "HandB" || part.side !== s) continue;
        const list = shells.get(part.id) ?? [];
        list.push([
          m.position[3 * v] as number,
          m.position[3 * v + 1] as number,
          m.position[3 * v + 2] as number,
        ]);
        shells.set(part.id, list);
      }
    });
    const span = (pts: Vec3[]) => {
      const ys = pts.map((p) => p[1]);
      return Math.max(...ys) - Math.min(...ys);
    };
    const all = [...shells.values()];
    const carpals = all.filter((pts) => span(pts) < 0.06).sort((a, b) => b.length - a.length)[0];
    const rays = all.filter((pts) => span(pts) >= 0.06);
    const idOf = new Map([...shells].map(([id, pts]) => [pts, id]));
    const wrist = centre(carpals ?? [], [0, j.y_styloid, 0]);
    const reach = (pts: Vec3[]) => Math.abs(centre(pts, gh)[0]);
    rays.sort((a, b) => reach(a) - reach(b));
    const [thumbPts, ...rest] = rays;
    // Across the palm, front to back: index, middle, ring, little.
    rest.sort((a, b) => centre(b, gh)[2] - centre(a, gh)[2]);
    const chainOf = (pts: Vec3[], at: readonly number[]): Chain => {
      const ys = pts.map((p) => p[1]).sort((a, b) => a - b);
      const lo = ys[Math.floor(ys.length * 0.05)] as number;
      const hi = ys[Math.floor(ys.length * 0.95)] as number;
      const base = centre(
        pts.filter((p) => p[1] >= hi),
        gh,
      );
      const tip = centre(
        pts.filter((p) => p[1] <= lo),
        gh,
      );
      const axis = sub(tip, base);
      const len2 = dot(axis, axis);
      const joint = (t: number) =>
        centre(
          pts.filter((p) => Math.abs(dot(sub(p, base), axis) / len2 - t) < 0.04),
          add(base, mul(axis, t)),
        );
      return [base, joint(at[0] as number), joint(at[1] as number), joint(at[2] as number), tip];
    };
    const rayOfPart = new Map<number, number>();
    for (const [i, pts] of rest.entries()) rayOfPart.set(idOf.get(pts) as number, i);
    if (thumbPts) rayOfPart.set(idOf.get(thumbPts) as number, FINGERS);
    const fingers = rest.map((pts) => chainOf(pts, [0.42, 0.69, 0.87]));
    const thumb = chainOf(thumbPts ?? [], [0.3, 0.6, 0.8]);
    const clavicle = collect((p) => p.code === "Clavicle" && p.side === s);
    const inner = clavicle.map((p) => Math.abs(p[0])).sort((a, b) => a - b)[
      Math.floor(clavicle.length * 0.1)
    ] as number;
    const sc = centre(
      clavicle.filter((p) => Math.abs(p[0]) <= inner),
      gh,
    );
    const u = unit(sub(elbow, gh));
    const f = unit(sub(wrist, elbow));
    const sg = s === "L" ? 1 : -1;
    return {
      sc,
      gh,
      elbow,
      wrist,
      fingers,
      thumb,
      u,
      f,
      n: unit(add(u, f)),
      upperLength: Math.hypot(...sub(elbow, gh)),
      foreLength: Math.hypot(...sub(wrist, elbow)),
      g: unit(sub((fingers[1] as Chain)[1], wrist)),
      latInsertion: [gh[0] + sg * 0.018, gh[1] - 0.045, gh[2] + 0.02],
      rayOfPart,
    };
  };
  return [side("L"), side("R")];
}

/** Each bone's rest pivot. */
function restPivots(sides: [SideRest, SideRest]): Vec3[] {
  const out: Vec3[] = new Array(BONE_COUNT).fill(0).map((): Vec3 => [0, 0, 0]);
  sides.forEach((s, i) => {
    const side = i as 0 | 1;
    out[boneOf(side, GIRDLE)] = s.sc;
    out[boneOf(side, HUMERUS)] = s.gh;
    out[boneOf(side, UPPER)] = s.gh;
    out[boneOf(side, FOREARM)] = s.elbow;
    out[boneOf(side, TWIST)] = s.elbow;
    out[boneOf(side, HAND)] = s.wrist;
    s.fingers.forEach((c, n) => {
      for (let b = 0; b < 3; b++) out[boneOf(side, FINGER + 3 * n + b)] = c[b + 1] as Vec3;
    });
    out[boneOf(side, THUMB)] = s.thumb[1];
    out[boneOf(side, THUMB + 1)] = s.thumb[2];
  });
  return out;
}

function parents(): Int16Array {
  const p = new Int16Array(BONE_COUNT).fill(-1);
  for (const side of [0, 1] as const) {
    const at = (b: number) => boneOf(side, b);
    p[at(GIRDLE)] = 0;
    p[at(HUMERUS)] = at(GIRDLE);
    p[at(UPPER)] = at(HUMERUS);
    p[at(FOREARM)] = at(UPPER);
    p[at(TWIST)] = at(FOREARM);
    p[at(HAND)] = at(TWIST);
    for (let n = 0; n < FINGERS; n++) {
      p[at(FINGER + 3 * n)] = at(HAND);
      p[at(FINGER + 3 * n + 1)] = at(FINGER + 3 * n);
      p[at(FINGER + 3 * n + 2)] = at(FINGER + 3 * n + 1);
    }
    p[at(THUMB)] = at(HAND);
    p[at(THUMB + 1)] = at(THUMB);
  }
  return p;
}

const PARENTS = parents();

/** Distance from p to segment a-b, and how far along it (0-1). */
function toSegment(p: Vec3, a: Vec3, b: Vec3): [d2: number, t: number] {
  const ab = sub(b, a);
  const t = Math.min(Math.max(dot(sub(p, a), ab) / (dot(ab, ab) || 1), 0), 1);
  const q = sub(p, add(a, mul(ab, t)));
  return [dot(q, q), t];
}

/** The hand's bones at p, each with its share: which ray is nearest, and how far along it. */
function handShare(
  s: SideRest,
  p: Vec3,
  partId: number,
  out: Array<[number, number]>,
  share: number,
) {
  let best = Infinity;
  let ray = -1;
  let along = 0; // joints passed, as a fraction per segment
  const own = s.rayOfPart.get(partId); // a finger's own bone shell never takes another's turn
  const rays = [...s.fingers, s.thumb];
  rays.forEach((c, r) => {
    if (own !== undefined && own !== r) return;
    for (let k = 0; k < 4; k++) {
      const [d2, t] = toSegment(p, c[k] as Vec3, c[k + 1] as Vec3);
      if (d2 < best) {
        best = d2;
        ray = r;
        along = k + t;
      }
    }
  });
  const push = (b: number, w: number) => {
    if (w > 1e-3) out.push([b, w * share]);
  };
  if (ray === FINGERS) {
    // The thumb's two moving joints.
    const a = smooth(along, 0.75, 1.25);
    const b = smooth(along, 1.8, 2.2);
    push(HAND, 1 - a);
    push(THUMB, a * (1 - b));
    push(THUMB + 1, a * b);
    return;
  }
  const a = smooth(along, 0.72, 1.28);
  const b = smooth(along, 1.72, 2.28);
  const c = smooth(along, 2.72, 3.28);
  push(HAND, 1 - a);
  push(FINGER + 3 * ray, a * (1 - b));
  push(FINGER + 3 * ray + 1, a * b * (1 - c));
  push(FINGER + 3 * ray + 2, a * b * c);
}

/** The bones of the arm's far part and their shares at p, on one side. */
function armShares(
  s: SideRest,
  p: Vec3,
  partId: number,
  rigid: "forearm" | "upper" | null,
  girdle: number,
  humerus: number,
  onTrunk: boolean,
  out: Array<[number, number]>,
) {
  const d = dot(sub(p, s.elbow), s.n);
  const wF = rigid === "forearm" ? 1 : smooth(d, -0.045, 0.045);
  const t = dot(sub(p, s.elbow), s.f) / s.foreLength;
  const wT = smooth(t, 0.12, 0.9);
  const wH = smooth(dot(sub(p, s.wrist), s.g), -0.022, 0.012);
  const rootLeft = 1 - girdle - humerus;
  if (rootLeft > 1e-3) out.push([-1, rootLeft]);
  if (girdle > 1e-3) out.push([GIRDLE, girdle]);
  const armShare = humerus;
  if (armShare <= 1e-3) return;
  // What the trunk's muscles hand the arm goes to the shoulder's swing alone.
  if (onTrunk) {
    out.push([HUMERUS, armShare]);
    return;
  }
  // The humerus itself: one rigid bone, the whole of the arm's turn.
  if (rigid === "upper") {
    out.push([UPPER, armShare]);
    return;
  }
  if (1 - wF > 1e-3) {
    const wU = smooth(dot(sub(p, s.gh), s.u) / s.upperLength, 0.15, 0.95);
    if (1 - wU > 1e-3) out.push([HUMERUS, armShare * (1 - wF) * (1 - wU)]);
    if (wU > 1e-3) out.push([UPPER, armShare * (1 - wF) * wU]);
  }
  const fore = armShare * wF;
  if (fore <= 1e-3) return;
  if (1 - wT > 1e-3) out.push([FOREARM, fore * (1 - wT)]);
  const far = fore * wT;
  if (far <= 1e-3) return;
  if (1 - wH > 1e-3) out.push([TWIST, far * (1 - wH)]);
  if (wH > 1e-3) handShare(s, p, partId, out, far * wH);
}

/** The trunk's own bones and its deep muscles (the skeleton file's): no arm moves them. */
const TRUNK_BONES = new Set([
  ..."IcL IcT LoT SpT MfL MfT SsT QL SPI ICo Dia IO TrA Ps Ili GMi Pir OI GeS GeI QF OE".split(" "),
  "Rib",
  "CostalCartilage",
  "Vertebra",
  "Disc",
  "Sacrum",
  "Coccyx",
  "Manubrium",
  "SternumBody",
  "Xiphoid",
]);

/** The girdle's and the humerus's share on the trunk, by which muscle lies there. */
function trunkShares(s: SideRest, p: Vec3, code: string): [girdle: number, humerus: number] {
  const x = Math.abs(p[0]);
  const [, y, z] = p;
  if (code === "Clavicle" || code === "Scapula") return [1, 0];
  if (TRUNK_BONES.has(code)) return [0, 0];
  const back = 1 - smooth(z, -0.05, 0);
  const across = smooth(x, 0.035, 0.095);
  const high = smooth(y, 1.22, 1.3) * (1 - smooth(y, 1.46, 1.52));
  const top = smooth(x, 0.05, 0.13) * smooth(y, 1.385, 1.425) * (1 - back);
  const g = Math.max(back * across * high, top);
  let h = 0;
  if (code === "PM") h = 0.78 * smooth(x, 0.12, 0.215);
  else if (code === "LD") h = 1 - smooth(Math.hypot(...sub(p, s.latInsertion)), 0.02, 0.15);
  else if (code === "TM") h = smooth(x, 0.1, 0.2);
  else if (code === "Tm" || code === "IS" || code === "SSc" || code === "SSp")
    h = smooth(x, 0.15, 0.195);
  return [g * (1 - h), h];
}

/**
 * The flexed shape's move at p: the biceps' peak, the deltoid's cap and the lats flaring. By where
 * the point lies, and for the deltoid by its being the deltoid.
 */
function flexMove(sides: [SideRest, SideRest], p: Vec3, cls: number, code: string): Vec3 {
  if (cls === 1 || cls === 2) {
    const s = sides[cls - 1] as SideRest;
    const armLength = Math.hypot(...sub(s.elbow, s.gh));
    const t = dot(sub(p, s.gh), s.u) / armLength;
    if (code === "DE") {
      // A raised arm's deltoid shortens and stands up off the humerus: out from the bone's line,
      // most over its belly a quarter of the way down the arm, nothing at its two ends. Skinning
      // alone lays it flat along the arm.
      const q = sub(sub(p, s.gh), mul(s.u, dot(sub(p, s.gh), s.u)));
      const belly = Math.exp(-(((t - 0.22) / 0.2) ** 2));
      const off = smooth(Math.hypot(...q), 0.015, 0.045);
      return mul(unit(q), 0.011 * belly * off);
    }
    const along = Math.exp(-(((t - 0.6) / 0.17) ** 2));
    if (along < 0.01) return [0, 0, 0];
    // Round the bone: all of it on the biceps' side (the way the elbow bends), none behind.
    const q = sub(sub(p, s.gh), mul(s.u, dot(sub(p, s.gh), s.u)));
    const front = unit(sub(s.f, mul(s.u, dot(s.f, s.u))));
    const around = dot(unit(q), front);
    // Fading to nothing at the bone's own line, where "round it" has no direction.
    const peak = smooth(around, -0.15, 0.75) * smooth(Math.hypot(...q), 0.008, 0.03);
    return mul(front, 0.016 * along * peak);
  }
  if (cls !== 0) return [0, 0, 0];
  // The lats and what lies beside them, out and a little back from the chest wall.
  const x = Math.abs(p[0]);
  const band = Math.exp(-(((p[1] - 1.27) / 0.085) ** 2));
  const out = smooth(x, 0.05, 0.145);
  const behind = 1 - smooth(p[2], -0.04, 0.03);
  const w = band * out * (0.35 + 0.65 * behind);
  if (w < 0.01) return [0, 0, 0];
  return [Math.sign(p[0]) * 0.028 * w, 0, -0.008 * w];
}

/** The sculpt's weights. `partIds`: each mesh's part per vertex. */
function layerWeights(
  sides: [SideRest, SideRest],
  parts: readonly Body3DPart[],
  meshes: readonly FitMesh[],
  partIds: readonly Uint16Array[],
): PoseWeights[] {
  return meshes.map((m, mi) => {
    const n = m.position.length / 3;
    const ids = partIds[mi] as Uint16Array;
    // Girdle and humerus shares per vertex, for the skin's smoothing.
    const gh = new Float32Array(2 * n);
    const rigid = new Uint8Array(n);
    const sideOf = new Uint8Array(n);
    for (let v = 0; v < n; v++) {
      const p: Vec3 = [
        m.position[3 * v] as number,
        m.position[3 * v + 1] as number,
        m.position[3 * v + 2] as number,
      ];
      const cls = m.cls[v] as number;
      const part = parts[ids[v] as number];
      const sd = cls === 1 ? 0 : cls === 2 ? 1 : p[0] >= 0 ? 0 : 1;
      sideOf[v] = sd;
      if (cls > 2) continue;
      const s = sides[sd] as SideRest;
      if (cls === 0) {
        const [g, h] = trunkShares(s, p, part?.code ?? "");
        gh[2 * v] = g;
        gh[2 * v + 1] = h;
      } else {
        const wH = part?.code === "Humerus" ? 1 : smooth(dot(sub(p, s.gh), s.u), -0.06, 0.03);
        gh[2 * v] = 1 - wH;
        gh[2 * v + 1] = wH;
        if (part?.code === "Ulna" || part?.code === "Radius") rigid[v] = 1;
        else if (part?.code === "Humerus") rigid[v] = 2;
      }
    }
    const bones = new Uint8Array(4 * n);
    const weights = new Uint8Array(4 * n);
    const flex = new Int8Array(3 * n);
    const shares: Array<[number, number]> = [];
    for (let v = 0; v < n; v++) {
      const p: Vec3 = [
        m.position[3 * v] as number,
        m.position[3 * v + 1] as number,
        m.position[3 * v + 2] as number,
      ];
      const cls = m.cls[v] as number;
      // A flexed muscle swells; the bone under it does not.
      const part = parts[ids[v] as number];
      const still = part?.kind === "bone" || part?.kind === "cartilage" || part?.deep === true;
      const move: Vec3 = still ? [0, 0, 0] : flexMove(sides, p, cls, part?.code ?? "");
      for (let k = 0; k < 3; k++)
        flex[3 * v + k] = Math.round(((move[k] as number) / FLEX_M) * 127);
      if (cls > 2) {
        weights[4 * v] = 255;
        continue;
      }
      const sd = sideOf[v] as 0 | 1;
      shares.length = 0;
      armShares(
        sides[sd] as SideRest,
        p,
        ids[v] as number,
        rigid[v] === 1 ? "forearm" : rigid[v] === 2 ? "upper" : null,
        gh[2 * v] as number,
        gh[2 * v + 1] as number,
        cls === 0,
        shares,
      );
      shares.sort((a, b) => b[1] - a[1]);
      const top = shares.slice(0, 4);
      const total = top.reduce((sum, [, w]) => sum + w, 0) || 1;
      // Rounded cumulatively: the bytes always sum to 255.
      let sum = 0;
      let done = 0;
      top.forEach(([b, w], i) => {
        sum += w / total;
        const upTo = Math.round(sum * 255);
        bones[4 * v + i] = b < 0 ? 0 : boneOf(sd, b);
        weights[4 * v + i] = upTo - done;
        done = upTo;
      });
      if (!top.length) weights[4 * v] = 255;
    }
    return { bones, weights, flex };
  });
}

/** The rig of the rest meshes: one job, in the worker. `partIds`: the muscle meshes' part per vertex. */
export function createPoseRig(
  rig: Body3DRig,
  parts: readonly Body3DPart[],
  muscle: readonly FitMesh[],
  partIds: readonly Uint16Array[],
  bones?: SkeletonJoints,
): PoseRig {
  const sides = restJoints(rig, parts, muscle, partIds, bones);
  const pivots = restPivots(sides);
  // Each pivot's anchors: its nearest muscle vertices on that side's arm or the trunk.
  const anchors: Anchor[] = pivots.map((rest, b) => {
    const at: number[] = [];
    if (b === 0) return { rest, at };
    const local = (b - 1) % SIDE_BONES;
    const radius = local === GIRDLE ? 0.03 : local <= UPPER ? 0.07 : local <= HAND ? 0.05 : 0.018;
    const r2 = radius * radius;
    muscle.forEach((m, mi) => {
      const p = m.position;
      for (let v = 0; v < p.length / 3; v += 3) {
        const dx = (p[3 * v] as number) - rest[0];
        const dy = (p[3 * v + 1] as number) - rest[1];
        const dz = (p[3 * v + 2] as number) - rest[2];
        if (dx * dx + dy * dy + dz * dz < r2) at.push(mi, v, dx, dy, dz);
      }
    });
    return { rest, at };
  });
  return {
    parent: PARENTS,
    anchors,
    muscle: layerWeights(sides, parts, muscle, partIds),
  };
}

/** The bone pivots on a fitted body: each rest pivot carried by the vertices round it. */
export function poseJoints(
  pose: PoseRig,
  fit: { meshes: readonly FitLayer[]; scale: number },
): Vec3[] {
  const k = fit.scale;
  return pose.anchors.map(({ rest, at }) => {
    const sum: Vec3 = [0, 0, 0];
    const n = at.length / 5;
    for (let i = 0; i < at.length; i += 5) {
      const p = (fit.meshes[at[i] as number] as FitLayer).position;
      const v = at[i + 1] as number;
      for (let c = 0; c < 3; c++)
        sum[c] = (sum[c] as number) + (p[3 * v + c] as number) - k * (at[i + 2 + c] as number);
    }
    return n ? (mul(sum, 1 / n) as Vec3) : mul(rest, k);
  });
}

// ------------------------------------------------------------------------------------------------
// A pose: a world rotation per bone

/** What a pose needs of the body beyond its joints: the waist's edge, for hands placed on it. */
export interface PoseBody {
  /** Half the waist's width, and its centre (z) and height, fitted metres. */
  waist: { halfWidth: number; y: number; z: number };
}
export function poseBody(fit: FitResult): PoseBody {
  const ring = fit.sites.waist.ring;
  let halfWidth = 0;
  let zSum = 0;
  let n = 0;
  for (let i = 0; i < ring.length; i += 3) {
    halfWidth = Math.max(halfWidth, Math.abs(ring[i] as number));
    zSum += ring[i + 2] as number;
    n++;
  }
  return { waist: { halfWidth, y: fit.sites.waist.origin[1], z: n ? zSum / n : 0 } };
}

/** A pose's rotations (world, from rest), and how much flex each shape takes. */
export interface PoseTarget {
  rotations: Q[];
  flex: [biceps: number, lats: number];
}

const RAD = Math.PI / 180;

/** Fist: fingers closed about the palm's axis, the thumb over them; in the rest frame. */
function fist(joints: Vec3[], side: 0 | 1, hand: Q, out: Q[]) {
  const sg = side === 0 ? 1 : -1;
  const at = (b: number) => joints[boneOf(side, b)] as Vec3;
  const wrist = at(HAND);
  const across = unit(sub(at(FINGER + 9), at(FINGER)));
  const along = unit(sub(at(FINGER + 3), wrist));
  let palm = unit(cross(across, along));
  if (palm[0] * sg > 0) palm = mul(palm, -1);
  const curl = unit(cross(along, palm));
  for (let n = 0; n < FINGERS; n++) {
    const b = FINGER + 3 * n;
    const a = qmul(hand, qaxis(curl, 82 * RAD));
    const c = qmul(hand, qaxis(curl, (82 + 98) * RAD));
    const d = qmul(hand, qaxis(curl, (82 + 98 + 55) * RAD));
    out[boneOf(side, b)] = a;
    out[boneOf(side, b + 1)] = c;
    out[boneOf(side, b + 2)] = d;
  }
  // The thumb aims across the closed fingers (at the middle finger's second joint, closed).
  const base = at(THUMB);
  const mid = at(THUMB + 1);
  const dir = unit(sub(mid, base));
  const knuckle = at(FINGER + 3);
  const closedPip = add(knuckle, rotate(qaxis(curl, 82 * RAD), sub(at(FINGER + 4), knuckle)));
  const aim = unit(sub(closedPip, base));
  const toAim = qfromTo(dir, aim);
  out[boneOf(side, THUMB)] = qmul(hand, qslerp(ID, toAim, 0.6));
  out[boneOf(side, THUMB + 1)] = qmul(hand, toAim);
}

/** The arm's rotations from where the upper arm and the forearm should point, and the palm. */
function aimArm(
  joints: Vec3[],
  side: 0 | 1,
  girdle: Q,
  upTo: Vec3,
  foreTo: Vec3,
  palmTo: Vec3,
  supShare: number,
  out: Q[],
) {
  const sg = side === 0 ? 1 : -1;
  const at = (b: number) => joints[boneOf(side, b)] as Vec3;
  const u0 = unit(sub(at(FOREARM), at(HUMERUS)));
  const f0 = unit(sub(at(HAND), at(FOREARM)));
  const up = unit(upTo);
  const fore = unit(foreTo);
  // The upper arm swung there, then turned about itself so the elbow's hinge lies across upper and fore.
  const aimed = qfromTo(u0, up);
  const hinge = unit(cross(u0, f0));
  const hingeTo = unit(cross(up, fore));
  const qu = qmul(qtwist(up, rotate(aimed, hinge), hingeTo), aimed);
  const qf = qmul(qfromTo(rotate(qu, f0), fore), qu);
  // The palm (at rest toward the thigh) turned as far as asked, along the forearm's far end.
  const across = unit(sub(at(FINGER + 9), at(FINGER)));
  const along = unit(sub(at(FINGER + 3), at(HAND)));
  let palm = unit(cross(across, along));
  if (palm[0] * sg > 0) palm = mul(palm, -1);
  const sup = qtwist(fore, rotate(qf, palm), palmTo);
  const part = qslerp(ID, sup, supShare);
  const far = qmul(part, qf);
  out[boneOf(side, GIRDLE)] = girdle;
  out[boneOf(side, HUMERUS)] = qslerp(aimed, qu, 0.3);
  out[boneOf(side, UPPER)] = qu;
  out[boneOf(side, FOREARM)] = qf;
  out[boneOf(side, TWIST)] = far;
  out[boneOf(side, HAND)] = far;
  fist(joints, side, far, out);
}

/** The elbow that keeps both bones' lengths between a shoulder and a wrist, bent toward pole. */
function solveElbow(sh: Vec3, wr: Vec3, l1: number, l2: number, pole: Vec3): Vec3 {
  const d = sub(wr, sh);
  const len = Math.min(Math.hypot(...d), (l1 + l2) * 0.999);
  const axis = unit(d);
  const a = (l1 * l1 - l2 * l2 + len * len) / (2 * len);
  const h = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
  const off = unit(sub(pole, mul(axis, dot(pole, axis))));
  return add(add(sh, mul(axis, a)), mul(off, h));
}

/** Where a joint's child lands under a chain of world rotations: for the arm's IK. */
function shoulderUnder(joints: Vec3[], side: 0 | 1, girdle: Q): Vec3 {
  const sc = joints[boneOf(side, GIRDLE)] as Vec3;
  const gh = joints[boneOf(side, HUMERUS)] as Vec3;
  return add(sc, rotate(girdle, sub(gh, sc)));
}

/** A pose on this body's joints. Standing is every bone at rest. */
export function poseTarget(name: PoseName, joints: Vec3[], body: PoseBody): PoseTarget {
  const rotations: Q[] = new Array(BONE_COUNT).fill(0).map((): Q => [...ID]);
  if (name === "stand") return { rotations, flex: [0, 0] };
  for (const side of [0, 1] as const) {
    const sg = side === 0 ? 1 : -1;
    const at = (b: number) => joints[boneOf(side, b)] as Vec3;
    if (name === "biceps") {
      const girdle = qaxis([0, 0, sg], 13 * RAD);
      aimArm(
        joints,
        side,
        girdle,
        [sg, -0.02, 0.42],
        [-0.3 * sg, 1, 0.5],
        [-sg, 0, 0.7],
        1,
        rotations,
      );
    } else {
      // Shoulders forward and up a little; the wrist just off the waist's side, the elbow out.
      const girdle = qmul(qaxis([0, sg, 0], -9 * RAD), qaxis([0, 0, sg], 6 * RAD));
      const sh = shoulderUnder(joints, side, girdle);
      const l1 = Math.hypot(...sub(at(FOREARM), at(HUMERUS)));
      const l2 = Math.hypot(...sub(at(HAND), at(FOREARM)));
      const { halfWidth, y, z } = body.waist;
      const wrist: Vec3 = [sg * (halfWidth + 0.056), y + 0.015, z - 0.025];
      const elbow = solveElbow(sh, wrist, l1, l2, [sg, -0.1, 0.5]);
      aimArm(
        joints,
        side,
        girdle,
        sub(elbow, sh),
        sub(wrist, elbow),
        [0.15 * sg, -0.35, -1],
        1,
        rotations,
      );
    }
  }
  return { rotations, flex: name === "biceps" ? [1, 0.2] : [0.35, 1] };
}

const ease = (t: number) => {
  const x = Math.min(Math.max(t, 0), 1);
  return x * x * x * (x * (6 * x - 15) + 10);
};
/**
 * Between standing and a pose, t from 0 to 1, each bone along its own shortest turn. Going to the
 * pose the fingers close first and the upper arm leads, so a fist swings out round the waist; going
 * back, the same in reverse. All together they would cut through the trunk.
 */
function blendPose(a: PoseTarget, b: PoseTarget, t: number, toStand: boolean): PoseTarget {
  const u = toStand ? 1 - t : t;
  const shares = [ease(u / 0.7), ease((u - 0.3) / 0.7), ease(u / 0.4)];
  const eased = ease(t);
  const rotations: Q[] = [[...ID]];
  // Each joint's own turn, relative to its parent: an elbow can then only flex on the way.
  for (let i = 1; i < a.rotations.length; i++) {
    const local = (i - 1) % SIDE_BONES;
    const share = shares[local <= UPPER ? 0 : local <= HAND ? 1 : 2] as number;
    const parent = PARENTS[i] as number;
    const from = qmul(qinverse(a.rotations[parent] as Q), a.rotations[i] as Q);
    const to = qmul(qinverse(b.rotations[parent] as Q), b.rotations[i] as Q);
    rotations[i] = qmul(rotations[parent] as Q, qslerp(from, to, toStand ? 1 - share : share));
  }
  return {
    rotations,
    flex: [
      a.flex[0] + eased * (b.flex[0] - a.flex[0]),
      a.flex[1] + eased * (b.flex[1] - a.flex[1]),
    ],
  };
}

/**
 * The turn from one pose to another at t, 0 to 1. Between two poses it goes by way of standing: the
 * forearm's short way from one to the other crosses the chest.
 */
export function turnPose(
  from: PoseTarget,
  to: PoseTarget,
  stand: PoseTarget,
  via: boolean,
  toStand: boolean,
  t: number,
): PoseTarget {
  if (!via) return blendPose(from, to, t, toStand);
  return t < 0.5 ? blendPose(from, stand, 2 * t, true) : blendPose(stand, to, 2 * t - 1, false);
}

/**
 * Each bone's dual quaternion for this pose, 8 numbers per bone (rotation, then dual part), its
 * pivots carried down the chain: a rigid move, so no bone's length ever changes.
 */
export function poseBones(pose: PoseRig, joints: Vec3[], target: PoseTarget): Float32Array {
  const out = new Float32Array(8 * BONE_COUNT);
  const placed: Vec3[] = new Array(BONE_COUNT);
  for (let b = 0; b < BONE_COUNT; b++) {
    const q = target.rotations[b] as Q;
    const parent = pose.parent[b] as number;
    const pivot = joints[b] as Vec3;
    let at = pivot;
    if (parent > 0)
      at = add(
        placed[parent] as Vec3,
        rotate(target.rotations[parent] as Q, sub(pivot, joints[parent] as Vec3)),
      );
    placed[b] = at;
    const t = sub(at, rotate(q, pivot));
    // dual = ½ (t, 0) q
    const d = qmul([t[0] / 2, t[1] / 2, t[2] / 2, 0], q);
    out.set(q, 8 * b);
    out.set(d, 8 * b + 4);
  }
  return out;
}

/** Where a bone's move takes a point: the tests read the pose's joints with it. */
export function posedPoint(bones: Float32Array, bone: number, p: Vec3): Vec3 {
  const o = 8 * bone;
  const q: Q = [
    bones[o] as number,
    bones[o + 1] as number,
    bones[o + 2] as number,
    bones[o + 3] as number,
  ];
  const d: Q = [
    bones[o + 4] as number,
    bones[o + 5] as number,
    bones[o + 6] as number,
    bones[o + 7] as number,
  ];
  return add(rotate(q, p), dualShift(q, d));
}
const dualShift = (q: Q, d: Q): Vec3 => [
  2 * (q[3] * d[0] - d[3] * q[0] + q[1] * d[2] - q[2] * d[1]),
  2 * (q[3] * d[1] - d[3] * q[1] + q[2] * d[0] - q[0] * d[2]),
  2 * (q[3] * d[2] - d[3] * q[2] + q[0] * d[1] - q[1] * d[0]),
];

/** What the shader draws, on the CPU: a fitted layer's positions in a pose. Standing: the same array. */
export function poseLayer(
  position: Float32Array,
  w: PoseWeights,
  bones: Float32Array,
  flex: readonly [biceps: number, lats: number],
  seg: (v: number) => number,
): Float32Array {
  const n = position.length / 3;
  const out = new Float32Array(3 * n);
  for (let v = 0; v < n; v++) {
    const code = seg(v);
    const f = (code === 1 || code === 2 ? flex[0] : code === 0 ? flex[1] : 0) * (FLEX_M / 127);
    const x = (position[3 * v] as number) + f * (w.flex[3 * v] as number);
    const y = (position[3 * v + 1] as number) + f * (w.flex[3 * v + 1] as number);
    const z = (position[3 * v + 2] as number) + f * (w.flex[3 * v + 2] as number);
    let [rx, ry, rz, rw, dx, dy, dz, dw] = [0, 0, 0, 0, 0, 0, 0, 0];
    let first = 0;
    for (let i = 0; i < 4; i++) {
      const wt = (w.weights[4 * v + i] as number) / 255;
      if (!wt) continue;
      const o = 8 * (w.bones[4 * v + i] as number);
      if (i === 0) first = o;
      const sign =
        (bones[first] as number) * (bones[o] as number) +
          (bones[first + 1] as number) * (bones[o + 1] as number) +
          (bones[first + 2] as number) * (bones[o + 2] as number) +
          (bones[first + 3] as number) * (bones[o + 3] as number) <
        0
          ? -wt
          : wt;
      rx += sign * (bones[o] as number);
      ry += sign * (bones[o + 1] as number);
      rz += sign * (bones[o + 2] as number);
      rw += sign * (bones[o + 3] as number);
      dx += sign * (bones[o + 4] as number);
      dy += sign * (bones[o + 5] as number);
      dz += sign * (bones[o + 6] as number);
      dw += sign * (bones[o + 7] as number);
    }
    const l = Math.sqrt(rx * rx + ry * ry + rz * rz + rw * rw) || 1;
    rx /= l;
    ry /= l;
    rz /= l;
    rw /= l;
    dx /= l;
    dy /= l;
    dz /= l;
    dw /= l;
    // rotate() and dualShift(), inlined: this runs for every vertex of the body.
    const cx = ry * z - rz * y + rw * x;
    const cy = rz * x - rx * z + rw * y;
    const cz = rx * y - ry * x + rw * z;
    out[3 * v] = x + 2 * (ry * cz - rz * cy) + 2 * (rw * dx - dw * rx + ry * dz - rz * dy);
    out[3 * v + 1] = y + 2 * (rz * cx - rx * cz) + 2 * (rw * dy - dw * ry + rz * dx - rx * dz);
    out[3 * v + 2] = z + 2 * (rx * cy - ry * cx) + 2 * (rw * dz - dw * rz + rx * dy - ry * dx);
  }
  return out;
}
