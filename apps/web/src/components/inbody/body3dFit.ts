import { GIRTH, type InBodySegment, type Muscle, type Sex, SITES, type Site } from "@forge/engine";

/**
 * The anatomical body sized to its owner: stature to the profile height and, at each of Forge's 10
 * tape sites (placed per the measuring guide, packages/content SITE_HOW_VI), the girth to the tape.
 * Pure arithmetic on typed arrays, no three.js: tools/body3d builds the meshes and body3d.json, the
 * scene loads them (body3dAsset.ts reads a loaded mesh into a FitMesh), and the fit runs on the CPU.
 *
 * Two layers, because the tape goes round the skin, not the muscles:
 * - the skin envelope (skin.glb, drawn as a translucent fat-and-skin shell) is sized to the girth;
 * - the muscles (ecorche.glb) are sized to the girth minus 2π × the fat-and-skin thickness, the
 *   thickness from the InBody segment's fat mass spread over that segment's skin. A lean body shows
 *   its muscles almost at the tape; a fat one shows smaller muscles under a thicker shell, so the
 *   InBody numbers shape the body as much as the tape does.
 *
 * The deformation is horizontal: every point moves in its own level plane, away from or toward the
 * centre line of its chain (the trunk, an arm or a leg) by that chain's scale at that height, so the
 * stature never changes and the tape plane of a site (perpendicular to its bone) sees its section
 * scaled almost exactly by the site's scale. Scales are set at each site, held flat across its tape
 * plane and run smoothly (monotone cubic) between sites; limbs carry the trunk's scale at their root
 * and move with the trunk's change there, and the build's _limb weights blend the trunk and limb
 * fields over the shoulders and hips, so no shell tears. A few passes of measure-and-correct bring
 * every site to its target well inside ±0.3 cm.
 *
 * The shoulders have no rig site. Left alone they follow the arm and chest scales and read far over
 * a lean man's tape, so a ring of their own (shoulderTarget) sets how far the shoulder girdle moves:
 * the arm, deltoid, scapula and clavicle slide level toward the midline together, keeping their
 * shape, and only the soft tissue between them and the spine and sternum takes up the move.
 */

export type Vec3 = [x: number, y: number, z: number];
type Limb = Exclude<InBodySegment, "trunk">;
/** The rig's tape sites; the shoulder is a ring of its own (see shoulderTarget). */
export type TapeSite = Exclude<Site, "shoulder">;
export const TAPE_SITES = SITES.filter((s): s is TapeSite => s !== "shoulder");
/** Every girth the body can show a ring for: the rig's sites, and the shoulder ring when it is pinned. */
export type RingSite = TapeSite | "shoulder";
export const RING_SITES: readonly RingSite[] = SITES;
/** A centre line the fit scales about: the trunk (with neck and head), each arm, each leg. */
export type Chain = "trunk" | Limb;
/** The order of the four _limb weight channels (the trunk's weight is what they leave). */
export const LIMBS = ["leftArm", "rightArm", "leftLeg", "rightLeg"] as const satisfies Limb[];
type LimbSite = "arm" | "forearm" | "wrist" | "thigh" | "calf" | "ankle";
const LIMB_SITES = [
  "arm",
  "forearm",
  "wrist",
  "thigh",
  "calf",
  "ankle",
] as const satisfies LimbSite[];
/**
 * Forge's ten sites (limbs on the right, as Forge measures them) and the left twins of the six limb
 * sites, which follow the right tape scaled by the InBody left/right difference.
 */
export type SiteKey = TapeSite | `${LimbSite}L`;
export const SITE_KEYS: readonly SiteKey[] = [
  ...TAPE_SITES,
  ...LIMB_SITES.map((s) => `${s}L` as const),
];

/** A tape site of the rig, rest model metres (y up, soles at 0, z toward the viewer, left at +x). */
export interface RigSite {
  chain: Chain;
  /** The plane's point on its chain's centre line. */
  origin: Vec3;
  /** Up the bone (limbs), straight up (chest, waist, hip) or 15° forward of up (neck). */
  normal: Vec3;
  /** Fit classes (0 trunk with head and neck, 1–4 in LIMBS order) the tape goes round. */
  classes: number[];
  /** Section points farther than this from the origin are not this site's (null: none). */
  radius: number | null;
  /** The girths of the rest meshes. */
  rest: { muscleCm: number; skinCm: number };
  /** Where Forge's guide puts the tape, in the build's words. */
  note: string;
}
interface Joint {
  /** The joint centre's x and z; its height is y_root. */
  root: [x: number, z: number];
  y_root: number;
}
export interface Body3DRig {
  version: 1;
  /** Rest stature, metres. */
  height: number;
  /** Centre lines sampled every centimetre of height (clamped beyond their ends). */
  chains: Record<Chain, { y: number[]; x: number[]; z: number[] }>;
  joints: Record<"leftArm" | "rightArm", Joint & { y_elbow: number; y_styloid: number }> &
    Record<"leftLeg" | "rightLeg", Joint & { y_knee: number; y_malleolus: number }>;
  sites: Record<SiteKey, RigSite>;
  /** Skin area per InBody segment at rest, for the fat thickness. */
  skinAreaCm2: Record<InBodySegment, number>;
}
export type PartKind = "muscle" | "tendon" | "aponeurosis" | "bone" | "cartilage" | "eye" | "other";
/** One tappable piece: a sculpted muscle, tendon or bone (a few shells are split in two or three). */
export interface Body3DPart {
  id: number;
  /** The label code ("PM", "DE", "TLF", "Tibia", …). */
  code: string;
  vi: string;
  en: string;
  /** Latin (Terminologia Anatomica). */
  la: string;
  abbr: string;
  /** The Forge muscle group it trains under, if any. */
  group: Muscle | null;
  kind: PartKind;
  /** The InBody segment it tints with (null: head and neck, drawn neutral). */
  segment: InBodySegment | null;
  side: "L" | "R" | "mid";
  /** The sculpt shell it comes from ("Object_23:4"), or the atlas bone ("z:Femur.l"). */
  shell: string;
}
/** A long bone's joints as placed in the rest model: its head's centre, its far hinge and that hinge's axis. */
export interface BoneJoint {
  head: Vec3;
  hinge: Vec3;
  axis: Vec3;
}
export type SkeletonJoints = Partial<
  Record<"HumerusL" | "HumerusR" | "FemurL" | "FemurR", BoneJoint>
>;
/** public/body3d/body3d.json */
export interface Body3DManifest {
  version: 1;
  /** The CC BY 4.0 credit line for the sculpt. */
  credit: string;
  files: { muscle: string; skin: string; skeleton?: string };
  /** The sculpt's own maps per material name ("Thật"), WebP paths beside body3d.json. */
  textures: Record<string, { baseColor: string; normal: string }>;
  groups: Muscle[];
  /** Indexed by the first component of the _part attribute. */
  parts: Body3DPart[];
  rig: Body3DRig;
  /**
   * The bones the sculpt lacks (ribs, vertebrae, sacrum, humerus, femur, kneecap), from Z-Anatomy
   * (CC BY-SA 4.0), in files.skeleton: their credit line, the sculpt's stand-in parts they replace
   * while the skeleton shows, and the joints read from them.
   */
  skeleton?: { credit: string; replaces: number[]; joints: SkeletonJoints };
  /**
   * The sculpt's per-vertex detail (tools/body3d/build_detail.py), when the meshes carry it: the
   * span in metres that the _fibre attribute's two coordinates are stored over.
   */
  detail?: { fibreRange: number };
  /** The build's content version, and each file's bytes (the model's cache and its progress). */
  bundle?: { version: string; sizes: Record<string, number> };
}

/** One InBody segment reading: kg, and % of the device's standard (lean) or normal (fat). */
export interface SegmentReading {
  kg: number;
  pct: number;
}
export type SegmentReadings = Record<InBodySegment, SegmentReading>;
/** Everything the body is sized from. */
export interface BodyNumbers {
  /** Profile height. */
  heightCm: number;
  sex: Sex;
  /** Latest tape girths on the skin, cm; any subset (see latestGirths). */
  girths: Partial<Record<TapeSite | "shoulder", number>>;
  /** InBody segmental lean mass (the latest scan's `lean`). */
  lean?: SegmentReadings | null;
  /** InBody segmental fat mass (the latest scan's `fat`). */
  fat?: SegmentReadings | null;
}
/** Where a site's girth came from: the tape, the InBody segment against a standard body, or neither. */
export type GirthSource = "tape" | "inbody" | "neutral";
/** The shoulder ring's girth on the skin, which the girdle's move is solved to read. */
export interface ShoulderTarget {
  skinCm: number;
  source: "tape" | "estimate";
}
export interface SiteTarget {
  /** The tape girth the skin shell is sized to. */
  skinCm: number;
  /** The girth the muscle surface is sized to: skinCm − 2π × fatCm. */
  muscleCm: number;
  /** Skin plus subcutaneous fat at the site, cm. */
  fatCm: number;
  source: GirthSource;
}

/** Epidermis and dermis over the fat, cm. [Claude] typical adult skin is 1–2 mm. */
export const SKIN_CM = 0.15;
const FAT_KG_PER_L = 0.9;
/** Fat-free mass density (two-compartment model). */
const LEAN_KG_PER_L = 1.1;
/** Share of a segment's fat that lies under its skin (the rest is visceral or between muscles). [Claude] */
const SUBCUTANEOUS = { trunk: 0.7, limb: 1 } as const;
/** A site's fat thickness against its segment's mean, from typical skinfold ratios. [Claude] */
const SITE_FAT: Record<TapeSite, number> = {
  chest: 0.6,
  waist: 1.3,
  hip: 1.1,
  neck: 0.5,
  arm: 1.2,
  forearm: 0.8,
  wrist: 0.4,
  thigh: 1.3,
  calf: 0.8,
  ankle: 0.35,
};
/**
 * The device's standard body, what InBody's 100 % means: BMI 22 and its standard fat %, segment
 * shares of that weight as lean and fat mass (men from an InBody270 sheet's own standards), and the
 * tape girths of such a body as a fraction of stature (the arm flexed, as Forge measures it).
 * [Claude] estimates; they size a site only when neither the tape nor the InBody has it.
 */
