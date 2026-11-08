import { JUNK_SET_RIR, MINOR_VOLUME_BAND, VOLUME_BAND } from "./constants.ts";
import type { Exercise, Level, Muscle, PlannedSession, SetLog } from "./domain.ts";
import { isLowerPlyo } from "./substitution.ts";

type Volume = Partial<Record<Muscle, number>>;

// Primary muscles earn 1.0 of a set, secondary muscles 0.5.
function credit(volume: Volume, exercise: Exercise, sets: number): void {
  for (const m of exercise.primary) volume[m] = (volume[m] ?? 0) + sets;
  for (const m of exercise.secondary) volume[m] = (volume[m] ?? 0) + sets * 0.5;
}

// Counts the logged working sets given. Warm-ups, sets at RIR >= JUNK_SET_RIR, plyometrics and
// unknown exercises do not count; a null RIR counts. The caller picks the sets by the week their
// session started in, as the streak counts it: a Sunday session's sets past midnight are its week's.
export function fractionalSetsFromLogs(
  sets: SetLog[],
  byId: (id: string) => Exercise | undefined,
): Volume {
  const volume: Volume = {};
  for (const s of sets) {
    if (s.isWarmup || (s.rir !== null && s.rir >= JUNK_SET_RIR)) continue;
    const exercise = byId(s.exerciseId);
    if (!exercise || exercise.pattern === "plyometric") continue;
    credit(volume, exercise, 1);
  }
  return volume;
}

// Counts planned sets across sessions. Plyometrics do not count toward muscle volume.
export function fractionalSetsFromPlans(
  plans: PlannedSession[],
  byId: (id: string) => Exercise | undefined,
): Volume {
  const volume: Volume = {};
  for (const plan of plans) {
    for (const item of plan.exercises) {
      const exercise = byId(item.exerciseId);
      if (!exercise || exercise.pattern === "plyometric") continue;
      credit(volume, exercise, item.sets.length);
    }
  }
  return volume;
}

/**
 * The week's jumps (spec §4.1): reps logged on lower-body plyometrics (warm-ups out; a chest pass
 * lands no one, spec §4.10), plus each planned lower plyo set's target reps, as [low, high] since a plan gives a range. Unknown exercises do not count.
 * ponytail: a one-leg rep (lateral-bound, split-squat-jump) counts once, not once per leg. Upgrade
 * path: a `contactsPerRep` catalog field, absent = 1 (code-exercises.txt c).
 */
export function plyoContacts(
  logs: SetLog[],
  plans: PlannedSession[],
  byId: (id: string) => Exercise | undefined,
): [number, number] {
  const plyo = (id: string) => isLowerPlyo(byId(id));
  const done = logs.reduce((n, s) => (!s.isWarmup && plyo(s.exerciseId) ? n + s.reps : n), 0);
  let [low, high] = [done, done];
  for (const item of plans.flatMap((p) => p.exercises))
    if (plyo(item.exerciseId))
      for (const s of item.sets) {
        low += s.targetReps[0];
        high += s.targetReps[1];
      }
  return [low, high];
}

export function volumeBand(level: Level, kind: "major" | "minor"): { min: number; max: number } {
  const [min, max] = kind === "major" ? VOLUME_BAND[level] : MINOR_VOLUME_BAND[level];
  return { min, max };
}
