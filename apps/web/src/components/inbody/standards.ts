import {
  type Grade,
  gradeSite,
  type Muscle,
  SITES,
  type Site,
  type SiteStandard,
  type StandardBody,
  siteStandard,
} from "@forge/engine";

/**
 * Each tape site against its standard (engine standards.ts), for the 3D body's rings and the
 * "Chuẩn số đo" card: display only, nothing here advises.
 */

export interface SiteGrade {
  site: Site;
  /** The latest tape reading; null when the site was never measured. */
  cm: number | null;
  /** Null when the site has no standard (forearm, wrist, ankle), or its frame bone is not measured. */
  std: SiteStandard | null;
  grade: Grade | null;
}

/** Every site in display order, graded where it has both a reading and a standard. */
export function siteGrades(
  body: Pick<StandardBody, "sex" | "heightCm">,
  girths: Partial<Record<Site, number>>,
): SiteGrade[] {
  const frame = { ...body, wristCm: girths.wrist ?? null, ankleCm: girths.ankle ?? null };
  return SITES.map((site) => {
    const std = Number.isFinite(body.heightCm) ? siteStandard(site, frame) : null;
    const cm = girths[site] ?? null;
    return { site, cm, std, grade: std && cm !== null ? gradeSite(std, cm) : null };
  });
}

/** What a grade is held against: a muscle site's size, the waist's limit, or the body weight. */
export type GradeKind = SiteStandard["kind"] | "weight";

/**
 * A grade's word, and its colour as literal classes (so Tailwind finds them) and the token behind
 * them. A size above its standard is "Tốt" only while the waist is inside its limit (`fatHigh`
 * false): fat makes a girth bigger too.
 */
export function gradeLook(
  kind: GradeKind,
  grade: Grade,
  fatHigh = false,
): { word: string; dot: string; token: string } {
  if (grade === "below")
    return { word: "Dưới chuẩn", dot: "bg-zone-low", token: "--color-zone-low" };
  if (grade === "within")
    return {
      word: kind === "size" ? "Vừa" : kind === "limit" ? "Tốt" : "Trong chuẩn",
      dot: "bg-zone-ok",
      token: "--color-zone-ok",
    };
  if (kind === "size" && !fatHigh) return { word: "Tốt", dot: "bg-body", token: "--color-body" };
  return {
    word: kind === "limit" ? "Vượt ngưỡng" : "Trên chuẩn",
    dot: kind === "size" ? "bg-tile-gray" : "bg-zone-watch",
    token: kind === "size" ? "--color-tile-gray" : "--color-zone-watch",
  };
}

/** Whether the waist is over its limit: then a big girth is not read as muscle. */
export const fatHighOf = (grades: readonly SiteGrade[]): boolean =>
  grades.some((g) => g.site === "waist" && g.grade === "above");

/**
 * The muscle groups that fill a tape site, for "what the plan does about a site under its
 * standard": the chest tape goes round the lats too, the shoulder tape over the side delts. The
 * neck has no lifts of its own. A Forge choice, wider than the engine's lag rule (focus.ts), which
 * decides priorities and is not read from here.
 */
export const SITE_MUSCLES: Partial<Record<Site, readonly Muscle[]>> = {
  chest: ["chest", "lats"],
  shoulder: ["side_delts"],
  arm: ["biceps", "triceps"],
  hip: ["glutes"],
  thigh: ["quads", "hamstrings"],
  calf: ["calves"],
};