const STANDARD: Record<
  Sex,
  {
    pbf: number;
    lean: Record<"arm" | "trunk" | "leg", number>;
    fat: Record<"arm" | "trunk" | "leg", number>;
    girth: Record<TapeSite, number>;
  }
> = {
  male: {
    pbf: 0.15,
    lean: { arm: 0.041, trunk: 0.327, leg: 0.114 },
    fat: { arm: 0.05, trunk: 0.42, leg: 0.17 },
    girth: {
      chest: 0.523,
      waist: 0.459,
      hip: 0.541,
      arm: 0.183,
      forearm: 0.154,
      wrist: 0.096,
      neck: 0.215,
      thigh: 0.308,
      calf: 0.206,
      ankle: 0.125,
    },
  },
  female: {
    pbf: 0.23,
    lean: { arm: 0.036, trunk: 0.31, leg: 0.112 },
    fat: { arm: 0.055, trunk: 0.4, leg: 0.19 },
    girth: {
      chest: 0.525,
      waist: 0.4375,
      hip: 0.5875,
      arm: 0.169,
      forearm: 0.144,
      wrist: 0.091,
      neck: 0.194,
      thigh: 0.3375,
      calf: 0.2125,
      ankle: 0.128,
    },
  },
};
const STANDARD_BMI = 22;
const SHOULDER_PER_CHEST = 1.186;
// ponytail: GIRDLE_IN_MAX stops this short on a lean body: 2.5 cm a side reads 103.5 of the owner's
// 97.3 cm. Going further crumples the pec's outer fold and puts the arm into the chest wall.
// Ceiling: a lean body reads about 6 cm wide. Upgrade path: a thinner sculpt, then a higher cap.
/** ANSUR II men's shoulder circumference over stature: lean P10 0.59, all men's range 0.52–0.79. */
const SHOULDER_PER_STATURE = { min: 0.56, max: 0.8 };
/** Used when the profile has no usable height. */
const DEFAULT_HEIGHT_CM: Record<Sex, number> = { male: 170, female: 158 };

const segmentPart = (s: InBodySegment) =>
  s === "trunk" ? "trunk" : s.endsWith("Arm") ? "arm" : "leg";

/** The InBody segment a site's tape goes round (left twins: the left limb). */
export function siteSegment(key: SiteKey): InBodySegment {
  const base = baseSite(key);
  const side = key.endsWith("L") ? "left" : "right";
  if (base === "arm" || base === "forearm" || base === "wrist") return `${side}Arm`;
  if (base === "thigh" || base === "calf" || base === "ankle") return `${side}Leg`;
  return "trunk";
}
const baseSite = (key: SiteKey): TapeSite =>
  (key.endsWith("L") ? key.slice(0, -1) : key) as TapeSite;

const usable = (r: SegmentReading | undefined): r is SegmentReading =>
  !!r && Number.isFinite(r.kg) && r.kg >= 0 && Number.isFinite(r.pct) && r.pct > 0;

/** A profile height the fit can use, cm. */
export function heightOf(n: Pick<BodyNumbers, "heightCm" | "sex">): number {
  return Number.isFinite(n.heightCm) && n.heightCm >= 100 && n.heightCm <= 250
    ? n.heightCm
    : DEFAULT_HEIGHT_CM[n.sex];
}

/**
 * The girth each site is sized to, skin and muscle. A site's skin girth is the tape when there is
 * one in range; else the standard body's girth scaled by the InBody segment's volume against its
 * standard (√ of lean/1.1 + fat/0.9 litres over the same at 100 %); else the standard body's. The
 * left limbs take the right tape times √ of the InBody left/right volumes. The muscle girth is the
 * skin girth minus 2π × (skin + subcutaneous fat), the fat from the segment's InBody fat mass (or
 * the standard's) over that segment's skin area, weighted per site.
 */
export function bodyTargets(rig: Body3DRig, n: BodyNumbers): Record<SiteKey, SiteTarget> {
  const heightCm = heightOf(n);
  const std = STANDARD[n.sex];
  const stdWeight = STANDARD_BMI * (heightCm / 100) ** 2;
  const k = heightCm / 100 / rig.height;
  const stdLean = (s: InBodySegment) => std.lean[segmentPart(s)] * stdWeight;
  const stdFat = (s: InBodySegment) => std.fat[segmentPart(s)] * std.pbf * stdWeight;
  const reading = (from: SegmentReadings | null | undefined, s: InBodySegment) => {
    const r = from?.[s];
    return usable(r) ? r : null;
  };
  /** Litres of the segment, and of the same segment at the device's 100 %; null without InBody. */
  const volume = (s: InBodySegment) => {
    const lean = reading(n.lean, s);
    const fat = reading(n.fat, s);
    if (!lean && !fat) return null;
    const leanKg = lean?.kg ?? stdLean(s);
    const leanStd = lean ? lean.kg / (lean.pct / 100) : stdLean(s);
    const fatKg = fat?.kg ?? stdFat(s);
    const fatStd = fat ? fat.kg / (fat.pct / 100) : stdFat(s);
    return {
      now: leanKg / LEAN_KG_PER_L + fatKg / FAT_KG_PER_L,
      std: leanStd / LEAN_KG_PER_L + fatStd / FAT_KG_PER_L,
    };
  };
  const tape = (site: TapeSite) => {
    const cm = n.girths[site];
    const { minCm, maxCm } = GIRTH[site];
    return typeof cm === "number" && Number.isFinite(cm) && cm >= minCm && cm <= maxCm ? cm : null;
  };
  const fallback = (site: TapeSite, s: InBodySegment): [number, GirthSource] => {
    const base = std.girth[site] * heightCm;
    const v = volume(s);
    return v ? [base * Math.sqrt(v.now / v.std), "inbody"] : [base, "neutral"];
  };
  const fatCm = (site: TapeSite, s: InBodySegment) => {
    const kg = reading(n.fat, s)?.kg ?? stdFat(s);
    const share = s === "trunk" ? SUBCUTANEOUS.trunk : SUBCUTANEOUS.limb;
    const litres = (kg * share) / FAT_KG_PER_L;
    const areaCm2 = rig.skinAreaCm2[s] * k * k;
    return SKIN_CM + (SITE_FAT[site] * litres * 1000) / areaCm2;
  };
  const out = {} as Record<SiteKey, SiteTarget>;
  for (const key of SITE_KEYS) {
    const site = baseSite(key);
    const seg = siteSegment(key);
    const right = key === site ? null : siteSegment(site);
    const tapeCm = tape(site);
    let skinCm: number;
    let source: GirthSource;
    if (tapeCm !== null) {
      // A left twin: the right tape times the InBody left/right volume ratio, when both are there.
      const vl = right ? volume(seg) : null;
      const vr = right ? volume(right) : null;
      skinCm = vl && vr ? tapeCm * Math.sqrt(vl.now / vr.now) : tapeCm;
      source = "tape";
    } else {
      [skinCm, source] = fallback(site, seg);
    }
    const fat = fatCm(site, seg);
    // A thickness that would leave less than 60 % of the girth to the muscles is not a body.
    const muscleCm = Math.max(skinCm - 2 * Math.PI * fat, 0.6 * skinCm);
    out[key] = { skinCm, muscleCm, fatCm: (skinCm - muscleCm) / (2 * Math.PI), source };
  }
  return out;
}

/**
 * The shoulder ring's target, or null: the shoulders stay as the other sites leave them.
 * With a shoulder tape, the tape. With only a chest tape, a population estimate, not a measurement:
 * ANSUR II lean men (waist/height < 0.45, n = 336) have shoulder / chest median 1.186. It narrows or
 * widens toward chest × 1.186, kept within SHOULDER_PER_STATURE so an unusual chest cannot drag the
 * shoulders with it.
 */
export function shoulderTarget(
  n: BodyNumbers,
  targets: Record<SiteKey, SiteTarget>,
): ShoulderTarget | null {
  const cm = n.girths.shoulder;
  const { minCm, maxCm } = GIRTH.shoulder;
  if (typeof cm === "number" && Number.isFinite(cm) && cm >= minCm && cm <= maxCm)
    return { skinCm: cm, source: "tape" };
  if (targets.chest.source !== "tape") return null;
  const h = heightOf(n);
  const est = Math.min(
    SHOULDER_PER_STATURE.max * h,
    Math.max(SHOULDER_PER_STATURE.min * h, targets.chest.skinCm * SHOULDER_PER_CHEST),
  );
  return { skinCm: est, source: "estimate" };
}

const jointLevel = (rig: Body3DRig) => (rig.joints.leftArm.y_root + rig.joints.rightArm.y_root) / 2;
/** The heights the shoulder ring is read at, rest model. */
export const shoulderLevels = (rig: Body3DRig) => RING_BELOW_JOINT.map((d) => jointLevel(rig) - d);

/** The latest reading of each site from GET /api/body's `series` (each site's logs, any order). */
export function latestGirths(
  series: Partial<Record<TapeSite | "shoulder", ReadonlyArray<{ day: string; cm: number }>>>,
): Partial<Record<TapeSite | "shoulder", number>> {
  const out: Partial<Record<TapeSite | "shoulder", number>> = {};
  for (const site of [...TAPE_SITES, "shoulder"] as const) {
    let best: { day: string; cm: number } | null = null;
    for (const log of series[site] ?? []) if (!best || log.day > best.day) best = log;
    if (best) out[site] = best.cm;
  }
  return out;
}

// ------------------------------------------------------------------------------------------------
// The fit

