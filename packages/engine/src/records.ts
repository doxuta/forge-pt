import type { Exercise, SetLog } from "./domain.ts";
import { estimateE1rm, withoutTypos } from "./e1rm.ts";

export type RecordKind = "e1rm" | "load" | "reps" | "seconds";

export interface PersonalBest {
  exerciseId: string;
  kind: RecordKind;
  value: number;
}

/**
 * Smallest gain that counts as a new record, per kind (kg for e1rm/load, reps, seconds). Seconds take
 * a coarse 5 s (code-exercises.txt b2.5): one second more would be a "Kỷ lục mới" nearly every time.
 */
const MIN_GAIN: Record<RecordKind, number> = { e1rm: 0.5, load: 0.01, reps: 1, seconds: 5 };
/** Absorbs float noise from computed e1RMs so an exact 0.5 kg gain still counts. */
const EPSILON = 1e-9;

function maxOf(values: number[]): number | null {
  return values.length > 0 ? Math.max(...values) : null;
}

/**
 * Best working-set result for one exercise. `sets` must all belong to `ex`.
 * e1rm: highest e1RM of sets with at least 1 rep (null RIR counts as 0); load: heaviest set inside the rep range;
 * reps: most reps; seconds: a hold's longest set (spec §4.7; a carry moves by load, so its record is
 * "load", the heaviest set held for the range's bottom); plyometrics have no record.
 */
export function bestOf(ex: Exercise, sets: SetLog[]): PersonalBest | null {
  if (ex.pattern === "plyometric") return null;
  const working = withoutTypos(sets).filter((s) => !s.isWarmup);
  let kind: RecordKind;
  let value: number | null;
  if (ex.loadType === "bodyweight") {
    kind = ex.measure === "seconds" ? "seconds" : "reps";
    value = maxOf(working.map((s) => s.reps));
  } else if (ex.e1rmEligible) {
    kind = "e1rm";
    value = maxOf(
      working.flatMap((s) => {
        // A 0-rep set is a missed lift: estimateE1rm would return its load as the 1RM.
        const e1rm =
          s.loadKg === null || s.reps < 1 ? null : estimateE1rm(s.loadKg, s.reps, s.rir ?? 0);
        return e1rm === null ? [] : [e1rm];
      }),
    );
  } else {
    kind = "load";
    value = maxOf(
      working.flatMap((s) => (s.loadKg !== null && s.reps >= ex.repRange[0] ? [s.loadKg] : [])),
    );
  }
  return value === null ? null : { exerciseId: ex.id, kind, value };
}

/** One best per exercise that has one; sets of exercises missing from the catalog are skipped. */
export function bestsFrom(
  catalog: (id: string) => Exercise | undefined,
  sets: SetLog[],
): PersonalBest[] {
  const byExercise = new Map<string, SetLog[]>();
  for (const s of sets) {
    const group = byExercise.get(s.exerciseId);
    if (group) group.push(s);
    else byExercise.set(s.exerciseId, [s]);
  }
  const bests: PersonalBest[] = [];
  for (const [id, group] of byExercise) {
    const ex = catalog(id);
    const best = ex ? bestOf(ex, group) : null;
    if (best) bests.push(best);
  }
  return bests;
}

/** True when `next` beats an existing `prev` of the same exercise and kind; a first time is not a record. */
export function isNewRecord(prev: PersonalBest | undefined, next: PersonalBest): boolean {
  if (!prev || prev.exerciseId !== next.exerciseId || prev.kind !== next.kind) return false;
  return next.value - prev.value >= MIN_GAIN[next.kind] - EPSILON;
}
