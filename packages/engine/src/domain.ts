export type Goal = "gain" | "lose" | "recomp";
export type Level = "novice" | "intermediate" | "advanced";
export type RiskClass = "A" | "B" | "C";
export type TemplateKey = "fb2" | "fb3" | "ul4" | "ulppl5";

export type MovementPattern =
  | "squat"
  | "hinge"
  | "lunge"
  | "horizontal_push"
  | "vertical_push"
  | "horizontal_pull"
  | "vertical_pull"
  | "isolation"
  | "core"
  | "plyometric";

export type Muscle =
  | "chest"
  | "lats"
  | "upper_back"
  | "front_delts"
  | "side_delts"
  | "rear_delts"
  | "biceps"
  | "triceps"
  | "forearms"
  | "quads"
  | "hamstrings"
  | "glutes"
  | "adductors"
  | "calves"
  | "abs"
  | "lower_back";

export const MAJOR_MUSCLES = [
  "chest",
  "lats",
  "upper_back",
  "quads",
  "hamstrings",
  "glutes",
  "side_delts",
] as const;
export const MINOR_MUSCLES = ["biceps", "triceps", "rear_delts", "calves", "abs"] as const;

/** The joints the pain question names ("Đau ở đâu?"). */
export const JOINTS = ["shoulder", "elbow", "wrist", "lower_back", "knee", "hip", "ankle"] as const;
export type Joint = (typeof JOINTS)[number];

/** The answer to "Đau ở đâu?": a joint, or "Không rõ". */
export const PAIN_SITES = [...JOINTS, "unknown"] as const;
export type PainSite = (typeof PAIN_SITES)[number];

/** Joint names as Vietnamese lifters say them, lowercase. */
export const JOINT_VI: Record<Joint, string> = {
  shoulder: "vai",
  elbow: "khuỷu tay",
  wrist: "cổ tay",
  lower_back: "lưng dưới",
  knee: "gối",
  hip: "hông",
  ankle: "cổ chân",
};

export const JOINT_EN: Record<Joint, string> = {
  shoulder: "shoulder",
  elbow: "elbow",
  wrist: "wrist",
  lower_back: "lower back",
  knee: "knee",
  hip: "hip",
  ankle: "ankle",
};

/** Muscle names as Vietnamese lifters say them, lowercase. */
export const MUSCLE_VI: Record<Muscle, string> = {
  chest: "ngực",
  lats: "xô",
  upper_back: "lưng trên",
  front_delts: "vai trước",
  side_delts: "vai giữa",
  rear_delts: "vai sau",
  biceps: "tay trước",
  triceps: "tay sau",
  forearms: "cẳng tay",
  quads: "đùi trước",
  hamstrings: "đùi sau",
  glutes: "mông",
  adductors: "đùi trong",
  calves: "bắp chân",
  abs: "bụng",
  lower_back: "lưng dưới",
};

/** The same muscles as a lifter names them in English, lowercase like MUSCLE_VI. */
export const MUSCLE_EN: Record<Muscle, string> = {
  chest: "chest",
  lats: "lats",
  upper_back: "upper back",
  front_delts: "front delts",
  side_delts: "side delts",
  rear_delts: "rear delts",
  biceps: "biceps",
  triceps: "triceps",
  forearms: "forearms",
  quads: "quads",
  hamstrings: "hamstrings",
  glutes: "glutes",
  adductors: "adductors",
  calves: "calves",
  abs: "abs",
  lower_back: "lower back",
};