/** One mesh to fit, in the model's frame (metres, y up, soles at 0), e.g. from fitMeshOf(). */
export interface FitMesh {
  /** Rest positions, xyz per vertex. */
  position: Float32Array;
  normal?: Float32Array | null;
  /** xyzw per vertex. */
  tangent?: Float32Array | null;
  /** The _limb weights, four per vertex in LIMBS order: 0–255 (Uint8Array) or 0–1. */
  limb: Uint8Array | Float32Array;
  /** Fit class per vertex: 0 trunk (with head and neck), 1–4 in LIMBS order. */
  cls: Uint8Array;
  index: Uint32Array | Uint16Array;
  /**
   * Rides the fit without a say in it (the skeleton file's bones): it moves as the muscles round
   * it move, no tape reads it and the skin is not cleared off it, so the fit is the same to the
   * byte with it or without.
   */
  passive?: boolean;
}
/** A fitted mesh, model frame (metres, soles at y = 0). */
export interface FitLayer {
  position: Float32Array;
  normal: Float32Array | null;
  tangent: Float32Array | null;
}
/** Where a site's tape sits on the fitted mesh, and what it reads. */
export interface FitSite {
  origin: Vec3;
  normal: Vec3;
  /** The tape on the fitted mesh, cm. */
  cm: number;
  targetCm: number;
  /** The tape's path: the convex hull of the section, xyz per point, model frame. */
  ring: Float32Array;
}
export interface FitResult {
  meshes: FitLayer[];
  sites: Record<SiteKey, FitSite>;
  /** Rest model → this body: the uniform height scale. */
  scale: number;
  /**
   * The skeleton's moves, which the skin shell takes from the muscles so the two stay one inside
   * the other: how far each limb moved with the trunk (rest-scale metres), and the chest's pivot.
   */
  skeleton: Skeleton;
  /** Measure-and-correct passes it took. */
  iterations: number;
  /** The worst site, |tape − target|, cm. */
  maxErrorCm: number;
  /** The shoulder ring on this mesh, when it was pinned: its reading and the tape's path (as a site's ring). */
  shoulder: { cm: number; targetCm: number; ring: Float32Array } | null;
}
/** What the skin layer takes from the muscle layer's fit. */
export interface Skeleton {
  moves: Record<Limb, LimbMove>;
  /** How far in front of the trunk's centre line the chest scales front to back, rest metres. */
  pivot: number;
  /** How far the shoulder girdle moved as one toward the midline, rest metres (negative: outward). */
  girdle: number;
}
export interface Fitter {
  /** Each site's girth on the rest meshes, cm at the rest height. */
  restCm: Record<SiteKey, number>;
  /** The rest meshes it fits. */
  meshes: readonly FitMesh[];
  /** Reads the tapes of the last fit again, on its meshes as they are now. */
  reread(result: FitResult): void;
  /**
   * Fit to a height and a girth per site (cm, every SiteKey). `skeleton`: the limbs' moves, chest
   * pivot and girdle to use instead of this layer's own (the layers share one skeleton).
   * `shoulderCm`: solve the girdle's move so the shoulder ring reads this girth.
   */
  fit(
    heightCm: number,
    targetCm: Record<SiteKey, number>,
    skeleton?: Skeleton,
    shoulderCm?: number | null,
  ): FitResult;
}

const GRID = 0.001; // m: the y step the scale profiles are sampled at
const TOLERANCE_CM = 0.005;
const MAX_PASSES = 8;
/** Scales past these are clamped (a typo'd girth must not turn the body inside out). */
const S_MIN = 0.45;
const S_MAX = 2.2;
/**
 * How much of the chest's change the shoulder joints take. [Claude] biacromial breadth runs about
 * 0.22 of stature in men across builds; at 0.2 the owner's (chest 82 cm against the sculpt's
 * 105) keeps 0.214 and a big chest barely widens them.
 */
const SHOULDER_SHARE = 0.2;
/**
 * Where between the chest's centre line (0) and its front (1) the chest scales about, front to
 * back. [Claude] at 0.75 the owner's chest front stays ahead of his belly, as on a lean man.
 */
const PIVOT_TO_FRONT = 0.75;
/** The armpit, below the chest tape: from there down an arm moves with the chest wall. */
const ARMPIT_BELOW_CHEST = 0.03;
/** A forearm probe thinner than the wrist's tape lifts the span to read this share of it. */
const PROBE_LIFT = 1.01;
/**
 * The shoulder ring (ANSUR shoulder circumference): level, round the trunk and both upper arms, at
 * the deltoids' widest. The widest level moves with the fit, so tapes at these heights under the
 * shoulder joints stand in for it (the unpinned hull peaks at 0.05 to 0.08) and the fit pins the
 * largest reading.
 */
const RING_BELOW_JOINT = [0.065, 0.05, 0.035, 0.02, 0.005];
const RING_KEY = "shoulderRing";
/** On the trunk the girdle is whole from this far under the joints to over the acromions. */
const GIRDLE_FULL_BELOW_JOINT = 0.07;
const GIRDLE_CAP_ABOVE_JOINT = 0.05;
/** Gone by here, for the neck and head. */
const GIRDLE_TOP_ABOVE_JOINT = 0.1;
/**
 * The girdle moves as one past GIRDLE_FROM + GIRDLE_SPAN off the midline (rest metres): the deltoids,
 * the acromions and the arms. Nearer in, the pecs, traps and rhomboids take up the move, nothing at
 * the sternum and the spine.
 */
const GIRDLE_FROM = 0.02;
const GIRDLE_SPAN = 0.14;
/**
 * The share of the move the elbow and all below it take. The humerus runs straight from the moved
 * shoulder down to there, so the arm hangs from the narrower shoulder keeping its shape, tilted to
 * keep off the chest wall, which its tape holds where it is.
 */
const GIRDLE_ELBOW_SHARE = 0.4;
/**
 * The farthest it goes, in and out, rest metres. Inward, the farthest that still looks like a body: a
 * tape under that reads over (the owner stops near 103.5 cm). At 4 cm the pec's outer fold crumples,
 * the skin folds and the acromions are at 0.17 of stature.
 */
const GIRDLE_IN_MAX = 0.025;
const GIRDLE_OUT_MAX = 0.03;
/** Perimeter per metre of the move, the first guess: both sides, front and back. */
const RING_SLOPE = 4;
const RING_TOLERANCE_CM = 0.05;
/** The clearing pass may add this much to the ring before the skin is fitted again for it. */
const CLEAR_RING_CM = 0.2;

/** Monotone cubic (Fritsch–Carlson) through (x ascending, y), flat beyond the ends; value and slope. */
function pchip(xs: number[], ys: number[]): (x: number) => [number, number] {
  const n = xs.length;
  const h = xs.slice(1).map((x, i) => x - xs[i]);
  const d = h.map((hi, i) => (ys[i + 1] - ys[i]) / hi);
  const m = new Array<number>(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) continue;
    const w1 = 2 * h[i] + h[i - 1];
    const w2 = h[i] + 2 * h[i - 1];
    m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
  }
  return (x) => {
    if (x <= xs[0]) return [ys[0], 0];
    if (x >= xs[n - 1]) return [ys[n - 1], 0];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const t = (x - xs[i]) / h[i];
    const t2 = t * t;
    const t3 = t2 * t;
    const v =
      (2 * t3 - 3 * t2 + 1) * ys[i] +
      (t3 - 2 * t2 + t) * h[i] * m[i] +
      (-2 * t3 + 3 * t2) * ys[i + 1] +
      (t3 - t2) * h[i] * m[i + 1];
    const dv =
      ((6 * t2 - 6 * t) * ys[i] +
        (3 * t2 - 4 * t + 1) * h[i] * m[i] +
        (-6 * t2 + 6 * t) * ys[i + 1] +
        (3 * t2 - 2 * t) * h[i] * m[i + 1]) /
      h[i];
    return [v, dv];
  };
}

/**
 * Perimeter of the convex hull of 2D points (Andrew's monotone chain), and the hull's indices. Points
 * strictly inside the octagon of the eight extreme points cannot be on the hull and are dropped
 * first (Akl–Toussaint), which leaves a tape's section a few hundred points to sort.
 */
function hull2(us: number[], vs: number[]): { perimeter: number; idx: number[] } {
  const ext = [0, 0, 0, 0, 0, 0, 0, 0];
  const key = [
    (i: number) => us[i],
    (i: number) => us[i] + vs[i],
    (i: number) => vs[i],
    (i: number) => vs[i] - us[i],
    (i: number) => -us[i],
    (i: number) => -us[i] - vs[i],
    (i: number) => -vs[i],
    (i: number) => us[i] - vs[i],
  ];
  for (let i = 1; i < us.length; i++)
    for (let e = 0; e < 8; e++) if (key[e](i) > key[e](ext[e])) ext[e] = i;
  // The extremes run counter-clockwise; a point left of every octagon edge is strictly inside.
  const keep: number[] = [];
  for (let i = 0; i < us.length; i++) {
    let inside = true;
    for (let e = 0; e < 8 && inside; e++) {
      const a = ext[e];
      const b = ext[(e + 1) % 8];
      if (a === b) continue;
      const cr = (us[b] - us[a]) * (vs[i] - vs[a]) - (vs[b] - vs[a]) * (us[i] - us[a]);
      if (cr <= 1e-12) inside = false;
    }
    if (!inside) keep.push(i);
  }
  const order = keep.sort((a, b) => us[a] - us[b] || vs[a] - vs[b]);
  const cross = (o: number, a: number, b: number) =>
    (us[a] - us[o]) * (vs[b] - vs[o]) - (vs[a] - vs[o]) * (us[b] - us[o]);
  const lower: number[] = [];
  for (const i of order) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], i) <= 0)
      lower.pop();
    lower.push(i);
  }
  const upper: number[] = [];
  for (let k = order.length - 1; k >= 0; k--) {
    const i = order[k];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], i) <= 0)
      upper.pop();
    upper.push(i);
  }
  const idx = lower.slice(0, -1).concat(upper.slice(0, -1));
  let perimeter = 0;
  for (let k = 0; k < idx.length; k++) {
    const a = idx[k];
    const b = idx[(k + 1) % idx.length];
    perimeter += Math.hypot(us[b] - us[a], vs[b] - vs[a]);
  }
  return { perimeter, idx };
}

