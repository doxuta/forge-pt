import {
  type BlockRole,
  type Exercise,
  JOINTS,
  type Joint,
  type MovementPattern,
  type Muscle,
  painFlagsMuscles,
  type SetLog,
} from "@forge/engine";
import { EXERCISES, exerciseById } from "./exercises.ts";

export interface JointRow {
  /** The joints the movement turns on or bears under the load. */
  primary: readonly Joint[];
  /** The joints it also strains. Both lists rule a lift out while that joint hurts. */
  secondary: readonly Joint[];
  source: string;
}

/**
 * The joints each movement pattern loads, for pain located by joint (owner, 2026-11-04). No study
 * gives this table: every row is judgment, marked [Claude], and leans to the safe side (a week off
 * a lift costs little). "isolation" names no joint by itself: ISOLATION_JOINT_LOAD does.
 */
export const JOINT_LOAD: Record<MovementPattern, JointRow> = {
  horizontal_push: {
    primary: ["shoulder", "elbow"],
    secondary: ["wrist"],
    source: "[Claude] bench, push-up and dips press through both; the bar loads the wrist back",
  },
  vertical_push: {
    primary: ["shoulder", "elbow"],
    secondary: ["wrist", "lower_back"],
    source: "[Claude] as horizontal_push, arm overhead; a standing press also loads the low back",
  },
  horizontal_pull: {
    primary: ["elbow"],
    secondary: ["wrist"],
    source:
      "[Claude] the elbow bends under load, the grip holds it; the arm stays below the shoulder, so a sore shoulder keeps its rows",
  },
  vertical_pull: {
    primary: ["elbow"],
    secondary: ["shoulder", "wrist"],
    source: "[Claude] as horizontal_pull, but the arm starts overhead, so the shoulder counts",
  },
  squat: {
    primary: ["knee", "hip"],
    secondary: ["lower_back", "ankle"],
    source:
      "[Claude] both bend under load; the spine holds it or braces against it, the ankle folds under it",
  },
  hinge: {
    primary: ["hip", "lower_back"],
    secondary: [],
    source: "[Claude] the hip turns and the low back holds it still",
  },
  lunge: {
    primary: ["knee", "hip"],
    secondary: ["lower_back", "ankle"],
    source: "[Claude] as squat, on one leg; the spine still holds the load",
  },
  plyometric: {
    primary: ["knee", "hip", "ankle"],
    secondary: ["lower_back"],
    source: "[Claude] landing takes the load through the leg and the spine",
  },
  core: {
    primary: [],
    secondary: ["lower_back"],
    source: "[Claude] bending and bracing work against the low back",
  },
  isolation: { primary: [], secondary: [], source: "by primary muscle: ISOLATION_JOINT_LOAD" },
};

/**
 * "isolation" is a catch-all (a lateral raise and a leg extension share it), so its joints follow
 * the primary muscle. Keyed by every muscle so a new isolation lift cannot map to nothing unseen.
 */
