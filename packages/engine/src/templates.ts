import type { Level, MovementPattern, Muscle, TemplateKey } from "./domain.ts";

export interface SlotItem {
  role: "main" | "secondary" | "accessory";
  /** Compound items name a pattern; isolation/core items name the pattern and the target muscle. */
  pattern?: MovementPattern;
  muscle?: Muscle;
  sets: Record<Level, number>;
  /** The time box drops this item first, before trimming any other set. */
  dropFirst?: true;
}

export interface SessionSlot {
  key: string;
  nameVi: string;
  lowerBody: boolean;
  /**
   * A session of the whole body (fb2, fb3): `lowerBody` too, since it squats or hinges. What that
   * means for each rule that reads `lowerBody` is said where the slots are declared.
   */
  fullBody?: true;
  items: SlotItem[];
}

// Novice and intermediate share one dose: ACSM 2026 (Currier et al., MSSE 58(4):851-872) finds
// >= 10 sets/muscle/week enhances hypertrophy with no exception by training status. A novice differs
// in load, not sets: calibration sets at RIR 3, then double progression (ACSM: start lower, progress).
const sets = (core: number, advanced: number): Record<Level, number> => ({
  novice: core,
  intermediate: core,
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

// Set counts are tuned so a novice or intermediate week lands inside the volume bands (constants.ts)
// both at 90 minutes and at 60 minutes with the plyometric block, where only the plyo block gets
// trimmed. At 45 minutes no template reaches 10 sets for every major muscle (the plan carries
// volume.band). Advanced weeks land inside their band at 90 minutes (advanced at 60 gets time-boxed).
// 0 sets means the item is skipped at that level. ul4 arm items: compounds give arms only half-sets
// (6/week), under the >= 10 sets/muscle/week of ACSM 2026 (Currier et al., MSSE 58(4):851-872, no
// exception for small muscles), so every level gets them (audit EVIDENCE-1; advanced too since audit
// W3, biceps 7 -> 9 and triceps 8 -> 10 a week at 90 min). Their upper days already fill 60 minutes,
// so they are `dropFirst`: kept at 75-90 min (advanced at 90, upper days 82-83 min), dropped first
// below that, where side and rear delts would otherwise pay for them (the plan carries volume.band).
// Items are only appended, never inserted: itemKey is `${slot}:${index}`.
// The builder test in packages/content checks all of this against the real catalog.

// fb2 and fb3: the whole body every session, for the weeks that hold two or three sessions. Every
// session has a squat, hinge or split squat, a horizontal press, a pull and a shoulder lift, so a
// week of n sessions trains each major muscle n times; which of them gets more is the focus's job
// (focus.ts), not the template's. fb3 is fb2 plus session C: A and B are the same slots, so a
// switch between 2 and 3 days keeps every swap, rotation and stall of theirs.
// Sizing: a session is 17 sets, 54 to 55 minutes with its warm-up, so at 60 minutes nothing of it
// is cut: the jump block fits at 1 x 2, or a focus placement of 2 sets takes its minutes. The week
// then gives each major muscle 5 to 6 sets on fb2 and 7 to 9 on fb3, under the 10 of the volume
// band on purpose: sets are what two or three sessions cannot hold, and the band is left as it is
// (evidence card programme.full_body). Every level gets the same sets (`all`): the limit is the
// number of sessions, and an advanced dose of one more set a lift was only cut back by the time
// box at 60 minutes, presses first (chest 4 a week against the 6 planned here).
// No `dropFirst` extras, so calves and the arms get no lift of their own: with 5 more sets a
// session reached FOCUS.sessionSets and no focus placement fitted from 75 minutes. The longer
// sessions' minutes go to the whole jump block and to the focus (up to 22 sets).
// How the rules that read `lowerBody` take a full-body slot (it is one):
// - Jumps open the session as on a lower day, 2 a week and 48 h apart (builder Step 3): both
//   sessions of fb2, the first two of an fb3 week.
// - After sport: no upper day to move to, so within 24 h the session leaves out its leg lifts and
//   keeps its turn (queue.ts, builder Step 1).
// - Core: each session has its own abs item, so no core fill (coreFillSlot) and no upper-body drill
//   (upperPlyoRoles). The 48 h between two flexion lifts is kept per session by the rotation
//   (assemble.ts noFlexion); an abs focus never takes a flexion lift here (focusMatchesIn), as two
//   full-body sessions can sit a day apart.
// - Focus: any muscle may be placed (focusSlotAllows), legs and upper body alike.
// - Counts read the number of slots and need no rule of their own: the streak asks for 1 of 2 or
//   2 of 3 (weekSessionTarget), the pace expects a day once the week falls behind 2/7 or 3/7 a day
//   (habit.ts), and a deload counts weeks of 2 sessions (trainedWeekSessions).
const all = (n: number) => sets(n, n);
const FULL_A: SessionSlot = {
  key: "full_a",
  nameVi: "Toàn thân A",
  lowerBody: true,
  fullBody: true,
  items: [
    main("squat", all(3)),
    secondary("horizontal_push", all(3)),
    secondary("horizontal_pull", all(3)),
    secondary("vertical_push", all(2)),
    accessory("hamstrings", all(2)),
    accessory("side_delts", all(2)),
    accessory("abs", all(2)),
  ],
};
const FULL_B: SessionSlot = {
  key: "full_b",
  nameVi: "Toàn thân B",
  lowerBody: true,
  fullBody: true,
  items: [
    main("hinge", all(3)),
    secondary("horizontal_push", all(3)),
    secondary("vertical_pull", all(3)),
    accessory("side_delts", all(2)),
    accessory("rear_delts", all(2)),
    accessory("quads", all(2)),
    accessory("abs", all(2)),
  ],
};
// The third session's leg lift is a split squat (the lunge pattern): the week then goes squat,
// hinge, single leg, and the barbell squat is not loaded twice in three sessions.
const FULL_C: SessionSlot = {
  key: "full_c",
  nameVi: "Toàn thân C",
  lowerBody: true,
  fullBody: true,
  items: [
    main("lunge", all(3)),
    secondary("horizontal_push", all(3)),
    secondary("horizontal_pull", all(3)),
    secondary("vertical_push", all(2)),
    accessory("hamstrings", all(2)),
    accessory("side_delts", all(2)),
    accessory("abs", all(2)),
  ],
};

export const TEMPLATES: Record<TemplateKey, { slots: SessionSlot[] }> = {
  fb2: { slots: [FULL_A, FULL_B] },
  fb3: { slots: [FULL_A, FULL_B, FULL_C] },
  ul4: {
    slots: [
      {
        key: "upper_a",
        nameVi: "Thân trên A",
        lowerBody: false,
        items: [
          main("horizontal_push", sets(3, 4)),
          secondary("horizontal_pull", sets(3, 4)),
          secondary("vertical_pull", sets(3, 3)),
          secondary("horizontal_push", sets(2, 3)),
          secondary("vertical_push", sets(2, 2)),
          accessory("side_delts", sets(4, 5)),
          accessory("rear_delts", sets(2, 3)),
          { ...accessory("triceps", sets(2, 2)), dropFirst: true },
        ],
      },
      {
        key: "lower_a",
        nameVi: "Thân dưới A",
        lowerBody: true,
        items: [
          main("squat", sets(3, 4)),
          secondary("hinge", sets(3, 3)),
          accessory("quads", sets(3, 3)),
          accessory("hamstrings", sets(3, 3)),
          accessory("calves", sets(3, 4)),
          accessory("abs", sets(3, 3)),
        ],
      },
      {
        key: "upper_b",
        nameVi: "Thân trên B",
        lowerBody: false,
        items: [
          main("horizontal_pull", sets(3, 4)),
          secondary("horizontal_push", sets(3, 4)),
          secondary("vertical_push", sets(2, 3)),
          secondary("vertical_pull", sets(3, 3)),
          accessory("chest", sets(2, 2)),
          accessory("side_delts", sets(4, 5)),
          accessory("rear_delts", sets(2, 3)),
          { ...accessory("biceps", sets(2, 2)), dropFirst: true },
        ],
      },
      {
        key: "lower_b",
        nameVi: "Thân dưới B",
        lowerBody: true,
        items: [
          main("hinge", sets(3, 4)),
          secondary("lunge", sets(3, 3)),
          accessory("quads", sets(3, 3)),
          accessory("hamstrings", sets(3, 3)),
          accessory("calves", sets(3, 4)),
          accessory("abs", sets(3, 3)),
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
          main("horizontal_push", sets(3, 4)),
          secondary("horizontal_pull", sets(3, 4)),
          secondary("vertical_pull", sets(2, 3)),
          secondary("horizontal_push", sets(2, 3)),
          secondary("vertical_push", sets(2, 3)),
          accessory("side_delts", sets(4, 4)),
          accessory("biceps", sets(2, 3)),
        ],
      },
      {
        key: "lower",
        nameVi: "Thân dưới",
        lowerBody: true,
        items: [
          main("squat", sets(3, 4)),
          secondary("hinge", sets(3, 3)),
          accessory("quads", sets(2, 3)),
          accessory("hamstrings", sets(2, 3)),
          accessory("calves", sets(3, 4)),
          accessory("abs", sets(3, 3)),
        ],
      },
      {
        key: "push",
        nameVi: "Đẩy",
        lowerBody: false,
        items: [
          main("vertical_push", sets(3, 4)),
          secondary("horizontal_push", sets(3, 4)),
          accessory("chest", sets(2, 3)),
          accessory("side_delts", sets(4, 5)),
          accessory("triceps", sets(3, 3)),
        ],
      },
      {
        key: "pull",
        nameVi: "Kéo",
        lowerBody: false,
        items: [
          main("vertical_pull", sets(3, 4)),
          secondary("horizontal_pull", sets(4, 4)),
          accessory("rear_delts", sets(4, 4)),
          accessory("biceps", sets(3, 3)),
        ],
      },
      {
        key: "legs",
        nameVi: "Chân",
        lowerBody: true,
        items: [
          main("hinge", sets(3, 4)),
          secondary("lunge", sets(3, 3)),
          accessory("quads", sets(3, 3)),
          accessory("hamstrings", sets(3, 3)),
          accessory("calves", sets(3, 4)),
          accessory("abs", sets(3, 3)),
        ],
      },
    ],
  },
};

/** The training days a profile may ask for: one template each. */
export type DaysPerWeek = 2 | 3 | 4 | 5;
const TEMPLATE_FOR_DAYS: Record<DaysPerWeek, TemplateKey> = {
  2: "fb2",
  3: "fb3",
  4: "ul4",
  5: "ulppl5",
};

export function templateForDays(days: DaysPerWeek): TemplateKey {
  return TEMPLATE_FOR_DAYS[days];
}