/** The scale field: per chain, sampled on the y grid (scale, its slope, centre x/z and their slopes). */
interface Field {
  s: Float64Array;
  ds: Float64Array;
  cx: Float64Array;
  cz: Float64Array;
  dcx: Float64Array;
  dcz: Float64Array;
  /**
   * The chain's horizontal move at each height and its slope (limbs: the trunk's displacement at
   * the joint, and an arm's at its armpit below it; zero for the trunk).
   */
  mx: Float64Array;
  mz: Float64Array;
  dmx: Float64Array;
  dmz: Float64Array;
}
/** A limb's move: at its root joint (x, z), and below the armpit (arms; legs: the same again). */
export type LimbMove = [x: number, z: number, xLow: number, zLow: number];

const CHAINS: readonly Chain[] = ["trunk", ...LIMBS];

export function createFitter(rig: Body3DRig, meshes: readonly FitMesh[]): Fitter {
  const H = rig.height;
  const nGrid = Math.ceil(H / GRID) + 2;
  // Centre lines on the grid (fixed) and their slopes.
  const centre = Object.fromEntries(
    CHAINS.map((c) => {
      const { y, x, z } = rig.chains[c];
      const cx = new Float64Array(nGrid);
      const cz = new Float64Array(nGrid);
      const dcx = new Float64Array(nGrid);
      const dcz = new Float64Array(nGrid);
      for (let g = 0; g < nGrid; g++) {
        const yy = g * GRID;
        let i = Math.min(Math.max(Math.floor((yy - y[0]) / (y[1] - y[0])), 0), y.length - 2);
        const t = Math.min(Math.max((yy - y[i]) / (y[i + 1] - y[i]), 0), 1);
        cx[g] = x[i] + t * (x[i + 1] - x[i]);
        cz[g] = z[i] + t * (z[i + 1] - z[i]);
        i = Math.min(Math.max(i, 1), y.length - 3);
        dcx[g] = (x[i + 2] - x[i - 1]) / (y[i + 2] - y[i - 1]);
        dcz[g] = (z[i + 2] - z[i - 1]) / (y[i + 2] - y[i - 1]);
      }
      return [c, { cx, cz, dcx, dcz }];
    }),
  ) as Record<Chain, Pick<Field, "cx" | "cz" | "dcx" | "dcz">>;

  // Per vertex, once: its grid cell and fraction along y (y never moves), and its limb weights as
  // fractions that never sum past 1 (two legs over the crotch share the limb part).
  const prep = meshes.map((m) => {
    const n = m.position.length / 3;
    const cellOf = new Uint16Array(n);
    const frac = new Float32Array(n);
    const w = new Float32Array(4 * n);
    const any = new Uint8Array(n);
    const scale = m.limb instanceof Uint8Array ? 1 / 255 : 1;
    for (let v = 0; v < n; v++) {
      const t = Math.min(Math.max(m.position[3 * v + 1] / GRID, 0), nGrid - 1.000001);
      cellOf[v] = Math.floor(t);
      frac[v] = t - cellOf[v];
      let sum = 0;
      for (let l = 0; l < 4; l++) sum += m.limb[4 * v + l] * scale;
      const norm = sum > 1 ? 1 / sum : 1;
      for (let l = 0; l < 4; l++) {
        w[4 * v + l] = m.limb[4 * v + l] * scale * norm;
        if (w[4 * v + l] > 0) any[v] = 1;
      }
    }
    return { cellOf, frac, w, any };
  });

  // Extra tapes, measured once at rest: every half centimetre of the forearm between the wrist and the
  // forearm sites, round the wrist's classes and perpendicular to the forearm. The sculpt's forearm
  // is slimmest some 11 cm above its wrist, so scaling straight from one site to the other would
  // pinch that span below the wrist's own tape (an hourglass); fit() keeps it at least that thick.
  const probes: Array<{ key: string; arm: "" | "L"; y: number; st: RigSite }> = [];
  for (const arm of ["", "L"] as const) {
    const w = rig.sites[`wrist${arm}`];
    const f = rig.sites[`forearm${arm}`];
    const c = rig.chains[w.chain];
    const y0 = w.origin[1] + 0.005;
    const y1 = f.origin[1] - 0.02;
    for (let y = y0; y <= y1; y += 0.005) {
      const i = Math.min(Math.max(Math.round((y - c.y[0]) / (c.y[1] - c.y[0])), 0), c.y.length - 1);
      probes.push({
        key: `probe${arm}${probes.length}`,
        arm,
        y,
        st: { ...w, origin: [c.x[i], y, c.z[i]], radius: f.radius },
      });
    }
  }
  /** The probes the forearm's field is floored at: above the wrist tape's plane, below the forearm's. */
  const probeOn = (p: (typeof probes)[number]) => {
    const span = (key: SiteKey) => {
      const { normal, rest } = rig.sites[key];
      const r = rest.muscleCm / 100 / (2 * Math.PI);
      return r * Math.sqrt(Math.max(0, 1 - normal[1] * normal[1])) + 0.004;
    };
    const w = `wrist${p.arm}` as SiteKey;
    const f = `forearm${p.arm}` as SiteKey;
    return (
      p.y > rig.sites[w].origin[1] + span(w) + 0.002 &&
      p.y < rig.sites[f].origin[1] - span(f) - 0.005
    );
  };
  const ringSites = new Map<string, RigSite>(
    shoulderLevels(rig).map((y, i) => {
      const g = Math.round(y / GRID);
      const site: RigSite = {
        ...rig.sites.chest,
        origin: [centre.trunk.cx[g], y, centre.trunk.cz[g]],
        normal: [0, 1, 0],
        classes: [0, 1, 2],
        radius: null,
      };
      return [`${RING_KEY}${i}`, site];
    }),
  );
  const ringKeys = [...ringSites.keys()];
  const tapeOf = (key: string): RigSite =>
    ringSites.get(key) ?? probes.find((p) => p.key === key)?.st ?? rig.sites[key as SiteKey];
  // How much of the trunk at each height moves with the girdle: from just above the chest tape, so
  // it stays as fitted, gone again before the neck tape. The arms' share is in their fields' moves.
  const sampled = (xs: number[], ys: number[]) => {
    const prof = pchip(xs, ys);
    const b = new Float64Array(nGrid);
    const db = new Float64Array(nGrid);
    for (let g = 0; g < nGrid; g++) [b[g], db[g]] = prof(g * GRID);
    return { b, db };
  };
  const yJoint = jointLevel(rig);
  const bandOf = (low: number) =>
    sampled(
      [
        low,
        yJoint - GIRDLE_FULL_BELOW_JOINT,
        yJoint + GIRDLE_CAP_ABOVE_JOINT,
        yJoint + GIRDLE_TOP_ABOVE_JOINT,
      ],
      [0, 1, 1, 0],
    );
  const band = bandOf(rig.sites.chest.origin[1] + 0.005);
  /** The share of the girdle's move at x, and its slope along x. */
  let shareDx = 0;
  const lateral = (x: number) => {
    const t = Math.min(Math.max((Math.abs(x) - GIRDLE_FROM) / GIRDLE_SPAN, 0), 1);
    shareDx = (6 * t * (1 - t)) / GIRDLE_SPAN;
    return t * t * (3 - 2 * t);
  };

  // The triangles near each site's plane that its tape is measured on, and the vertices they use.
  type Cand = { tri: number[]; mesh: number[] };
  const cands = {} as Record<string, Cand>;
  const usedMask = meshes.map((m) => new Uint8Array(m.position.length / 3));
  for (const key of [...SITE_KEYS, ...probes.map((p) => p.key), ...ringKeys]) {
    const st = tapeOf(key);
    const [ox, oy, oz] = st.origin;
    const [nx, ny, nz] = st.normal;
    const reach2 = ((st.radius ?? 2) + 0.08) ** 2;
    // Points only move level, so a level plane keeps the triangles it cuts; a tilted one (limbs,
    // neck) can gain those a few centimetres off it.
    const slab = 0.004 + 0.08 * Math.hypot(nx, nz);
    const inClass = new Uint8Array(8);
    for (const c of st.classes) inClass[c] = 1;
    const cand: Cand = { tri: [], mesh: [] };
    meshes.forEach((m, mi) => {
      if (m.passive) return;
      const p = m.position;
      const nv = p.length / 3;
      const dist = new Float32Array(nv);
      const near = new Uint8Array(nv);
      for (let v = 0; v < nv; v++) {
        const dx = p[3 * v] - ox;
        const dy = p[3 * v + 1] - oy;
        const dz = p[3 * v + 2] - oz;
        dist[v] = dx * nx + dy * ny + dz * nz;
        near[v] = inClass[m.cls[v]] && dx * dx + dy * dy + dz * dz < reach2 ? 1 : 0;
      }
      const idx = m.index;
      for (let t = 0; t < idx.length; t += 3) {
        const a = idx[t];
        const b = idx[t + 1];
        const c = idx[t + 2];
        if (!near[a] || !near[b] || !near[c]) continue;
        const lo = Math.min(dist[a], dist[b], dist[c]);
        const hi = Math.max(dist[a], dist[b], dist[c]);
        if (hi < -slab || lo > slab) continue;
        cand.tri.push(a, b, c);
        cand.mesh.push(mi);
        usedMask[mi][a] = usedMask[mi][b] = usedMask[mi][c] = 1;
      }
    });
    cands[key] = cand;
  }
  const used = usedMask.map((mask) => {
    const list: number[] = [];
    mask.forEach((u, v) => {
      if (u) list.push(v);
    });
    return Uint32Array.from(list);
  });
  const moved = meshes.map((m) => new Float64Array(m.position.length));

  // The displacement of one vertex, written to dX and dZ (y never moves).
  let dX = 0;
  let dZ = 0;
  /** The girdle's move now, rest metres toward the midline. */
  let girdle = 0;
  function displace(fields: Record<Chain, Field>, mi: number, v: number) {
    fieldMove(fields, mi, v);
    if (!girdle) return;
    const { cellOf, frac, w } = prep[mi];
    const g = cellOf[v];
    const x = meshes[mi].position[3 * v] + dX;
    const b = band.b[g] + frac[v] * (band.b[g + 1] - band.b[g]);
    dX -= Math.sign(x) * girdle * (1 - w[4 * v] - w[4 * v + 1]) * b * lateral(x);
  }
  function fieldMove(fields: Record<Chain, Field>, mi: number, v: number) {
    const p = meshes[mi].position;
    const { cellOf, frac, w, any } = prep[mi];
    const g = cellOf[v];
    const f = frac[v];
    const x = p[3 * v];
    const z = p[3 * v + 2];
    const T = fields.trunk;
    const sT = T.s[g] + f * (T.s[g + 1] - T.s[g]);
    const dTx = (sT - 1) * (x - (T.cx[g] + f * (T.cx[g + 1] - T.cx[g])));
    const dTz = (sT - 1) * (z - (T.cz[g] + f * (T.cz[g + 1] - T.cz[g])));
    dX = dTx;
    dZ = dTz;
    if (!any[v]) return;
    for (let l = 0; l < 4; l++) {
      const wl = w[4 * v + l];
      if (wl <= 0) continue;
      const F = fields[LIMBS[l]];
      const s = F.s[g] + f * (F.s[g + 1] - F.s[g]);
      const mx = F.mx[g] + f * (F.mx[g + 1] - F.mx[g]);
      const mz = F.mz[g] + f * (F.mz[g + 1] - F.mz[g]);
      dX += wl * (mx + (s - 1) * (x - (F.cx[g] + f * (F.cx[g + 1] - F.cx[g]))) - dTx);
      dZ += wl * (mz + (s - 1) * (z - (F.cz[g] + f * (F.cz[g + 1] - F.cz[g]))) - dTz);
    }
  }

  /** The limbs' moves of the last fields built. */
  const moveOf = {} as Record<Limb, LimbMove>;

  /** Scale profiles from per-site scales: trunk first, then each limb from the trunk at its root. */
  function buildFields(
    s: Record<SiteKey, number>,
    skeleton?: Skeleton,
    /** Each site's target, cm at the rest height (none at rest). */
    goalCm?: Record<SiteKey, number>,
    /** Each forearm probe's lift over its floor, from the fit's measure-and-correct passes. */
    boost?: Record<string, number>,
  ): Record<Chain, Field> {
    const moves = skeleton?.moves;
    const pivot = skeleton?.pivot ?? ownPivot;
    const Y_SHOULDER = (rig.joints.leftArm.y_root + rig.joints.rightArm.y_root) / 2;
    const fields = {} as Record<Chain, Field>;
    const half = (key: SiteKey) => {
      // Half the height the tilted tape plane spans, plus a margin: the scale is flat across it.
      const { normal, rest } = rig.sites[key];
      const r = rest.muscleCm / 100 / (2 * Math.PI);
      return r * Math.sqrt(Math.max(0, 1 - normal[1] * normal[1])) + 0.004;
    };
    const site = (key: SiteKey) => rig.sites[key].origin[1];
    const plateau = (key: SiteKey, xs: number[], ys: number[]) => {
      const hw = half(key);
      xs.push(site(key) - hw, site(key) + hw);
      ys.push(s[key], s[key]);
    };
    // Trunk: hip, waist, chest, then back most of the way to its rest size at the shoulder joints,
    // the neck; the head keeps its rest size. The chest tape takes in soft tissue (pecs, lats); the
    // shoulder girdle above it is bone, as broad on a slim man as the girth allows: holding the
    // chest's scale up there narrowed a 172 cm owner's shoulders to 0.18 of his height (sculpt and
    // adult men: about 0.22). The arms move in with the trunk at their root.
    const tx: number[] = [];
    const ty: number[] = [];
    plateau("hip", tx, ty);
    plateau("waist", tx, ty);
    plateau("chest", tx, ty);
    tx.push(Y_SHOULDER);
    ty.push(1 + SHOULDER_SHARE * (s.chest - 1));
    plateau("neck", tx, ty);
    tx.push(tx[tx.length - 1] + 0.03);
    ty.push(1);
    const trunk = pchip(tx, ty);
    const make = (
      c: Chain,
      prof: (y: number) => [number, number],
      move: (y: number) => [x: number, z: number, dx: number, dz: number],
    ): Field => {
      const f: Field = {
        s: new Float64Array(nGrid),
        ds: new Float64Array(nGrid),
        ...centre[c],
        mx: new Float64Array(nGrid),
        mz: new Float64Array(nGrid),
        dmx: new Float64Array(nGrid),
        dmz: new Float64Array(nGrid),
      };
      for (let g = 0; g < nGrid; g++) {
        [f.s[g], f.ds[g]] = prof(g * GRID);
        [f.mx[g], f.mz[g], f.dmx[g], f.dmz[g]] = move(g * GRID);
      }
      return f;
    };
    fields.trunk = make("trunk", trunk, () => [0, 0, 0, 0]);
    // Front to back, the chest scales about a point most of the way from its centre line to its front,
    // not about the centre: a smaller chest is thinner pecs and a thinner back, its front staying
    // ahead of the belly (scaled about the centre, the owner's belly stood 2.5 cm proud of his
    // chest). Back to the centre line at the waist and the neck.
    if (pivot) {
      const zs: number[] = [];
      const zv: number[] = [];
      for (const key of ["waist", "chest"] as const) plateau(key, zs, zv);
      zv.splice(0, 4, 0, 0, pivot, pivot);
      zs.push(Y_SHOULDER);
      zv.push(pivot);
      plateau("neck", zs, zv);
      zv.splice(-2, 2, 0, 0);
      const shift = pchip(zs, zv);
      const cz = new Float64Array(nGrid);
      const dcz = new Float64Array(nGrid);
      for (let g = 0; g < nGrid; g++) {
        const [v, dv] = shift(g * GRID);
        cz[g] = centre.trunk.cz[g] + v;
        dcz[g] = centre.trunk.dcz[g] + dv;
      }
      fields.trunk.cz = cz;
      fields.trunk.dcz = dcz;
    }
    for (const limb of LIMBS) {
      const j = rig.joints[limb];
      const sRoot = trunk(j.y_root)[0];
      // The trunk's displacement of the joint centre, at a height of the trunk.
      const carry = (y: number): [number, number] => {
        const g = Math.min(Math.round(y / GRID), nGrid - 1);
        const sy = trunk(y)[0];
        return [
          (sy - 1) * (j.root[0] - fields.trunk.cx[g]),
          (sy - 1) * (j.root[1] - fields.trunk.cz[g]),
        ];
      };
      // An arm moves with the shoulder at its joint and with the chest wall from the armpit down, so
      // a chest smaller than the sculpt's brings the arm in to hang beside it (a lean of the upper
      // arm about the shoulder, as a slim man's arms hang closer than a broad-backed one's) and
      // the skin under the arm never tears. A leg moves with the hip as one.
      const yLow = rig.sites.chest.origin[1] - ARMPIT_BELOW_CHEST;
      const isArm = limb.endsWith("Arm");
      const move: LimbMove = moves?.[limb] ?? [
        ...carry(j.y_root),
        ...(isArm ? carry(yLow) : carry(j.y_root)),
      ];
      const toMid = isArm ? -Math.sign(j.root[0]) * girdle : 0;
      const yElbow = isArm ? (j as Joint & { y_elbow: number }).y_elbow : 0;
      const lean = (y: number): [number, number, number, number] => {
        // The girdle's share at this height, and its slope, on top of the arm's own lean.
        const t = Math.min(Math.max((y - yElbow) / (j.y_root - yElbow), 0), 1);
        const whole = toMid * (GIRDLE_ELBOW_SHARE + (1 - GIRDLE_ELBOW_SHARE) * t);
        const tilt = t > 0 && t < 1 ? (toMid * (1 - GIRDLE_ELBOW_SHARE)) / (j.y_root - yElbow) : 0;
        if (!isArm || y >= j.y_root) return [move[0] + whole, move[1], 0, 0];
        if (y <= yLow) return [move[2] + whole, move[3], tilt, 0];
        const u = (y - yLow) / (j.y_root - yLow);
        const w = u * u * (3 - 2 * u);
        const dw = (6 * u * (1 - u)) / (j.y_root - yLow);
        return [
          move[2] + whole + w * (move[0] - move[2]),
          move[3] + w * (move[1] - move[3]),
          dw * (move[0] - move[2]) + tilt,
          dw * (move[1] - move[3]),
        ];
      };
      const sfx = limb.startsWith("left") ? "L" : "";
      const xs: number[] = [];
      const ys: number[] = [];
      const add = (y: number, v: number) => {
        xs.push(y);
        ys.push(v);
      };
      if (limb.endsWith("Arm")) {
        const [arm, fore, wrist] = (["arm", "forearm", "wrist"] as const).map(
          (b) => `${b}${sfx}` as SiteKey,
        );
        // Hand: halfway between the wrist's scale and its rest size (its length never changes).
        add(site(wrist) - half(wrist) - 0.03, (1 + s[wrist]) / 2);
        // Flat across the tape's plane on the hand side only: up the forearm the sculpt thins at
        // once (its wrist, at the styloid tips, is the carpal bulge), and the scale goes from the
        // wrist's to the forearm's, but past the tape's plane never leaves it thinner than the
        // wrist's own tape (see probes; fit() lifts them until they read it).
        add(site(wrist) - half(wrist), s[wrist]);
        add(site(wrist), s[wrist]);
        for (const p of probes) {
          if (p.arm !== sfx || !probeOn(p)) continue;
          const t = (p.y - site(wrist)) / (site(fore) - site(wrist));
          const floor =
            probeRest && goalCm
              ? ((boost?.[p.key] ?? 1) * 1.01 * goalCm[wrist]) / probeRest[p.key]
              : 0;
          add(p.y, Math.max(s[wrist] + t * (s[fore] - s[wrist]), floor));
        }
        plateau(fore, xs, ys);
        plateau(arm, xs, ys);
      } else {
        const [thigh, calf, ankle] = (["thigh", "calf", "ankle"] as const).map(
          (b) => `${b}${sfx}` as SiteKey,
        );
        // Foot: halfway between the ankle's scale and its rest size.
        add(rig.joints[limb as "leftLeg" | "rightLeg"].y_malleolus - 0.01, (1 + s[ankle]) / 2);
        plateau(ankle, xs, ys);
        plateau(calf, xs, ys);
        plateau(thigh, xs, ys);
      }
      add(j.y_root, sRoot);
      // xs ascend: the knots were pushed from the hand or foot up to the root.
      fields[limb] = make(limb, pchip(xs, ys), lean);
      moveOf[limb] = move;
    }
    return fields;
  }

  /** Each site's tape on the displaced candidate triangles (rest units, before the height scale). */
  function measure(
    fields: Record<Chain, Field>,
    s: Record<SiteKey, number>,
    rings: boolean,
    keys: readonly string[] = SITE_KEYS,
    /** Read these fitted meshes (and their height scale) instead of displacing the rest ones. */
    from?: { layers: FitLayer[]; k: number },
  ) {
    const out = {} as Record<string, { m: number; ring: number[] }>;
    meshes.forEach((m, mi) => {
      const p = m.position;
      const q = moved[mi];
      const f = from?.layers[mi].position;
      for (const v of used[mi]) {
        if (f && from) {
          q[3 * v] = f[3 * v] / from.k;
          q[3 * v + 1] = f[3 * v + 1] / from.k;
          q[3 * v + 2] = f[3 * v + 2] / from.k;
          continue;
        }
        displace(fields, mi, v);
        q[3 * v] = p[3 * v] + dX;
        q[3 * v + 1] = p[3 * v + 1];
        q[3 * v + 2] = p[3 * v + 2] + dZ;
      }
    });
    const dist = [0, 0, 0];
    for (const key of keys) {
      const st = tapeOf(key);
      const F = fields[st.chain];
      const gs = Math.min(Math.round(st.origin[1] / GRID), nGrid - 1);
      const ox = st.origin[0] + F.mx[gs];
      const oy = st.origin[1];
      const oz = st.origin[2] + F.mz[gs];
      const [nx, ny, nz] = st.normal;
      // In-plane basis.
      let [ux, uy, uz] = Math.abs(nx) < 0.9 ? [0, nz, -ny] : [-nz, 0, nx];
      const ul = Math.hypot(ux, uy, uz);
      [ux, uy, uz] = [ux / ul, uy / ul, uz / ul];
      const vx = ny * uz - nz * uy;
      const vy = nz * ux - nx * uz;
      const vz = nx * uy - ny * ux;
      const us: number[] = [];
      const vs: number[] = [];
      const reach2 = ((st.radius ?? 2) * Math.max(1, s[key as SiteKey] ?? 1) * 1.2) ** 2;
      const c = cands[key];
      for (let t = 0; t < c.mesh.length; t++) {
        const q = moved[c.mesh[t]];
        for (let e = 0; e < 3; e++) {
          const v = c.tri[3 * t + e];
          dist[e] = (q[3 * v] - ox) * nx + (q[3 * v + 1] - oy) * ny + (q[3 * v + 2] - oz) * nz;
        }
        for (let e = 0; e < 3; e++) {
          const da = dist[e];
          const db = dist[(e + 1) % 3];
          if (da < 0 === db < 0) continue;
          const a = c.tri[3 * t + e];
          const b = c.tri[3 * t + ((e + 1) % 3)];
          const f = da / (da - db);
          const px = q[3 * a] + f * (q[3 * b] - q[3 * a]) - ox;
          const py = q[3 * a + 1] + f * (q[3 * b + 1] - q[3 * a + 1]) - oy;
          const pz = q[3 * a + 2] + f * (q[3 * b + 2] - q[3 * a + 2]) - oz;
          if (px * px + py * py + pz * pz > reach2) continue;
          us.push(px * ux + py * uy + pz * uz);
          vs.push(px * vx + py * vy + pz * vz);
        }
      }
      if (us.length < 3) {
        out[key] = { m: 0, ring: [] };
        continue;
      }
      const h = hull2(us, vs);
      // Hull points lie on the plane: o + u·U + v·V.
      out[key] = {
        m: h.perimeter,
        ring: rings
          ? h.idx.flatMap((i) => [
              ox + us[i] * ux + vs[i] * vx,
              oy + us[i] * uy + vs[i] * vy,
              oz + us[i] * uz + vs[i] * vz,
            ])
          : [],
      };
    }
    return out;
  }

  // At rest: each site's and probe's girth, and the chest's front (the pivot's reach). The fields
  // need them, but scale 1 moves nothing, so the rest fields can be built without.
  let probeRest: Record<string, number> | null = null;
  let ownPivot = 0;
  const restCm = {} as Record<SiteKey, number>;
  const unit = Object.fromEntries(SITE_KEYS.map((k) => [k, 1])) as Record<SiteKey, number>;
  const rest = measure(buildFields(unit), unit, true, [...SITE_KEYS, ...probes.map((p) => p.key)]);
  for (const k of SITE_KEYS) restCm[k] = rest[k].m * 100;
  probeRest = Object.fromEntries(probes.map((p) => [p.key, rest[p.key].m * 100]));
  {
    const ring = rest.chest.ring;
    let front = -Infinity;
    for (let i = 2; i < ring.length; i += 3) front = Math.max(front, ring[i]);
    const g = Math.round(rig.sites.chest.origin[1] / GRID);
    ownPivot = PIVOT_TO_FRONT * (front - centre.trunk.cz[g]);
  }

  function deformAll(fields: Record<Chain, Field>, k: number): FitLayer[] {
    const T = fields.trunk;
    const limbFields = LIMBS.map((l) => fields[l]);
    return meshes.map((m, mi) => {
      const n = m.position.length / 3;
      const p = m.position;
      const { cellOf, frac, w } = prep[mi];
      const position = new Float32Array(3 * n);
      const normal = m.normal ? new Float32Array(3 * n) : null;
      const tangent = m.tangent ? new Float32Array(4 * n) : null;
      for (let v = 0; v < n; v++) {
        const g = cellOf[v];
        const f = frac[v];
        const x = p[3 * v];
        const z = p[3 * v + 2];
        // Each field moves x and z by (s − 1) × the offset from its centre line, plus its own move;
        // its Jacobian is J = [[s, ax, 0], [0, 1, 0], [0, az, s]], leaning with the slopes of s and
        // of the line. A limb's share wl replaces the same share of the trunk's.
        let dx = 0;
        let dz = 0;
        let s = 0;
        let ax = 0;
        let az = 0;
        let dx0 = 0;
        let dz0 = 0;
        let s0 = 0;
        let ax0 = 0;
        let az0 = 0;
        for (let l = -1; l < 4; l++) {
          const wl = l < 0 ? 1 : w[4 * v + l];
          if (wl <= 0) continue;
          const F = l < 0 ? T : limbFields[l];
          const sF = F.s[g] + f * (F.s[g + 1] - F.s[g]);
          const rx = x - (F.cx[g] + f * (F.cx[g + 1] - F.cx[g]));
          const rz = z - (F.cz[g] + f * (F.cz[g + 1] - F.cz[g]));
          const dsF = F.ds[g] + f * (F.ds[g + 1] - F.ds[g]);
          const dxF = F.mx[g] + f * (F.mx[g + 1] - F.mx[g]) + (sF - 1) * rx;
          const dzF = F.mz[g] + f * (F.mz[g + 1] - F.mz[g]) + (sF - 1) * rz;
          const axF =
            (1 - sF) * (F.dcx[g] + f * (F.dcx[g + 1] - F.dcx[g])) +
            dsF * rx +
            F.dmx[g] +
            f * (F.dmx[g + 1] - F.dmx[g]);
          const azF =
            (1 - sF) * (F.dcz[g] + f * (F.dcz[g + 1] - F.dcz[g])) +
            dsF * rz +
            F.dmz[g] +
            f * (F.dmz[g + 1] - F.dmz[g]);
          if (l < 0) {
            dx = dx0 = dxF;
            dz = dz0 = dzF;
            s = s0 = sF;
            ax = ax0 = axF;
            az = az0 = azF;
            continue;
          }
          dx += wl * (dxF - dx0);
          dz += wl * (dzF - dz0);
          s += wl * (sF - s0);
          ax += wl * (axF - ax0);
          az += wl * (azF - az0);
        }
        // The girdle's move on top: x only, its Jacobian K = [[kxx, kxy, 0], [0, 1, 0], [0, 0, 1]].
        let kxx = 1;
        let kxy = 0;
        let mvx = 0;
        const b = girdle ? band.b[g] + f * (band.b[g + 1] - band.b[g]) : 0;
        if (b) {
          const X = x + dx;
          const share = lateral(X);
          const sign = Math.sign(X);
          const t = girdle * (1 - w[4 * v] - w[4 * v + 1]);
          mvx = -sign * t * b * share;
          kxx = 1 - t * b * shareDx;
          kxy = -sign * t * (band.db[g] + f * (band.db[g + 1] - band.db[g])) * share;
        }
        position[3 * v] = k * (x + dx + mvx);
        position[3 * v + 1] = k * p[3 * v + 1];
        position[3 * v + 2] = k * (z + dz);
        if (normal && m.normal) {
          // Normals transform by J^-T, then K^-T.
          const nx = m.normal[3 * v];
          const ny = m.normal[3 * v + 1];
          const nz = m.normal[3 * v + 2];
          const qz = nz / s;
          const qx = nx / s / kxx;
          const qy = ny - (ax * nx + az * nz) / s - kxy * qx;
          const l = Math.sqrt(qx * qx + qy * qy + qz * qz) || 1;
          normal[3 * v] = qx / l;
          normal[3 * v + 1] = qy / l;
          normal[3 * v + 2] = qz / l;
        }
        if (tangent && m.tangent) {
          const tx = m.tangent[4 * v];
          const ty = m.tangent[4 * v + 1];
          const tz = m.tangent[4 * v + 2];
          const jx = s * tx + ax * ty;
          const qx = kxx * jx + kxy * ty;
          const qz = az * ty + s * tz;
          const l = Math.sqrt(qx * qx + ty * ty + qz * qz) || 1;
          tangent[4 * v] = qx / l;
          tangent[4 * v + 1] = ty / l;
          tangent[4 * v + 2] = qz / l;
          tangent[4 * v + 3] = m.tangent[4 * v + 3];
        }
      }
      return { position, normal, tangent };
    });
  }

  function fit(
    heightCm: number,
    targetCm: Record<SiteKey, number>,
    skeleton?: Skeleton,
    shoulderCm?: number | null,
  ): FitResult {
    const k = heightCm / 100 / H;
    const goal = (key: SiteKey) => targetCm[key] / 100 / k; // rest-scale metres
    const clamp = (x: number) => Math.min(S_MAX, Math.max(S_MIN, x));
    const s = Object.fromEntries(
      SITE_KEYS.map((key) => [key, clamp(goal(key) / (restCm[key] / 100))]),
    ) as Record<SiteKey, number>;
    const goalCm = Object.fromEntries(SITE_KEYS.map((key) => [key, goal(key) * 100])) as Record<
      SiteKey,
      number
    >;
    // The forearm's probes: each at least the wrist's tape and a little (a tilted probe plane
    // also cuts the slimmer heights below it, so its floor alone can leave it thin). Between the
    // wrist's plane and the first probe the forearm may dip a little under the tape, as a real one
    // does just above the styloids.
    const active = probes.filter(probeOn);
    const boost = Object.fromEntries(active.map((p) => [p.key, 1]));
    const ringGoal = shoulderCm ? shoulderCm / 100 / k : null; // rest-scale metres
    const keys = [
      ...SITE_KEYS,
      ...active.map((p) => p.key),
      ...(ringGoal === null ? [] : ringKeys),
    ];
    const ringNow = (m: Record<string, { m: number }>) =>
      Math.max(...ringKeys.map((key) => m[key].m));
    girdle = skeleton?.girdle ?? 0;
    let slope = RING_SLOPE;
    let lastRing: [move: number, m: number] | null = null;
    const ringOff = () => {
      if (ringGoal === null) return false;
      const off = ringNow(got) - ringGoal;
      if (Math.abs(off) * k * 100 <= RING_TOLERANCE_CM) return false;
      return off > 0 ? girdle < GIRDLE_IN_MAX : girdle > -GIRDLE_OUT_MAX;
    };
    const thin = (p: (typeof probes)[number]) => {
      const m = got[p.key]?.m ?? 0;
      return m > 0 && m < goal(`wrist${p.arm}`) ? m : 0;
    };
    let fields = buildFields(s, skeleton, goalCm, boost);
    let got = measure(fields, s, false, keys);
    let passes = 1;
    const worst = () => Math.max(...SITE_KEYS.map((key) => Math.abs(got[key].m - goal(key)))) * k;
    while (
      (worst() * 100 > TOLERANCE_CM || active.some(thin) || ringOff()) &&
      passes < MAX_PASSES
    ) {
      if (ringGoal !== null) {
        const m = ringNow(got);
        if (lastRing && Math.abs(girdle - lastRing[0]) > 1e-4)
          slope = Math.min(8, Math.max(2, (lastRing[1] - m) / (girdle - lastRing[0])));
        lastRing = [girdle, m];
        girdle = Math.max(
          -GIRDLE_OUT_MAX,
          Math.min(GIRDLE_IN_MAX, girdle + (m - ringGoal) / slope),
        );
      }
      for (const key of SITE_KEYS)
        if (got[key].m > 0) s[key] = clamp(s[key] * (goal(key) / got[key].m));
      for (const arm of ["", "L"] as const) {
        let lift = 1;
        for (const p of active) {
          const m = p.arm === arm ? thin(p) : 0;
          if (m) lift = Math.max(lift, (PROBE_LIFT * goal(`wrist${p.arm}`)) / m);
        }
        // One lift for the whole forearm: a lift per probe makes the profile ripple.
        for (const p of active) if (p.arm === arm) boost[p.key] *= lift;
      }
      fields = buildFields(s, skeleton, goalCm, boost);
      got = measure(fields, s, false, keys);
      passes++;
    }
    last = { fields, s, pinned: ringGoal !== null };
    const final = measure(
      fields,
      s,
      true,
      ringGoal === null ? SITE_KEYS : [...SITE_KEYS, ...ringKeys],
    );
    const sites = Object.fromEntries(
      SITE_KEYS.map((key) => {
        const st = rig.sites[key];
        const F = fields[st.chain];
        const gs = Math.min(Math.round(st.origin[1] / GRID), nGrid - 1);
        const origin: Vec3 = [
          k * (st.origin[0] + F.mx[gs]),
          k * st.origin[1],
          k * (st.origin[2] + F.mz[gs]),
        ];
        return [
          key,
          {
            origin,
            normal: [...st.normal] as Vec3,
            cm: final[key].m * k * 100,
            targetCm: targetCm[key],
            ring: Float32Array.from(final[key].ring, (x) => x * k),
          },
        ];
      }),
    ) as Record<SiteKey, FitSite>;
    return {
      meshes: deformAll(fields, k),
      sites,
      scale: k,
      skeleton: {
        moves: Object.fromEntries(LIMBS.map((l) => [l, moveOf[l]])) as Record<Limb, LimbMove>,
        pivot: skeleton?.pivot ?? ownPivot,
        girdle,
      },
      iterations: passes,
      maxErrorCm: Math.max(...SITE_KEYS.map((key) => Math.abs(sites[key].cm - targetCm[key]))),
      shoulder: shoulderCm
        ? { cm: ringNow(final) * k * 100, targetCm: shoulderCm, ring: widestRing(final, k) }
        : null,
    };
  }

  /** The shoulder ring's path at the level that reads widest: where the tape would sit. */
  const widestRing = (m: Record<string, { m: number; ring: number[] }>, k: number) => {
    const key = ringKeys.reduce((a, b) => ((m[b]?.m ?? 0) > (m[a]?.m ?? 0) ? b : a));
    return Float32Array.from(m[key]?.ring ?? [], (x) => x * k);
  };

  let last: { fields: Record<Chain, Field>; s: Record<SiteKey, number>; pinned: boolean } | null =
    null;
  /** The last fit's tapes read again on its meshes, after something else moved them (clear()). */
  function reread(r: FitResult) {
    if (!last) return;
    const keys = last.pinned ? [...SITE_KEYS, ...ringKeys] : SITE_KEYS;
    const now = measure(last.fields, last.s, true, keys, { layers: r.meshes, k: r.scale });
    if (r.shoulder) {
      r.shoulder.cm = Math.max(...ringKeys.map((key) => now[key].m)) * r.scale * 100;
      r.shoulder.ring = widestRing(now, r.scale);
    }
    for (const key of SITE_KEYS) {
      r.sites[key].cm = now[key].m * r.scale * 100;
      r.sites[key].ring = Float32Array.from(now[key].ring, (x) => x * r.scale);
    }
    r.maxErrorCm = Math.max(
      ...SITE_KEYS.map((key) => Math.abs(r.sites[key].cm - r.sites[key].targetCm)),
    );
  }

  return { restCm, meshes, fit, reread };
}