export const ISOLATION_JOINT_LOAD: Record<Muscle, JointRow> = {
  chest: {
    primary: ["shoulder"],
    secondary: ["elbow"],
    source: "[Claude] flies open the shoulder under load; the elbow holds its bend",
  },
  lats: {
    primary: ["shoulder"],
    secondary: ["elbow"],
    source: "[Claude] straight-arm pulldown and pullover turn on the shoulder, arm overhead",
  },
  upper_back: {
    primary: [],
    secondary: ["shoulder", "wrist"],
    source: "[Claude] shrugs hang the load from the shoulder and the grip",
  },
  front_delts: { primary: ["shoulder"], secondary: [], source: "[Claude] the joint they turn" },
  side_delts: { primary: ["shoulder"], secondary: [], source: "[Claude] the joint they turn" },
  rear_delts: { primary: ["shoulder"], secondary: [], source: "[Claude] the joint they turn" },
  biceps: {
    primary: ["elbow"],
    secondary: ["wrist"],
    source: "[Claude] the joint they turn; the wrist holds the weight",
  },
  triceps: {
    primary: ["elbow"],
    secondary: ["wrist"],
    source: "[Claude] the joint they turn; the wrist holds the weight",
  },
  forearms: {
    primary: ["wrist"],
    secondary: ["elbow"],
    source: "[Claude] the joint they turn; they attach at the elbow",
  },
  quads: { primary: ["knee"], secondary: [], source: "[Claude] the joint they turn" },
  hamstrings: {
    primary: ["knee"],
    secondary: ["hip"],
    source: "[Claude] a leg curl turns on the knee; they cross the hip too",
  },
  glutes: { primary: ["hip"], secondary: [], source: "[Claude] the joint they turn" },
  adductors: { primary: ["hip"], secondary: [], source: "[Claude] the joint they turn" },
  calves: { primary: ["ankle"], secondary: [], source: "[Claude] the joint they turn" },
  abs: { primary: [], secondary: ["lower_back"], source: "[Claude] as core" },
  lower_back: { primary: ["lower_back"], secondary: [], source: "[Claude] the joint they hold" },
};

/** What a lift's position adds to its pattern. Each row is [Claude]. */
const JOINT_EXTRA: Readonly<Record<string, readonly Joint[]>> = {
  // Arm held overhead, or drawn behind the body.
  "overhead-cable-triceps-extension": ["shoulder"],
  "dumbbell-overhead-triceps-extension": ["shoulder"],
  "incline-dumbbell-curl": ["shoulder"],
  // Hanging from the bar, and the hip flexors lift the legs.
  "hanging-knee-raise": ["shoulder", "wrist", "hip"],
  "hanging-leg-raise": ["shoulder", "wrist", "hip"],
  "reverse-crunch": ["hip"],
  "dead-bug": ["hip"],
  // The bar on the back holds the shoulder turned out; in the front rack it bends the wrist back.
  "barbell-back-squat": ["shoulder"],
  "smith-machine-squat": ["shoulder"],
  "barbell-lunge": ["shoulder"],
  "smith-machine-split-squat": ["shoulder"],
  "good-morning": ["shoulder"],
  "front-squat": ["shoulder", "wrist"],
  // The pads or the bar press down through the shoulders and the spine.
  "standing-calf-raise": ["shoulder", "lower_back"],
  "smith-machine-calf-raise": ["shoulder", "lower_back"],
  // Pulled from the floor, the only hinge that bends the knee under load.
  "barbell-deadlift": ["knee", "wrist"],
  // Held in the hands, off the rule below (a bar or a cable handle, not a dumbbell).
  "romanian-deadlift": ["wrist"],
  "cable-pull-through": ["wrist"],
  "cable-fly": ["wrist"],
  "cable-lateral-raise": ["wrist"],
  "lean-away-cable-lateral-raise": ["wrist"],
  "cable-rear-delt-fly": ["wrist"],
  "straight-arm-pulldown": ["wrist"],
  // Pulled to the face, the elbow bends under load as in a row.
  "face-pull": ["elbow", "wrist"],
  // Off a high bar the hands stay above the shoulder, unlike the other rows.
  "towel-row": ["shoulder"],
  // Pressed from the forearms, the shoulder bears the body as in a push-up.
  "sphinx-push-up": ["shoulder"],
  // The throw turns on the hips.
  "med-ball-rotational-throw": ["hip"],
  // Held up on the forearms or the hands, the shoulder and the elbow bear the body (spec §4.6).
  "front-plank": ["shoulder", "elbow"],
  "rkc-plank": ["shoulder", "elbow"],
  "body-saw": ["shoulder", "elbow"],
  "side-plank": ["shoulder", "elbow"],
  "copenhagen-plank": ["shoulder", "elbow", "hip", "knee"],
  "push-up-walkout": ["shoulder", "elbow", "wrist"],
  "plank-shoulder-tap": ["shoulder", "elbow", "wrist"],
  "mountain-climber": ["shoulder", "wrist", "hip"],
  "captains-chair-knee-raise": ["shoulder", "elbow", "hip"],
  // Rolled out, the arms reach overhead under the body's weight.
  "barbell-rollout": ["shoulder", "wrist"],
  "ab-wheel-rollout": ["shoulder"],
  // The hip flexors lift the legs, or the hips turn or brace the carry.
  "hollow-hold": ["hip"],
  "bicycle-crunch": ["hip"],
  "decline-sit-up": ["hip"],
  "cable-reverse-crunch": ["hip"],
  "lying-leg-raise": ["hip"],
  "v-up": ["hip"],
  "russian-twist": ["hip"],
  "bird-dog": ["hip"],
  "suitcase-carry": ["hip"],
  "landmine-rotation": ["shoulder", "wrist", "hip"],
};