export const ALL_RULE_IDS = [
  "calibration.first_set",
  "progression.double",
  "progression.reps_first",
  "progression.decrease",
  "progression.restore",
  "autoreg.adjust",
  "volume.band",
  "time.boxed",
  "plyo.block",
  "plyo.skipped",
  "plyo.upper",
  "sport.no_heavy_lower",
  "deload.scheduled",
  "deload.reactive",
  "stall.detected",
  "break.return",
  "illness.return",
  "readiness.easy",
  "pain.light",
  "swap.ranked",
  "equipment.missing",
  "screening.see_doctor",
  "screening.moderate_lifted",
  "rir.target",
  "energy.maintenance",
  "energy.rate",
  "energy.caps",
  "protein.target",
  "macros.split",
  "safety.limits",
  "weight.trend",
  "checkin.calibrating",
  "checkin.weekly_adjust",
  "checkin.intake",
  "checkin.recheck",
  "progress.weight_band",
  "progress.strength_range",
  "progress.e1rm_trend",
  "progress.lean_gain_range",
  "progress.cut_expectation",
  "body.measures",
  "body.waist",
  "checkin.ai_comment",
  "habit.if_then",
  "habit.missed_once",
  "habit.never_miss_twice",
  "habit.minimum_session",
  "pain.skip_muscle",
  "pain.skip_joint",
  "pain.return",
  "pain.chronic",
  "body.frame",
  "body.potential",
  "body.balance",
  "body.muscle_mass",
  "body.scan_change",
  "focus.extra",
  "focus.no_time",
  "focus.choose",
  "focus.ladder",
  "body.gain_cause",
  "body.standards",
  "programme.full_body",
] as const;

export type RuleId = (typeof ALL_RULE_IDS)[number];

export interface Reason {
  ruleId: RuleId;
  params?: Record<string, string | number>;
}

export interface Exercise {
  id: string;
  nameVi: string;
  nameEn: string;
  pattern: MovementPattern;
  primary: Muscle[];
  secondary: Muscle[];
  equipment: string[];
  riskClass: RiskClass;
  repRange: [number, number];
  incrementKg: number;
  loadType: "external" | "bodyweight";
  e1rmEligible: boolean;
  unilateral: boolean;
  longLengthBias: boolean;
  skill: 1 | 2 | 3;
  defaultRank: number;
  /** A core lift's kind (spec §4.4); absent on a core lift = never scheduled, only a swap choice. */
  coreType?: CoreType;
  /**
   * A plyometric's place (spec §4.6): "jump" and "prep" sit in the lower-body block (a cut block
   * keeps a jump), "push" and "throw" are upper-body drills. Every plyometric has one, nothing else.
   */
  blockRole?: BlockRole;
  /** "seconds": a hold or a carry, its reps field logs seconds (spec §4.7); absent = reps. */
  measure?: "seconds";
  cuesVi: string[];
  reviewed: boolean;
}

export type BlockRole = "jump" | "prep" | "push" | "throw";

export type CoreType =
  | "spinal_flexion"
  | "hip_flexion"
  | "anti_extension"
  | "anti_rotation"
  | "rotation"
  | "anti_lateral_flexion"
  | "loaded_carry";

export interface SetLog {
  id: string;
  sessionId: string;
  exerciseId: string;
  setIndex: number;
  loadKg: number | null;
  reps: number;
  rir: number | null;
  pain: number | null;
  /** "Đau mới hay đã lâu?" Missing or null: not answered, read as acute (the safe side). */
  painKind?: PainKind | null;
  /** "Đau ở đâu?" Missing or null: not asked (pain under 3) or not answered, read as "unknown". */
  painSite?: PainSite | null;
  isWarmup: boolean;
  completedAt: string;
}

export type PainKind = "acute" | "chronic";

export interface PlannedSet {
  targetReps: [number, number];
  targetRir: number | null;
  loadKg: number | null;
  /**
   * Reps done on this set last time, when it is planned at that same load (kept inside targetReps):
   * what the reps field starts with. Absent when the load changed or nothing was logged.
   */
  lastReps?: number;
}

export interface PlannedExercise {
  /** `${slotKey}:${itemIndex}` by template item index; plyo items are `${slotKey}:plyo:${i}`. */
  itemKey: string;
  exerciseId: string;
  role: "plyo" | "main" | "secondary" | "accessory";
  sets: PlannedSet[];
  restSec: number;
  substitutes: string[];
  reasons: Reason[];
}

export interface PlannedSession {
  templateKey: TemplateKey;
  slotKey: string;
  nameVi: string;
  exercises: PlannedExercise[];
  estimatedMinutes: number;
  deload: boolean;
  reasons: Reason[];
}
