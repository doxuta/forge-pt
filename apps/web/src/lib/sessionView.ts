import { exerciseById, jointsLoaded, painAreas } from "@forge/content";
import {
  type Exercise,
  finishTime,
  formatNumberVi,
  IDLE_FINISH_MS,
  type Joint,
  lastActiveAt,
  type Muscle,
  PAIN_SITE_MIN,
  type PainSite,
  type PlannedExercise,
  type PlannedSet,
  type SessionDetail,
  sessionMinutes,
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

// A swapped-in exercise restarts at RIR 3 with calibration; plyo takes the new jump's own range.
export const SWAP_TARGET_RIR = 3;

/** A hold or a carry: its reps field logs seconds, with no RIR (spec §4.7). */
export const inSeconds = (ex: Exercise | undefined) => ex?.measure === "seconds";

/** The exercise now in an item's slot, and the sets to do for it. */
export type ItemView = {
  item: PlannedExercise;
  exerciseId: string;
  ex: Exercise | undefined;
  kind: LoadKind;
  /** Seconds, not reps, and no RIR: a hold (bodyweight) or a carry (external, kg kept). */
  seconds: boolean;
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
  const seconds = inSeconds(ex);
  return {
    item,
    exerciseId,
    ex,
    kind,
    seconds,
    swappedFrom: swappedTo === undefined ? null : item.exerciseId,
    // The plan is never edited: a swapped item's remaining sets are rebuilt from the new exercise.
    setAt: (i) =>
      swappedTo === undefined
        ? (item.sets[i] as PlannedSet)
        : kind === "plyo" || seconds
          ? {
              targetReps: ex?.repRange ?? (item.sets[i] as PlannedSet).targetReps,
              targetRir: null,
              loadKg: null,
            }
          : {
              targetReps: ex?.repRange ?? (item.sets[i] as PlannedSet).targetReps,
              targetRir: SWAP_TARGET_RIR,
              loadKg: null,
            },
  };
}

/** The answer to "Đau ở đâu?" to send with the pending pain (picked at 3, then lowered: no answer). */
export const painSiteOf = (a: ActiveSession): PainSite | null =>
  (a.pendingPain ?? 0) >= PAIN_SITE_MIN ? (a.pendingPainSite ?? null) : null;

export type PainAvoid = { muscles: Muscle[]; joints: Joint[] };

/**
 * What a typed load is checked against: the set's planned load, else the last one logged on this
 * exercise in this item (`logs` without the set being edited). Never nextLoads, where a load typed
 * for this set is kept.
 */
export const refKgOf = (view: ItemView, index: number, logs: ActiveSession["logs"]) =>
  view.setAt(index).loadKg ||
  logs.filter((l) => l.itemKey === view.item.itemKey && l.exerciseId === view.exerciseId).at(-1)
    ?.loadKg ||
  null;

/** A load to ask about first: a missed comma ("200" for 20,0) would become the next load and a record. */
export const isFarOff = (kg: number, ref: number) => kg >= 2 * ref || kg <= ref / 2;

/**
 * What to keep away from: earlier pain this session, plus the pain being reported now by the same
 * rule as the next plans' (painAreas).
 */
export function painAvoid(a: ActiveSession, view: ItemView | null): PainAvoid {
  const { joint, muscles } = painAreas(
    { pain: a.pendingPain, painKind: a.pendingPainKind, painSite: painSiteOf(a) },
    view?.ex,
  );
  return {
    muscles: [...new Set([...(a.painMuscles ?? []), ...muscles])],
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

/** Ticked "Xong bài" with not one set logged: put aside, not done. */
export const itemSkipped = (a: ActiveSession, item: PlannedExercise): boolean =>
  itemDone(a, item) && !a.logs.some((l) => l.itemKey === item.itemKey);

/** "n/m bài xong": the exercises done with at least one set logged (a bare tick is a skip). */
export const doneCount = (a: ActiveSession) =>
  a.plan.exercises.filter((e) => itemDone(a, e) && !itemSkipped(a, e)).length;

/** Planned sets with no log yet, whatever the ticks say: a ticked exercise can still lack numbers. */
export const unloggedCount = (a: ActiveSession) =>
  a.plan.exercises.reduce((n, e) => n + e.sets.filter((_, i) => !logOf(a, e.itemKey, i)).length, 0);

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

/** Sets, reps and kg moved (load × reps of loaded sets; a carry's seconds are no reps) of the logged working sets. */
export function totals(a: ActiveSession) {
  return {
    sets: a.logs.length,
    volumeKg: a.logs.reduce(
      (kg, l) => (inSeconds(exerciseById(l.exerciseId)) ? kg : kg + (l.loadKg ?? 0) * l.reps),
      0,
    ),
  };
}

/**
 * When the session ends if "Kết thúc" is tapped at `at`, as the server decides it (finishTime: one
 * left open overnight ends with its last set), and its minutes then.
 */
export function finishOf(a: ActiveSession, at: Date) {
  const s = { startedAt: new Date(a.startedAt), pausedMs: a.pausedMs };
  const last = Math.max(...a.logs.map((l) => Date.parse(l.completedAt)));
  const end = finishTime(s, Number.isFinite(last) ? new Date(last) : null, at);
  return { end, minutes: sessionMinutes(s, end) };
}

/** When a session in progress was last worked on (ms): its last set, its start, or "Tập tiếp". */
export function activeAt(a: ActiveSession): number {
  const last = lastSetAt(a);
  return lastActiveAt(
    new Date(a.startedAt),
    last === null ? null : new Date(last),
    a.resumedAt ?? null,
  );
}

/** When its newest set was logged (ms); null with none (or none with a readable time). */
export function lastSetAt(a: ActiveSession): number | null {
  const last = Math.max(...a.logs.map((l) => Date.parse(l.completedAt)));
  return Number.isFinite(last) ? last : null;
}

/** Left open: nothing done on it for as long as the late-finish clip waits (IDLE_FINISH_MS). */
export const isIdle = (a: ActiveSession, now: number) => now - activeAt(a) > IDLE_FINISH_MS;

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
    // The item's last set decides, as on the server: back on the planned lift is no swap.
    if (l.swappedFrom !== null) swaps[item.itemKey] = l.exerciseId;
    else delete swaps[item.itemKey];
    logs.push({ ...l, itemKey: item.itemKey });
  }
  return {
    sessionId: d.id,
    slotKey: d.slotKey,
    templateKey: d.templateKey as TemplateKey,
    plan: d.plan,
    startedAt: d.startedAt,
    ...(d.pausedMs && { pausedMs: d.pausedMs }),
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