/**
 * The whole body: targets from the numbers, the muscles to theirs, then the skin shell to the tape
 * round the same skeleton (the limbs where the muscles put them), so the shell stays round the
 * muscles. The shoulder ring is a tape on the skin, so the skin solves the girdle's move; the muscles
 * then take it, one skeleton for both.
 */
export function fitBody(
  rig: Body3DRig,
  fitters: { muscle: Fitter; skin?: Fitter | null },
  numbers: BodyNumbers,
): {
  targets: Record<SiteKey, SiteTarget>;
  shoulder: ShoulderTarget | null;
  muscle: FitResult;
  skin: FitResult | null;
} {
  const targets = bodyTargets(rig, numbers);
  const shoulder = shoulderTarget(numbers, targets);
  const heightCm = heightOf(numbers);
  const pick = (f: (t: SiteTarget) => number) =>
    Object.fromEntries(SITE_KEYS.map((k) => [k, f(targets[k])])) as Record<SiteKey, number>;
  const fitMuscle = (skeleton?: Skeleton) =>
    fitters.muscle.fit(
      heightCm,
      pick((t) => t.muscleCm),
      skeleton,
    );
  const own = fitMuscle();
  const fitSkin = (shoulderCm?: number) => {
    const fit = fitters.skin?.fit(
      heightCm,
      pick((t) => t.skinCm),
      own.skeleton,
      shoulderCm,
    );
    if (!fit || !fitters.skin) return { muscle: own, skin: null };
    const muscle = fit.shoulder ? fitMuscle(fit.skeleton) : own;
    clear(fit, fitters.skin.meshes, muscle, fitters.muscle.meshes);
    fitters.skin.reread(fit);
    return { muscle, skin: fit };
  };
  let fit = fitSkin(shoulder?.skinCm);
  // The clearing pass adds to the ring where a deltoid presses on the shell: once more, aiming under.
  const off = shoulder && fit.skin?.shoulder ? fit.skin.shoulder.cm - shoulder.skinCm : 0;
  if (shoulder && off > CLEAR_RING_CM) fit = fitSkin(shoulder.skinCm - off);
  if (shoulder && fit.skin?.shoulder) fit.skin.shoulder.targetCm = shoulder.skinCm;
  return { targets, shoulder, ...fit };
}

