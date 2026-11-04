import {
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
    secondary: ["lower_back"],
    source: "[Claude] both bend under load; the spine holds it or braces against it",
  },
  hinge: {
    primary: ["hip", "lower_back"],
    secondary: [],
    source: "[Claude] the hip turns and the low back holds it still",
  },
  lunge: {
    primary: ["knee", "hip"],
    secondary: [],
    source: "[Claude] as squat, on one leg and with a more upright back",
  },
  plyometric: {
    primary: ["knee", "hip"],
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
  calves: {
    primary: [],
    secondary: [],
    source: "[Claude] they turn the ankle, which the question does not name",
  },
  abs: { primary: [], secondary: ["lower_back"], source: "[Claude] as core" },
  lower_back: { primary: ["lower_back"], secondary: [], source: "[Claude] the joint they hold" },
};

/** What a lift's position adds to its pattern. Each row is [Claude]. */
const JOINT_EXTRA: Readonly<Record<string, readonly Joint[]>> = {
  // Arm held overhead.
  "overhead-cable-triceps-extension": ["shoulder"],
  "dumbbell-overhead-triceps-extension": ["shoulder"],
  // Hanging from the bar.
  "hanging-knee-raise": ["shoulder", "wrist"],
  "hanging-leg-raise": ["shoulder", "wrist"],
  // The bar on the back holds the shoulder turned out; in the front rack it bends the wrist back.
  "barbell-back-squat": ["shoulder"],
  "barbell-lunge": ["shoulder"],
  "good-morning": ["shoulder"],
  "front-squat": ["shoulder", "wrist"],
  // Pulled from the floor, the only hinge that bends the knee under load.
  "barbell-deadlift": ["knee"],
};

/** Every joint a lift loads, as primary or secondary. */
export function jointsLoaded(
  e: Pick<Exercise, "id" | "pattern" | "primary" | "secondary">,
): Joint[] {
  const rows = e.pattern === "isolation" ? e.primary.map((m) => ISOLATION_JOINT_LOAD[m]) : [];
  const all = [JOINT_LOAD[e.pattern], ...rows].flatMap((r) => [...r.primary, ...r.secondary]);
  // A lift listing the low back among its muscles loads it, whatever its pattern (a bent-over row).
  if ([...e.primary, ...e.secondary].includes("lower_back")) all.push("lower_back");
  return [...new Set([...all, ...(JOINT_EXTRA[e.id] ?? [])])];
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * What logged pain rules out for 7 days. A joint it was located at rules out every lift loading
 * that joint, and those lifts' reason names it; "Không rõ" or no answer flags the primary and
 * secondary muscles of the lift it was felt on. Long-standing pain flags neither (painFlagsMuscles).
 */
export function painBlocks(
  logs: Iterable<Pick<SetLog, "exerciseId" | "pain" | "painKind" | "painSite" | "completedAt">>,
  now: Date,
): { painFlags: Set<Muscle>; painJoints: Map<string, Joint> } {
  const painFlags = new Set<Muscle>();
  const joints = new Set<Joint>();
  for (const l of logs) {
    if (!painFlagsMuscles(l) || Date.parse(l.completedAt) < now.getTime() - WEEK_MS) continue;
    if (l.painSite && l.painSite !== "unknown") joints.add(l.painSite);
    else {
      const ex = exerciseById(l.exerciseId);
      for (const m of ex ? [...ex.primary, ...ex.secondary] : []) painFlags.add(m);
    }
  }
  const painJoints = new Map<string, Joint>();
  for (const e of EXERCISES) {
    const loaded = jointsLoaded(e);
    const joint = JOINTS.find((j) => joints.has(j) && loaded.includes(j));
    if (joint) painJoints.set(e.id, joint);
  }
  return { painFlags, painJoints };
}
