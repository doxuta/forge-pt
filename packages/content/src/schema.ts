import type { BlockRole, CoreType, Exercise, MovementPattern, Muscle } from "@forge/engine";
import { z } from "zod";
import { FULL_GYM } from "./equipment.ts";

// Record<Union, true> makes the compiler reject a missing or extra key, so the enums stay in sync
// with the engine's unions. Type-only engine imports keep the import script runnable in plain Node.
const MUSCLES: Record<Muscle, true> = {
  chest: true,
  lats: true,
  upper_back: true,
  front_delts: true,
  side_delts: true,
  rear_delts: true,
  biceps: true,
  triceps: true,
  forearms: true,
  quads: true,
  hamstrings: true,
  glutes: true,
  adductors: true,
  calves: true,
  abs: true,
  lower_back: true,
};
const PATTERNS: Record<MovementPattern, true> = {
  squat: true,
  hinge: true,
  lunge: true,
  horizontal_push: true,
  vertical_push: true,
  horizontal_pull: true,
  vertical_pull: true,
  isolation: true,
  core: true,
  plyometric: true,
};
const CORE_TYPES: Record<CoreType, true> = {
  spinal_flexion: true,
  hip_flexion: true,
  anti_extension: true,
  anti_rotation: true,
  rotation: true,
  anti_lateral_flexion: true,
  loaded_carry: true,
};
const BLOCK_ROLES: Record<BlockRole, true> = { jump: true, prep: true, push: true, throw: true };

const muscle = z.enum(Object.keys(MUSCLES) as [Muscle, ...Muscle[]]);
const reps = z.number().int().positive();

// Engine Exercise plus content-only metadata. `upstreamId` is the free-exercise-db id used to link
// photos (absent for hand-written entries).
export type ContentExercise = Exercise & { upstreamId?: string };

export const exerciseSchema: z.ZodType<ContentExercise> = z
  .strictObject({
    id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
    nameVi: z.string().min(1),
    nameEn: z.string().min(1),
    upstreamId: z.string().min(1).optional(),
    pattern: z.enum(Object.keys(PATTERNS) as [MovementPattern, ...MovementPattern[]]),
    primary: z.array(muscle).min(1),
    secondary: z.array(muscle),
    equipment: z.array(z.string().refine((q) => FULL_GYM.has(q), "unknown equipment id")).min(1),
    riskClass: z.enum(["A", "B", "C"]),
    repRange: z.tuple([reps, reps]).refine(([lo, hi]) => lo <= hi, "repRange is reversed"),
    incrementKg: z.number().positive(),
    loadType: z.enum(["external", "bodyweight"]),
    e1rmEligible: z.boolean(),
    unilateral: z.boolean(),
    longLengthBias: z.boolean(),
    skill: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    defaultRank: z.number().int().positive(),
    coreType: z.enum(Object.keys(CORE_TYPES) as [CoreType, ...CoreType[]]).optional(),
    blockRole: z.enum(Object.keys(BLOCK_ROLES) as [BlockRole, ...BlockRole[]]).optional(),
    measure: z.literal("seconds").optional(),
    cuesVi: z.array(z.string().min(1)).min(2).max(5),
    reviewed: z.boolean(),
  })
  .refine((e) => e.pattern !== "plyometric" || e.loadType === "bodyweight", {
    message: "plyometrics carry no external load",
  })
  .refine((e) => e.coreType === undefined || e.pattern === "core", {
    message: "only core lifts have a coreType",
  })
  .refine((e) => (e.blockRole !== undefined) === (e.pattern === "plyometric"), {
    message: "every plyometric has a blockRole, and nothing else does",
  });