const CLEAR_M = 0.002; // the muscles lie at least this far inside the shell, with room for the smoothing
const CLEAR_CELL = 0.01; // m: the hash's cell, and the farthest a muscle point's skin may be
const CLEAR_MAX = 0.006; // m: the deepest poke-through cleared
const CLEAR_SLOPE = 0.3; // how fast a push dies away round it, m per m
const CLEAR_EDGE = 0.1; // the most a push may stretch an edge, per round
const CLEAR_SMOOTH = 6; // passes averaging the pushes with the neighbours'
const CLEAR_ROUNDS = 2;

/** clearOnce until nothing pokes through: each round's smoothing takes a little off the peaks. */
function clear(
  skin: FitResult,
  rest: readonly FitMesh[],
  muscle: FitResult,
  muscleRest: readonly FitMesh[],
) {
  for (let round = 0; round < CLEAR_ROUNDS; round++)
    if (!clearOnce(skin, rest, muscle, muscleRest)) return;
}

/**
 * The shell pushed out along its normals wherever a fitted muscle comes within CLEAR_M of it or
 * through it, as the pipeline clears the rest shell (build_skin.py clear_sculpt): the skin's own
 * fields and the arm's differ round the shoulder, so a rear deltoid could end up a few
 * millimetres outside. Each muscle point is held against its nearest skin point of its own
 * segment (across a gap, another segment's muscles lie outside a skin, as they should); the push
 * spreads to the neighbours as a gentle slope (never lessened), so the shell bulges, never
 * dimples or steps. fitBody reads the tapes again after it.
 */