/**
 * Upper-body plyometrics load the arm, not the legs (spec §4.10): a push as a press, a throw as an
 * overhead press. Without this a sore shoulder kept a plyo push-up and a sore knee ruled it out.
 */
const UPPER_PLYO: Partial<Record<BlockRole, MovementPattern>> = {
  push: "horizontal_push",
  throw: "vertical_push",
};

/**
 * A dumbbell or kettlebell hangs from the hand, unless it rests on the lifter; a medicine ball, a
 * rope and an ab wheel are gripped.
 */
const HAND_HELD: ReadonlySet<string> = new Set([
  "dumbbells",
  "kettlebell",
  "medicine_ball",
  "jump_rope",
  "ab_wheel",
]);
const handHeld = (e: Pick<Exercise, "id" | "equipment">) =>
  e.id !== "dumbbell-hip-thrust" && e.equipment.some((q) => HAND_HELD.has(q));

/** Every joint a lift loads, as primary or secondary. */
export function jointsLoaded(
  e: Pick<Exercise, "id" | "pattern" | "primary" | "secondary" | "equipment" | "blockRole">,
): Joint[] {
  const rows = e.pattern === "isolation" ? e.primary.map((m) => ISOLATION_JOINT_LOAD[m]) : [];
  const pattern = (e.blockRole && UPPER_PLYO[e.blockRole]) ?? e.pattern;
  const all = [JOINT_LOAD[pattern], ...rows].flatMap((r) => [...r.primary, ...r.secondary]);
  // A lift listing the low back among its muscles loads it, whatever its pattern (a bent-over row).
  if ([...e.primary, ...e.secondary].includes("lower_back")) all.push("lower_back");
  if (handHeld(e)) all.push("wrist");
  return [...new Set([...all, ...(JOINT_EXTRA[e.id] ?? [])])];
}

/**
 * What one pain report keeps away from, the one rule of both the next plans (painBlocks) and the
 * session it was felt in. Nothing for pain that does not count (painFlagsMuscles). A named joint
 * is that joint; when the lift that hurt does not load it by the table, the lifter knows better:
 * the lift's muscles go too, so a lift of the same kind does not stand in. No joint named: the
 * lift's primary and secondary muscles.
 */
