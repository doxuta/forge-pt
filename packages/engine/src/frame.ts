import type { Sex } from "./energy.ts";

// Frame and ceiling formulas (body-analysis addendum §4). Pure numbers: no labels, no I/O.

export type FrameSize = "small" | "medium" | "large";

/** Constants of §2.1; each one cited on the body.frame / body.potential cards. */
export const FRAME = {
  // r = height/wrist. large below lo, medium lo..hi (inclusive), small above hi. Grant 1980.
  grant: { male: [9.6, 10.4], female: [10.1, 11.0] },
  // MedlinePlus 17182, inch edges converted at 2.54: [minHeightCm, maxHeightCm, smallBelowCm, largeAboveCm].
  chart: {
    male: [[165, Infinity, 16.51, 19.05]],
    female: [
      [0, 157.48, 13.97, 14.61],
      [157.48, 165.1, 15.24, 15.88],
      [165.1, Infinity, 15.88, 16.51],
    ],
  },
  // ANSUR II men, Forge's own OLS: ankle = a + w*wrist + h*height, residual SD.
  ankleFromWrist: { a: 2.2526, wrist: 1.0764, height: 0.0099, sdCm: 1.07 },
  remeasureCm: 0.5, // a new wrist/ankle reading this far from the median asks for a re-measure
} as const;

const INCH = 2.54;
const LB_KG = 0.45359237;
const round2 = (x: number) => Math.round(Number((x * 100).toPrecision(12))) / 100;

export function frameSize(x: { sex: Sex; heightCm: number; wristCm: number }): {
  ratio: number; // rounded to 2 decimals
  grant: FrameSize;
  chart: FrameSize | null; // null: no MedlinePlus band (men 165 cm and under)
  /** The label shown: only when both agree, else null ("khó xếp"). */
  agreed: FrameSize | null;
} {
  const ratio = round2(x.heightCm / x.wristCm);
  const [lo, hi] = FRAME.grant[x.sex];
  const grant: FrameSize = ratio > hi ? "small" : ratio >= lo ? "medium" : "large";
  // Heights fall in (min, max]; a man's wrist under the lowest band still reads small.
  const row = FRAME.chart[x.sex].find(([min, max]) => x.heightCm > min && x.heightCm <= max);
  const chart: FrameSize | null = !row
    ? null
    : x.wristCm < row[2]
      ? "small"
      : x.wristCm > row[3]
        ? "large"
        : "medium";
  return { ratio, grant, chart, agreed: chart === grant ? grant : null };
}

/** Butt's sites. Forearm is computed for completeness but never shown (protocol mismatch, §2.6). */
export type ButtSite = "arm" | "forearm" | "neck" | "chest" | "thigh" | "calf";

/** Max lean girths in cm. Sites that need the ankle are null without one. */
export function buttMaxGirths(x: {
  heightCm: number;
  wristCm: number;
  ankleCm: number | null;
}): Record<ButtSite, number | null> {
  // Butt's equations have no constant term, so inches in and out equal cm in and out.
  const { heightCm: H, wristCm: W, ankleCm: A } = x;
  return {
    arm: 1.2033 * W + 0.1236 * H,
    forearm: 0.9626 * W + 0.0989 * H,
    neck: 1.1424 * W + 0.1236 * H,
    chest: A === null ? null : 1.6817 * W + 1.3759 * A + 0.3314 * H,
    thigh: A === null ? null : 1.3868 * A + 0.1805 * H,
    calf: A === null ? null : 0.9298 * A + 0.121 * H,
  };
}

/** Butt's max lean body mass in kg at body fat `pbf` (inch maths inside, lb→kg 0.45359237). */
export function buttMaxLeanKg(x: {
  heightCm: number;
  wristCm: number;
  ankleCm: number;
  pbf: number;
}): number {
  const [H, W, A] = [x.heightCm / INCH, x.wristCm / INCH, x.ankleCm / INCH];
  const lb = H ** 1.5 * (Math.sqrt(W) / 22.667 + Math.sqrt(A) / 17.0104) * (x.pbf / 224 + 1);
  return lb * LB_KG;
}

/** ANSUR-based ankle estimate with its ±2 SD range, for display only (never ranked). */
export function ankleEstimate(
  heightCm: number,
  wristCm: number,
): { cm: number; low: number; high: number } {
  const k = FRAME.ankleFromWrist;
  const cm = k.a + k.wrist * wristCm + k.height * heightCm;
  return { cm, low: cm - 2 * k.sdCm, high: cm + 2 * k.sdCm };
}

export const LAG = {
  offsets: { arm: -6.6, neck: 5.3, chest: -1.3, calf: 2.3 }, // ANSUR II men, Forge analysis
  behind: -6,
  possible: -3,
  ahead: 6,
  minSites: 3,
  pairP95: 3.5, // arm% − chest% above this: chest behind
  pairP5: -13.4, // below this: arm behind
  // Shoulder ÷ chest, ANSUR II men with waist/height < 0.45 (n = 336), Forge analysis. ANSUR takes
  // the chest at another breath phase than Forge's tape, so here the ratio reads a little high and
  // the rule errs toward not firing.
  shoulderMedian: 1.186,
  shoulderP10: 1.138, // at or below: side delts possibly behind
  shoulderP5: 1.124, // at or below: side delts clearly behind
  equalPts: 5,
} as const;
export type LagSite = keyof typeof LAG.offsets; // "arm" | "neck" | "chest" | "calf"
export const LAG_SITES = Object.keys(LAG.offsets) as LagSite[];

/**
 * gap_i = (pct_i − mean of the given sites' pct) − offset_i, for ≥ LAG.minSites sites; with
 * exactly {arm, chest}, the pairwise d = pct_arm − pct_chest instead. Pure numbers, no labels.
 */
export function lagGaps(
  pct: Partial<Record<LagSite, number>>,
): { kind: "sites"; gap: Partial<Record<LagSite, number>> } | { kind: "pair"; d: number } | null {
  const sites = LAG_SITES.filter((s) => pct[s] !== undefined);
  const { arm, chest } = pct;
  if (sites.length >= LAG.minSites) {
    const mean = sites.reduce((sum, s) => sum + (pct[s] ?? 0), 0) / sites.length;
    const gap: Partial<Record<LagSite, number>> = {};
    for (const s of sites) gap[s] = (pct[s] ?? 0) - mean - LAG.offsets[s];
    return { kind: "sites", gap };
  }
  if (sites.length === 2 && arm !== undefined && chest !== undefined)
    return { kind: "pair", d: arm - chest };
  return null;
}