function clearOnce(
  skin: FitResult,
  rest: readonly FitMesh[],
  muscle: FitResult,
  muscleRest: readonly FitMesh[],
): boolean {
  // The skin's points, bucketed in a grid (a counting sort: no per-point allocation).
  const all = skin.meshes.map((m) => m.position);
  const total = all.reduce((n, p) => n + p.length / 3, 0);
  const xyz = new Float32Array(3 * total);
  const nrm = new Float32Array(3 * total);
  const own = new Uint8Array(total);
  const base: number[] = [];
  {
    let o = 0;
    skin.meshes.forEach((m, mi) => {
      base.push(o);
      xyz.set(m.position, 3 * o);
      if (m.normal) nrm.set(m.normal, 3 * o);
      own.set(rest[mi].cls, o);
      o += m.position.length / 3;
    });
  }
  const lo = [0, 1, 2].map((k) => {
    let v = Infinity;
    for (let i = k; i < xyz.length; i += 3) v = Math.min(v, xyz[i]);
    return v - CLEAR_CELL;
  });
  const dims = [0, 1, 2].map((k) => {
    let v = -Infinity;
    for (let i = k; i < xyz.length; i += 3) v = Math.max(v, xyz[i]);
    return Math.ceil((v + CLEAR_CELL - lo[k]) / CLEAR_CELL) + 1;
  });
  const cellOf = (x: number, y: number, z: number) => {
    const i = Math.floor((x - lo[0]) / CLEAR_CELL);
    const j = Math.floor((y - lo[1]) / CLEAR_CELL);
    const k = Math.floor((z - lo[2]) / CLEAR_CELL);
    return i < 0 || j < 0 || k < 0 || i >= dims[0] || j >= dims[1] || k >= dims[2]
      ? -1
      : (i * dims[1] + j) * dims[2] + k;
  };
  const start = new Uint32Array(dims[0] * dims[1] * dims[2] + 1);
  const cells = new Int32Array(total);
  for (let v = 0; v < total; v++) {
    cells[v] = cellOf(xyz[3 * v], xyz[3 * v + 1], xyz[3 * v + 2]);
    if (cells[v] >= 0) start[cells[v] + 1]++;
  }
  for (let c = 1; c < start.length; c++) start[c] += start[c - 1];
  const fill = start.slice(0, -1);
  const order = new Uint32Array(total);
  for (let v = 0; v < total; v++) if (cells[v] >= 0) order[fill[cells[v]]++] = v;

  // Each muscle point against its nearest skin point of its segment: how far out that one must go.
  const push = new Float32Array(total);
  let any = false;
  muscle.meshes.forEach((m, mi) => {
    if (muscleRest[mi].passive) return;
    const p = m.position;
    const cls = muscleRest[mi].cls;
    for (let v = 0; v < p.length / 3; v++) {
      const [x, y, z] = [p[3 * v], p[3 * v + 1], p[3 * v + 2]];
      let best = -1;
      let bd = CLEAR_CELL * CLEAR_CELL;
      for (let di = -1; di <= 1; di++)
        for (let dj = -1; dj <= 1; dj++)
          for (let dk = -1; dk <= 1; dk++) {
            const c = cellOf(x + di * CLEAR_CELL, y + dj * CLEAR_CELL, z + dk * CLEAR_CELL);
            if (c < 0) continue;
            for (let o = start[c]; o < start[c + 1]; o++) {
              const w = order[o];
              if (own[w] !== cls[v]) continue;
              const d =
                (xyz[3 * w] - x) ** 2 + (xyz[3 * w + 1] - y) ** 2 + (xyz[3 * w + 2] - z) ** 2;
              if (d < bd) [bd, best] = [d, w];
            }
          }
      if (best < 0) continue; // over a centimetre from its skin: well inside
      const along =
        (x - xyz[3 * best]) * nrm[3 * best] +
        (y - xyz[3 * best + 1]) * nrm[3 * best + 1] +
        (z - xyz[3 * best + 2]) * nrm[3 * best + 2] +
        CLEAR_M;
      // Deeper than CLEAR_MAX is a fold of the skin (an armpit, between the thighs) the nearest
      // point sits across, not a muscle through it.
      if (along > push[best] && along < CLEAR_MAX) {
        push[best] = along;
        any = true;
      }
    }
  });
  if (!any) return false;

  const rings = Object.values(skin.sites).map((st) => st.ring);
  skin.meshes.forEach((layer, mi) => {
    const p = layer.position;
    const n = layer.normal;
    if (!n) return;
    const nv = p.length / 3;
    const mine = push.subarray(base[mi], base[mi] + nv);
    // Spread to the neighbours down a slope of CLEAR_SLOPE (a cone round each need), never
    // less than a vertex's own need: a centimetre's push reaches about 3 cm round.
    const index = rest[mi].index;
    for (let pass = 0, moved = true; pass < 40 && moved; pass++) {
      moved = false;
      for (let t = 0; t < index.length; t += 3)
        for (let e = 0; e < 3; e++) {
          const a = index[t + e];
          const b = index[t + ((e + 1) % 3)];
          const l = Math.hypot(
            p[3 * a] - p[3 * b],
            p[3 * a + 1] - p[3 * b + 1],
            p[3 * a + 2] - p[3 * b + 2],
          );
          const fall = CLEAR_SLOPE * l;
          if (mine[b] - fall > mine[a]) {
            mine[a] = mine[b] - fall;
            moved = true;
          } else if (mine[a] - fall > mine[b]) {
            mine[b] = mine[a] - fall;
            moved = true;
          }
        }
    }
    // The pushes along each vertex's normal, then averaged with the neighbours': where the shell
    // creases, neighbouring normals part, and pushed alone they would open the crease.
    let d = new Float32Array(3 * nv);
    for (let v = 0; v < nv; v++) {
      if (!mine[v]) continue;
      // Nothing moves within 2 cm of a tape's ring, all of it from 4 cm: the tapes read as fitted.
      let near = Infinity;
      for (const ring of rings)
        for (let i = 0; i < ring.length; i += 3)
          near = Math.min(
            near,
            (ring[i] - p[3 * v]) ** 2 +
              (ring[i + 1] - p[3 * v + 1]) ** 2 +
              (ring[i + 2] - p[3 * v + 2]) ** 2,
          );
      const t = Math.min(Math.max((Math.sqrt(near) - 0.02) / 0.02, 0), 1);
      const f = mine[v] * t * t * (3 - 2 * t);
      for (let k = 0; k < 3; k++) d[3 * v + k] = f * n[3 * v + k];
    }
    for (let pass = 0; pass < CLEAR_SMOOTH; pass++) {
      const sum = new Float32Array(3 * nv);
      const cnt = new Uint16Array(nv);
      for (let t = 0; t < index.length; t += 3)
        for (let e = 0; e < 3; e++) {
          const a = index[t + e];
          const b = index[t + ((e + 1) % 3)];
          for (let k = 0; k < 3; k++) {
            sum[3 * a + k] += d[3 * b + k];
            sum[3 * b + k] += d[3 * a + k];
          }
          cnt[a]++;
          cnt[b]++;
        }
      const next = new Float32Array(3 * nv);
      for (let v = 0; v < nv; v++)
        for (let k = 0; k < 3; k++)
          next[3 * v + k] = cnt[v]
            ? 0.5 * d[3 * v + k] + (0.5 * sum[3 * v + k]) / cnt[v]
            : d[3 * v + k];
      d = next;
    }
    // No edge's two ends pushed apart by more than CLEAR_EDGE of its length: the tiny edges of
    // a crease would fold.
    for (let pass = 0; pass < 20; pass++) {
      let changed = false;
      for (let t = 0; t < index.length; t += 3)
        for (let e = 0; e < 3; e++) {
          const a = index[t + e];
          const b = index[t + ((e + 1) % 3)];
          const l = Math.hypot(
            p[3 * a] - p[3 * b],
            p[3 * a + 1] - p[3 * b + 1],
            p[3 * a + 2] - p[3 * b + 2],
          );
          const dx = d[3 * a] - d[3 * b];
          const dy = d[3 * a + 1] - d[3 * b + 1];
          const dz = d[3 * a + 2] - d[3 * b + 2];
          const gap = Math.hypot(dx, dy, dz);
          if (gap <= CLEAR_EDGE * l + 1e-7) continue;
          const f = (0.5 * (gap - CLEAR_EDGE * l)) / gap;
          d[3 * a] -= f * dx;
          d[3 * a + 1] -= f * dy;
          d[3 * a + 2] -= f * dz;
          d[3 * b] += f * dx;
          d[3 * b + 1] += f * dy;
          d[3 * b + 2] += f * dz;
          changed = true;
        }
      if (!changed) break;
    }
    for (let i = 0; i < d.length; i++) p[i] += d[i];
  });
  return true;
}

/** The segment of each _part segment code (5: head and neck, null). The fit class is the code, 5 → 0. */
export const SEGMENT_CODES = ["trunk", ...LIMBS, null] as const;
