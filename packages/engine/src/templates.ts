import type { Level, MovementPattern, Muscle, TemplateKey } from "./domain.ts";

export interface SlotItem {
  role: "main" | "secondary" | "accessory";
  /** Compound items name a pattern; isolation/core items name the pattern and the target muscle. */
  pattern?: MovementPattern;
  muscle?: Muscle;
  sets: Record<Level, number>;
}

export interface SessionSlot {
  key: string;
  nameVi: string;
  lowerBody: boolean;
  items: SlotItem[];
}

const sets = (novice: number, intermediate: number, advanced: number): Record<Level, number> => ({
  novice,
  intermediate,
  advanced,
});

const main = (pattern: MovementPattern, s: Record<Level, number>): SlotItem => ({
  role: "main",
  pattern,
  sets: s,
});
const secondary = (pattern: MovementPattern, s: Record<Level, number>): SlotItem => ({
  role: "secondary",
  pattern,
  sets: s,
});
const accessory = (muscle: Muscle, s: Record<Level, number>): SlotItem => ({
  role: "accessory",
  pattern: muscle === "abs" ? "core" : "isolation",
  muscle,
  sets: s,
});

// Set counts are tuned so an intermediate week lands inside the volume bands (constants.ts) both at
// 90 minutes and at 60 minutes with the plyometric block, where only the plyo block gets trimmed.
// Novice and advanced weeks land inside their bands at 90 minutes (advanced at 60 gets time-boxed).
// 0 sets means the item is skipped at that level: ul4 novice arms get too little spillover from
// compounds, but intermediate ul4 upper days already fill 60 minutes, so the arm items are novice-only.
// Items are only appended, never inserted: itemKey is `${slot}:${index}`.
// The builder test in packages/content checks all of this against the real catalog.
export const TEMPLATES: Record<TemplateKey, { slots: SessionSlot[] }> = {
  ul4: {
    slots: [
      {
        key: "upper_a",
        nameVi: "Thân trên A",
        lowerBody: false,
        items: [
          main("horizontal_push", sets(3, 3, 4)),
          secondary("horizontal_pull", sets(2, 3, 4)),
          secondary("vertical_pull", sets(2, 3, 3)),
          secondary("horizontal_push", sets(2, 2, 3)),
          secondary("vertical_push", sets(2, 2, 2)),
          accessory("side_delts", sets(2, 4, 5)),
          accessory("rear_delts", sets(2, 2, 3)),
          accessory("triceps", sets(2, 0, 0)),
        ],
      },
      {
        key: "lower_a",
        nameVi: "Thân dưới A",
        lowerBody: true,
        items: [
          main("squat", sets(3, 3, 4)),
          secondary("hinge", sets(2, 3, 3)),
          accessory("quads", sets(2, 3, 3)),
          accessory("hamstrings", sets(2, 3, 3)),
          accessory("calves", sets(3, 3, 4)),
          accessory("abs", sets(3, 3, 3)),
        ],
      },
      {
        key: "upper_b",
        nameVi: "Thân trên B",
        lowerBody: false,
        items: [
          main("horizontal_pull", sets(3, 3, 4)),
          secondary("horizontal_push", sets(2, 3, 4)),
          secondary("vertical_push", sets(2, 2, 3)),
          secondary("vertical_pull", sets(2, 3, 3)),
          accessory("chest", sets(2, 2, 2)),
          accessory("side_delts", sets(2, 4, 5)),
          accessory("rear_delts", sets(2, 2, 3)),
          accessory("biceps", sets(2, 0, 0)),
        ],
      },
      {
        key: "lower_b",
        nameVi: "Thân dưới B",
        lowerBody: true,
        items: [
          main("hinge", sets(3, 3, 4)),
          secondary("lunge", sets(2, 3, 3)),
          accessory("quads", sets(2, 3, 3)),
          accessory("hamstrings", sets(2, 3, 3)),
          accessory("calves", sets(3, 3, 4)),
          accessory("abs", sets(3, 3, 3)),
        ],
      },
    ],
  },
  ulppl5: {
    slots: [
      {
        key: "upper",
        nameVi: "Thân trên",
        lowerBody: false,
        items: [
          main("horizontal_push", sets(3, 3, 4)),
          secondary("horizontal_pull", sets(2, 3, 4)),
          secondary("vertical_pull", sets(2, 2, 3)),
          secondary("horizontal_push", sets(2, 2, 3)),
          secondary("vertical_push", sets(2, 2, 3)),
          accessory("side_delts", sets(2, 4, 4)),
          accessory("biceps", sets(2, 2, 3)),
        ],
      },
      {
        key: "lower",
        nameVi: "Thân dưới",
        lowerBody: true,
        items: [
          main("squat", sets(3, 3, 4)),
          secondary("hinge", sets(2, 3, 3)),
          accessory("quads", sets(2, 2, 3)),
          accessory("hamstrings", sets(2, 2, 3)),
          accessory("calves", sets(3, 3, 4)),
          accessory("abs", sets(3, 3, 3)),
        ],
      },
      {
        key: "push",
        nameVi: "Đẩy",
        lowerBody: false,
        items: [
          main("vertical_push", sets(3, 3, 4)),
          secondary("horizontal_push", sets(2, 3, 4)),
          accessory("chest", sets(2, 2, 3)),
          accessory("side_delts", sets(2, 4, 5)),
          accessory("triceps", sets(2, 3, 3)),
        ],
      },
      {
        key: "pull",
        nameVi: "Kéo",
        lowerBody: false,
        items: [
          main("vertical_pull", sets(3, 3, 4)),
          secondary("horizontal_pull", sets(2, 4, 4)),
          accessory("rear_delts", sets(4, 4, 4)),
          accessory("biceps", sets(3, 3, 3)),
        ],
      },
      {
        key: "legs",
        nameVi: "Chân",
        lowerBody: true,
        items: [
          main("hinge", sets(3, 3, 4)),
          secondary("lunge", sets(2, 3, 3)),
          accessory("quads", sets(2, 3, 3)),
          accessory("hamstrings", sets(2, 3, 3)),
          accessory("calves", sets(3, 3, 4)),
          accessory("abs", sets(3, 3, 3)),
        ],
      },
    ],
  },
};

export function templateForDays(days: 4 | 5): TemplateKey {
  return days === 4 ? "ul4" : "ulppl5";
}
