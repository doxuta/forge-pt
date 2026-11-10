import { ENERGY } from "./constants.ts";
import { bmiBand, type Sex } from "./energy.ts";
import type { Site } from "./girth.ts";

// What each tape site and the body weight are held against, for display: "under the standard,
// in it, above it". Nothing here advises or warns (the owner's ruling of 2026-11-04: a metric is
// judged against its own range, and where it sits inside it is shown, not nagged about).

/**
 * The girth of lean men (waist under half the height) as a straight line in height and a frame
 * bone, with the quarter points of what the line leaves over: `b` is [constant, per cm of height,
 * per cm of the bone], `low` and `high` the 25th and 75th percentile of the residual in cm. A
 * man's standard range is the middle half of lean men of his height and frame.
 *
 * Forge's own analysis of public data (tools/standards/girth_standards.py):
 * - ANSUR II men (US Army 2012, Gordon 2014, NATICK/TR-15/007), 1,259 with waist/height < 0.5:
 *   upper-body sites on the wrist, lower-body sites on the ankle, as Butt's ceilings split them.
 * - The thigh from NHANES 1999-2006 men aged 18-45 (1,846 with waist/height < 0.5), on height
 *   alone: ANSUR tapes the thigh at the buttock fold and above the knee, never at mid-thigh as
 *   Forge and NHANES do, and NHANES has no frame bone.
 * - No forearm: ANSUR's is flexed with a fist, Forge's hangs with an open hand.
 * The quarter points as the edges of "the standard" are a Forge choice. ANSUR takes the chest at
 * the top of a quiet breath in, Forge after a breath out, so a chest near the lower edge may read
 * under it by about a centimetre too soon.
 * ponytail: men only, like Butt's ceilings (frame.ts). ANSUR II and NHANES both have women; run
 * the script on them when a woman uses the app.
 */
export const GIRTH_STANDARD = {
  neck: { frame: "wrist", b: [18.0478, 0.0156, 0.9887], low: -1.04, high: 1.0 },
  shoulder: { frame: "wrist", b: [31.4389, 0.1964, 2.7619], low: -2.77, high: 2.84 },
  chest: { frame: "wrist", b: [20.6638, 0.1672, 2.7604], low: -3.12, high: 3.09 },
  arm: { frame: "wrist", b: [4.681, -0.0101, 1.7682], low: -1.76, high: 1.7 },
  hip: { frame: "ankle", b: [9.0296, 0.2574, 1.8301], low: -2.52, high: 2.52 },
  calf: { frame: "ankle", b: [5.5171, -0.0013, 1.4331], low: -0.94, high: 0.94 },
  thigh: { frame: null, b: [12.5338, 0.2139, 0], low: -2.77, high: 2.74 },
} as const;
export type SizeSite = keyof typeof GIRTH_STANDARD;

/** Under the standard, in it, above it. */
export type Grade = "below" | "within" | "above";

export interface SiteStandard {
  /**
   * "size": a muscle site against lean men of the same height and frame (more is the good side).
   * "limit": the waist against half the height (ENERGY.leanWhtr); `lowCm` is null, and under the
   * limit is the good side.
   */
  kind: "size" | "limit";
  lowCm: number | null;
  highCm: number;
}

export interface StandardBody {
  sex: Sex;
  heightCm: number;
  wristCm: number | null;
  ankleCm: number | null;
}

const round1 = (x: number) => Math.round(Number((x * 10).toPrecision(12))) / 10;
const ceil1 = (x: number) => Math.ceil(Number((x * 10).toPrecision(12))) / 10;
/** Where bmiBand's "over" starts (Vietnam MoH 2022). */
const BMI_OVER = 23;

/**
 * The standard a site is held against, in 0.1 cm as the tape reads; null when there is none: the
 * forearm, the wrist and the ankle (bones: frameSize reads them), a woman's sizes, or the frame
 * bone the site needs not measured yet.
 */
export function siteStandard(site: Site, body: StandardBody): SiteStandard | null {
  if (site === "waist")
    // The largest tenth still under the limit: waist/height < leanWhtr.
    return {
      kind: "limit",
      lowCm: null,
      highCm: round1(ceil1(ENERGY.leanWhtr * body.heightCm) - 0.1),
    };
  if (body.sex !== "male" || !(site in GIRTH_STANDARD)) return null;
  const s = GIRTH_STANDARD[site as SizeSite];
  const bone = s.frame === "wrist" ? body.wristCm : s.frame === "ankle" ? body.ankleCm : 0;
  if (bone === null) return null;
  const mid = s.b[0] + s.b[1] * body.heightCm + s.b[2] * bone;
  return { kind: "size", lowCm: round1(mid + s.low), highCm: round1(mid + s.high) };
}

/** Where a reading sits: the range's own ends are in it. */
export const gradeSite = (std: SiteStandard, cm: number): Grade =>
  cm > std.highCm ? "above" : std.lowCm !== null && cm < std.lowCm ? "below" : "within";

/**
 * The weights of the Ministry of Health's normal BMI (18.5 up to 23, Vietnam MoH 2022) at a
 * height, in 0.1 kg, and where a weight sits by the BMI the app shows (bmiBand), so this agrees
 * with every other screen. Forge's "low" band (18.5-20) is inside the standard.
 */
export function weightStandard(
  heightCm: number,
  weightKg: number | null,
): { lowKg: number; highKg: number; grade: Grade | null } {
  const m2 = (heightCm / 100) ** 2;
  const band = weightKg === null ? null : bmiBand(weightKg / m2);
  return {
    lowKg: ceil1(ENERGY.underweightBmi * m2),
    highKg: round1(ceil1(BMI_OVER * m2) - 0.1),
    grade:
      band === null
        ? null
        : band === "under"
          ? "below"
          : band === "over" || band === "obese"
            ? "above"
            : "within",
  };
}
