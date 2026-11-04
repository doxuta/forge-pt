import { exerciseById, jointsLoaded } from "@forge/content";
import {
  type Exercise,
  formatNumberVi,
  isNewPain,
  type Joint,
  type Muscle,
  type PainSite,
  type PlannedExercise,
  type PlannedSet,
  type SessionDetail,
  type TemplateKey,
} from "@forge/engine";
import type { LoadKind } from "../components/SetRow.tsx";
import type { ActiveSession } from "../data/db.ts";
import { lang } from "./i18n.ts";

/**
 * A load as the lifter typed it, every decimal kept (31,25 must not become 31,3 as numberVi would
 * round it): a comma in Vietnamese, a point in English. parseKg reads both, so the kg field uses it
 * too. Volume and the e1RM estimate stay on numberVi (grouping, one decimal on purpose).
 */
export const kgText = (kg: number) => (lang() === "en" ? String(kg) : formatNumberVi(kg));

// A swapped-in exercise restarts at RIR 3 with calibration; plyo keeps the builder's 3–5 jumps.
export const SWAP_TARGET_RIR = 3;
const PLYO_REPS: [number, number] = [3, 5];

/** The exercise now in an item's slot, and the sets to do for it. */
export type ItemView = {
  item: PlannedExercise;
  exerciseId: string;
  ex: Exercise | undefined;
  kind: LoadKind;
  /** The planned exercise when this item was swapped, else null (what set.log sends). */
  swappedFrom: string | null;
  setAt: (i: number) => PlannedSet;
};

export function viewOf(a: ActiveSession, item: PlannedExercise): ItemView {
  const swappedTo = a.swaps[item.itemKey];
  const exerciseId = swappedTo ?? item.exerciseId;
  const ex = exerciseById(exerciseId);
  const kind: LoadKind =
    item.role === "plyo" || ex?.pattern === "plyometric"
      ? "plyo"
      : ex?.loadType === "bodyweight"
        ? "bodyweight"
        : "external";
  return {
    item,
    exerciseId,
    ex,
    kind,
    swappedFrom: swappedTo === undefined ? null : item.exerciseId,
    // The plan is never edited: a swapped item's remaining sets are rebuilt from the new exercise.
    setAt: (i) =>
      swappedTo === undefined
        ? (item.sets[i] as PlannedSet)
        : kind === "plyo"
          ? { targetReps: PLYO_REPS, targetRir: null, loadKg: null }
          : {
              targetReps: ex?.repRange ?? (item.sets[i] as PlannedSet).targetReps,
              targetRir: SWAP_TARGET_RIR,
              loadKg: null,
            },
  };
}

/** From this level the sheet asks "Đau ở đâu?": the yellow light, where the lifter can tell. */
export const PAIN_SITE_MIN = 3;

/** The answer to "Đau ở đâu?" to send with the pending pain (picked at 3, then lowered: no answer). */
export const painSiteOf = (a: ActiveSession): PainSite | null =>
  (a.pendingPain ?? 0) >= PAIN_SITE_MIN ? (a.pendingPainSite ?? null) : null;

export type PainAvoid = { muscles: Muscle[]; joints: Joint[] };

/**
 * What to keep away from: earlier new pain this session, plus the pain being reported now when it
 * counts as new (see isNewPain): the joint it was located at, or else the primary and secondary
 * muscles of the exercise, the same rule as the next plans' (painBlocks).
 */
export function painAvoid(a: ActiveSession, view: ItemView | null): PainAvoid {
  const fresh = isNewPain(a.pendingPain, a.pendingPainKind);
  const site = fresh ? painSiteOf(a) : null;
  const joint = site !== null && site !== "unknown" ? site : null;
  const ex = fresh && joint === null ? view?.ex : undefined;
  return {
    muscles: [
      ...new Set([...(a.painMuscles ?? []), ...(ex?.primary ?? []), ...(ex?.secondary ?? [])]),
    ],
    joints: [...new Set([...(a.painJoints ?? []), ...(joint ? [joint] : [])])],
  };
}

