export type Goal = "gain" | "lose" | "recomp";
export type Level = "novice" | "intermediate" | "advanced";
export type RiskClass = "A" | "B" | "C";
export type TemplateKey = "ul4" | "ulppl5";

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

export const ALL_RULE_IDS = [
  "calibration.first_set",
  "progression.double",
  "progression.reps_first",
  "progression.decrease",
  "autoreg.adjust",
  "volume.band",
  "time.boxed",
  "plyo.block",
  "plyo.skipped",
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
  "pain.chronic",
  "body.frame",
  "body.potential",
  "body.balance",
  "body.muscle_mass",
  "body.scan_change",
  "focus.extra",
  "focus.no_time",
  "focus.choose",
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
  cuesVi: string[];
  reviewed: boolean;
}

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
  isWarmup: boolean;
  completedAt: string;
}

export type PainKind = "acute" | "chronic";

export interface PlannedSet {
  targetReps: [number, number];
  targetRir: number | null;
  loadKg: number | null;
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