export function painAreas(
  l: Pick<SetLog, "pain" | "painKind" | "painSite">,
  ex: Exercise | undefined,
): { joint: Joint | null; muscles: Muscle[] } {
  if (!painFlagsMuscles(l)) return { joint: null, muscles: [] };
  const joint = l.painSite && l.painSite !== "unknown" ? l.painSite : null;
  const own = ex && joint !== null && jointsLoaded(ex).includes(joint);
  return { joint, muscles: ex && !own ? [...ex.primary, ...ex.secondary] : [] };
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

type JointReport = { joint: Joint; exerciseId: string; at: number };

/** Each lift a report rules out, with the report; the first joint in JOINTS order names it. */
function liftsBlocked(reports: readonly JointReport[]): Map<string, JointReport> {
  const byJoint = [...reports].sort(
    (a, b) => JOINTS.indexOf(a.joint) - JOINTS.indexOf(b.joint) || b.at - a.at,
  );
  const out = new Map<string, JointReport>();
  for (const e of EXERCISES) {
    const loaded = jointsLoaded(e);
    const r = byJoint.find((x) => loaded.includes(x.joint) || x.exerciseId === e.id);
    if (r) out.set(e.id, r);
  }
  return out;
}

/**
 * What logged pain rules out for 7 days. A joint it was located at rules out every lift loading
 * that joint and the lift it was felt on, and those lifts' reason names it; "Không rõ" or no answer
 * flags the primary and secondary muscles of that lift (painAreas). In the 7 days after a joint's
 * week, a lift it ruled out holds its load the first time it is back (`painReturn`, once only).
 */
export function painBlocks(
  logs: Iterable<
    Pick<SetLog, "exerciseId" | "pain" | "painKind" | "painSite" | "completedAt" | "isWarmup">
  >,
  now: Date,
): {
  painFlags: Set<Muscle>;
  painJoints: Map<string, Joint>;
  painReturn: Map<string, Joint>;
} {
  const painFlags = new Set<Muscle>();
  const current: JointReport[] = [];
  const ended: JointReport[] = [];
  const list = [...logs];
  for (const l of list) {
    const at = Date.parse(l.completedAt);
    // A row dated ahead of the clock flags nothing until its time comes.
    if (at < now.getTime() - 2 * WEEK_MS || at > now.getTime()) continue;
    const { joint, muscles } = painAreas(l, exerciseById(l.exerciseId));
    const inWeek = at >= now.getTime() - WEEK_MS;
    if (inWeek) for (const m of muscles) painFlags.add(m);
    if (joint) (inWeek ? current : ended).push({ joint, exerciseId: l.exerciseId, at });
  }
  const painJoints = new Map<string, Joint>();
  for (const [id, r] of liftsBlocked(current)) painJoints.set(id, r.joint);
  const painReturn = new Map<string, Joint>();
  for (const [id, r] of liftsBlocked(ended)) {
    const back = list.some(
      (l) => l.exerciseId === id && !l.isWarmup && Date.parse(l.completedAt) > r.at + WEEK_MS,
    );
    if (!painJoints.has(id) && !back) painReturn.set(id, r.joint);
  }
  return { painFlags, painJoints, painReturn };
}

/** Long-standing pain above this eases the jumps too: Forge's red light (progression: above 5). */
const CHRONIC_PLYO_ABOVE = 5;

/**
 * The plyometrics long-standing pain keeps away for 7 days (W8): above 5 of 10 and under the level
 * painBlocks already reads as new pain. At a named joint every plyometric loading it goes (an
 * upper-body drill too, by its arm joints); "Không rõ" or no answer, the jump it was felt on. The
 * lifts stay, on pain.chronic's lighter load. Silbernagel 2007 kept running and jumping only up
 * to 5 of 10 under pain monitoring.
 * ponytail: the jumps go rather than drop to 2 sets of skill 1. Upgrade path: that step down.
 */
export function plyoPainBlocks(
  logs: Iterable<Pick<SetLog, "exerciseId" | "pain" | "painKind" | "painSite" | "completedAt">>,
  now: Date,
): Set<string> {
  const out = new Set<string>();
  for (const l of logs) {
    const at = Date.parse(l.completedAt);
    if (at < now.getTime() - WEEK_MS || at > now.getTime()) continue;
    if (l.painKind !== "chronic" || (l.pain ?? 0) <= CHRONIC_PLYO_ABOVE || painFlagsMuscles(l))
      continue;
    const joint = l.painSite && l.painSite !== "unknown" ? l.painSite : null;
    for (const e of EXERCISES)
      if (
        e.pattern === "plyometric" &&
        (joint ? jointsLoaded(e).includes(joint) : e.id === l.exerciseId)
      )
        out.add(e.id);
  }
  return out;
}