/** The pending pain is on a log now: clear it, and keep what it steers away from. */
export function settlePain(a: ActiveSession, view: ItemView | null) {
  const { muscles, joints } = painAvoid(a, view);
  return {
    pendingPain: null,
    pendingPainKind: null,
    pendingPainSite: null,
    ...(muscles.length > 0 && { painMuscles: muscles }),
    ...(joints.length > 0 && { painJoints: joints }),
  };
}

/** True when the exercise loads an avoided joint, or an avoided muscle as a primary mover. */
export const loadsAny = (ex: Exercise | undefined, avoid: PainAvoid) =>
  !!ex &&
  (ex.primary.some((m) => avoid.muscles.includes(m)) ||
    jointsLoaded(ex).some((j) => avoid.joints.includes(j)));

export const setKey = (itemKey: string, i: number) => `${itemKey}:${i}`;

export const logOf = (a: ActiveSession, itemKey: string, i: number) =>
  a.logs.find((l) => l.itemKey === itemKey && l.setIndex === i);

/** Done: ticked by hand, or (untouched) once every planned set has a log. */
export const itemDone = (a: ActiveSession, item: PlannedExercise): boolean =>
  a.ticks?.[item.itemKey] ?? item.sets.every((_, i) => logOf(a, item.itemKey, i));

export const doneCount = (a: ActiveSession) =>
  a.plan.exercises.filter((e) => itemDone(a, e)).length;

/** Planned sets with no log yet, whatever the ticks say: a ticked exercise can still lack numbers. */
export const unloggedCount = (a: ActiveSession) =>
  a.plan.exercises.reduce((n, e) => n + e.sets.filter((_, i) => !logOf(a, e.itemKey, i)).length, 0);

/** Each exercise with sets left unlogged, and how many, in plan order. */
export const unloggedByItem = (a: ActiveSession) =>
  a.plan.exercises
    .map((e) => ({ item: e, count: e.sets.filter((_, i) => !logOf(a, e.itemKey, i)).length }))
    .filter((x) => x.count > 0);

/** A set of the plan, by item and index. */
export type SetRef = { itemKey: string; index: number };

/** The first set without a log in plan order, skipping exercises ticked done; null once none is left. */
export function firstOpen(a: ActiveSession): SetRef | null {
  for (const item of a.plan.exercises) {
    if (a.ticks?.[item.itemKey]) continue;
    const index = item.sets.findIndex((_, i) => !logOf(a, item.itemKey, i));
    if (index !== -1) return { itemKey: item.itemKey, index };
  }
  return null;
}

/** Sets, reps and kg moved (load × reps of loaded sets) of the logged working sets. */
export function totals(a: ActiveSession) {
  return {
    sets: a.logs.length,
    volumeKg: a.logs.reduce((kg, l) => kg + (l.loadKg ?? 0) * l.reps, 0),
  };
}

/**
 * A stored session as the screen's session shape. The server keeps no itemKey: each log goes to
 * the item that planned its exercise, or that it was swapped from; a log that fits none is
 * dropped from the view (it still counts on the server).
 */
export function fromDetail(d: SessionDetail): ActiveSession {
  const swaps: Record<string, string> = {};
  const logs: ActiveSession["logs"] = [];
  for (const l of d.logs) {
    const item = d.plan.exercises.find((e) => e.exerciseId === (l.swappedFrom ?? l.exerciseId));
    if (!item) continue;
    if (l.swappedFrom !== null) swaps[item.itemKey] = l.exerciseId;
    logs.push({ ...l, itemKey: item.itemKey });
  }
  return {
    sessionId: d.id,
    slotKey: d.slotKey,
    templateKey: d.templateKey as TemplateKey,
    plan: d.plan,
    startedAt: d.startedAt,
    logs,
    swaps,
    nextLoads: {},
    pendingPain: null,
    restStartedAt: null,
    newRecords: d.records,
    ...(d.status !== "in_progress" && { status: d.status }),
    ...(d.finishedAt !== null && { finishedAt: d.finishedAt }),
  };
}
