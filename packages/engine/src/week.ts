import { type BuildSessionInput, buildSession } from "./builder.ts";
import {
  type Exercise,
  type Level,
  MAJOR_MUSCLES,
  MINOR_MUSCLES,
  type Muscle,
  type PlannedSession,
  type Reason,
  type SetLog,
  type TemplateKey,
} from "./domain.ts";
import type { StallAction } from "./fatigue.ts";
import type { ProgrammeSuggestion } from "./programme.ts";
import { nextSlotKey } from "./queue.ts";
import { isLowerPlyo } from "./substitution.ts";
import { daysBetween, localDate, weekStartLocal } from "./time.ts";
import { fractionalSetsFromLogs, fractionalSetsFromPlans, volumeBand } from "./volume.ts";

// Muscles without a weekly band; shown only when they carry volume (domain.ts union order).
const OTHER_MUSCLES = [
  "front_delts",
  "forearms",
  "adductors",
  "lower_back",
] as const satisfies readonly Muscle[];

/**
 * The next `count` slots in queue order, starting with `next`. A slot swapped in by
 * `sport.no_heavy_lower` does not advance the cycle, so the pointer stays on `cycleSlotKey`.
 */
export function projectSlots(x: {
  templateKey: TemplateKey;
  cycleSlotKey: string | null;
  next: { slotKey: string; reasons: Reason[] };
  count: number;
  now: Date;
}): string[] {
  const keys: string[] = [];
  let pointer = x.next.reasons.some((r) => r.ruleId === "sport.no_heavy_lower")
    ? x.cycleSlotKey
    : x.next.slotKey;
  for (let i = 0; i < x.count; i++) {
    const slotKey =
      i === 0
        ? x.next.slotKey
        : nextSlotKey({
            templateKey: x.templateKey,
            cycleSlotKey: pointer,
            lastHeavySportEndedAt: null,
            now: x.now,
          }).slotKey;
    keys.push(slotKey);
    if (i > 0) pointer = slotKey; // the first slot leaves the initial pointer as is
  }
  return keys;
}

/** Sessions still worth planning: the target left, capped by local days left this week (today included). */
export function slotsLeft(x: { slots: number; done: number; now: Date }): number {
  const daysLeft = 7 - daysBetween(weekStartLocal(x.now), localDate(x.now));
  return Math.min(Math.max(0, x.slots - x.done), daysLeft);
}

/** Builds the given slots in order; only the first session sees the real sport and jump gaps. */
export function projectWeek(
  input: BuildSessionInput,
  slotKeys: readonly string[],
): PlannedSession[] {
  const plans: PlannedSession[] = [];
  let plyo = input.plyoSessionsThisWeek;
  const byId = new Map(input.catalog.map((e) => [e.id, e]));
  slotKeys.forEach((slotKey, i) => {
    const plan = buildSession({
      ...input,
      slotKey,
      plyoSessionsThisWeek: plyo,
      hoursSinceLastSport: i === 0 ? input.hoursSinceLastSport : null,
      hoursSinceLastPlyo: i === 0 ? input.hoursSinceLastPlyo : null,
    });
    // The week's cap counts lower-body jump blocks only (spec §4.10).
    if (plan.exercises.some((e) => isLowerPlyo(byId.get(e.exerciseId)))) plyo++;
    plans.push(plan);
  });
  return plans;
}

export interface WeekVolumeRow {
  muscle: Muscle;
  done: number;
  planned: number;
  min: number | null;
  max: number | null;
  /** A focus muscle this week (addendum §11.3): its weekly target. */
  focus?: { target: number };
}

export function weekVolume(x: {
  logs: SetLog[];
  plans: PlannedSession[];
  byId: (id: string) => Exercise | undefined;
  level: Level;
  /** The week's focus muscles and their targets (FocusView.muscles). */
  focus?: ReadonlyArray<{ muscle: Muscle; target: number }>;
}): WeekVolumeRow[] {
  const done = fractionalSetsFromLogs(x.logs, x.byId);
  const planned = fractionalSetsFromPlans(x.plans, x.byId);
  const banded = (muscles: readonly Muscle[], kind: "major" | "minor"): WeekVolumeRow[] =>
    muscles.map((muscle) => ({
      muscle,
      done: done[muscle] ?? 0,
      planned: planned[muscle] ?? 0,
      ...volumeBand(x.level, kind),
    }));
  const others: WeekVolumeRow[] = OTHER_MUSCLES.filter(
    (m) => (done[m] ?? 0) > 0 || (planned[m] ?? 0) > 0,
  ).map((muscle) => ({
    muscle,
    done: done[muscle] ?? 0,
    planned: planned[muscle] ?? 0,
    min: null,
    max: null,
  }));
  return [...banded(MAJOR_MUSCLES, "major"), ...banded(MINOR_MUSCLES, "minor"), ...others].map(
    (row) => {
      const f = x.focus?.find((m) => m.muscle === row.muscle);
      return f ? { ...row, focus: { target: f.target } } : row;
    },
  );
}

export interface WeekSession {
  /** The stored session (done or abandoned), for its detail page; absent for a planned one. */
  id?: string;
  slotKey: string;
  nameVi: string;
  status: "done" | "abandoned" | "planned";
  day: string | null;
  minutes: number;
  /** The session's first exercise, for its photo on Tuần; absent for a plan without one. */
  firstExerciseId?: string;
  /** Its plyometric and core lifts (blockIds); absent when none, or in a copy saved before E1. */
  plyoIds?: string[];
  coreIds?: string[];
}

/**
 * The plyometric and core lifts among `ids`, each once, in order: the session card's and Tuần's
 * "Plyometrics: …" and "Core: …" rows (spec §4.1). An id missing from the catalog is in neither.
 */
export function blockIds(
  ids: readonly string[],
  byId: (id: string) => Exercise | undefined,
): { plyo: string[]; core: string[] } {
  const unique = [...new Set(ids)];
  const of = (pattern: Exercise["pattern"]) => unique.filter((id) => byId(id)?.pattern === pattern);
  return { plyo: of("plyometric"), core: of("core") };
}

/** A main lift the stall rule acted on (spec §7.7): reduce, swap, or keep (flat on a cut). */
export interface WeekStall {
  itemKey: string;
  exerciseId: string;
  nameVi: string;
  action: StallAction;
  reason: Reason;
}
export interface WeekOverview {
  weekStart: string;
  sessions: WeekSession[];
  volume: WeekVolumeRow[];
  deload: Reason | null;
  /** Empty during a deload week, when the stall rule is paused. */
  stalls: WeekStall[];
  weekTarget: number;
  templateSlots: number;
  /** The week's jumps, done plus planned (plyoContacts); absent in a copy saved before E1. */
  plyoContacts?: [number, number];
  /** The programme's template, to name and order its slots; absent in an older saved copy. */
  templateKey?: TemplateKey;
  /**
   * The slot the queue itself offers next. The planned rows start there unless the request named
   * a skip that still stands (?slot=&from=); absent in an older saved copy.
   */
  offered?: string;
  /** A programme of fewer days to offer (suggestProgramme); absent when there is none. */
  programme?: ProgrammeSuggestion;
}
