import { z } from "zod";
import type { Muscle } from "./domain.ts";

/**
 * InBody (bioimpedance) scans: the figures printed on an InBody result sheet, read from a photo
 * by the AI and confirmed by the owner, or typed in. Segmental "pct" is the sheet's own percentage:
 * lean mass against the ideal for the height (the device marks 90–110 % normal), fat mass against
 * the normal amount. Everything but weight, skeletal muscle mass and percent body fat may be
 * missing (an older scan read from the sheet's history strip has only those three).
 */
export const INBODY_SEGMENTS = ["rightArm", "leftArm", "trunk", "rightLeg", "leftLeg"] as const;
export type InBodySegment = (typeof INBODY_SEGMENTS)[number];

const kg = z.number().min(0).max(400);
const segmentReading = z.object({
  kg: z.number().min(0).max(100),
  pct: z.number().min(0).max(1000),
});
const segments = z.object({
  rightArm: segmentReading,
  leftArm: segmentReading,
  trunk: segmentReading,
  rightLeg: segmentReading,
  leftLeg: segmentReading,
});

export const inbodyDraftSchema = z.object({
  /** When the scan was taken (the sheet's test date and time), ISO 8601. */
  measuredAt: z.string().datetime({ offset: true }),
  /** The device model printed on the sheet ("InBody270"), when known. */
  device: z.string().max(40).nullable(),
  weightKg: z.number().min(20).max(400),
  /** Skeletal muscle mass. */
  smmKg: kg,
  /** Percent body fat. */
  pbf: z.number().min(1).max(80),
  bodyFatKg: kg.nullable(),
  totalBodyWaterL: z.number().min(0).max(200).nullable(),
  proteinKg: kg.nullable(),
  mineralKg: kg.nullable(),
  fatFreeKg: kg.nullable(),
  bmrKcal: z.number().int().min(500).max(5000).nullable(),
  visceralLevel: z.number().min(1).max(30).nullable(),
  waistHip: z.number().min(0.5).max(1.5).nullable(),
  /** The InBody score out of 100 (can exceed 100 for very muscular people). */
  score: z.number().min(0).max(150).nullable(),
  /** Skeletal muscle index, kg/m². */
  smi: z.number().min(0).max(30).nullable(),
  lean: segments.nullable(),
  fat: segments.nullable(),
});
export type InBodyDraft = z.infer<typeof inbodyDraftSchema>;
export type InBodyScan = InBodyDraft & { id: string };

/** What POST /api/inbody/extract returns: the sheet read into a draft, for the owner to check. */
export interface InBodyExtract {
  draft: InBodyDraft;
  /** Older scans from the sheet's history strip (weight, SMM and PBF only), oldest first. */
  history: Array<Pick<InBodyDraft, "measuredAt" | "weightKg" | "smmKg" | "pbf">>;
  /** Field names the reader could not find or was unsure of, to check first. */
  unsure: string[];
}

/** One line of the InBody reading: a finding in plain words and what to do about it. */
export interface InBodyAdviceLine {
  area: "balance" | "muscle" | "fat" | "visceral" | "trend" | "water" | "target";
  tone: "good" | "watch" | "act";
  titleVi: string;
  titleEn: string;
  bodyVi: string;
  bodyEn: string;
}

/** The reading of the latest scan (and the change since an earlier one) with training focus. */
export interface InBodyAdvice {
  headlineVi: string;
  headlineEn: string;
  lines: InBodyAdviceLine[];
  /** Muscles to give extra weekly sets, most important first; empty when balanced. */
  focus: Muscle[];
}
