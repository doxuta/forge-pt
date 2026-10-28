import { JUNK_SET_RIR, MINOR_VOLUME_BAND, VOLUME_BAND } from "./constants.ts";
import type { Exercise, Level, Muscle, PlannedSession, SetLog } from "./domain.ts";

type Volume = Partial<Record<Muscle, number>>;

// Primary muscles earn 1.0 of a set, secondary muscles 0.5.
function credit(volume: Volume, exercise: Exercise, sets: number): void {
  for (const m of exercise.primary) volume[m] = (volume[m] ?? 0) + sets;
  for (const m of exercise.secondary) volume[m] = (volume[m] ?? 0) + sets * 0.5;
}

// Counts logged working sets completed in [from, to). Warm-ups, sets at RIR >= JUNK_SET_RIR,
// plyometrics and unknown exercises do not count; a null RIR counts.
export function fractionalSetsFromLogs(
  sets: SetLog[],
  byId: (id: string) => Exercise | undefined,
  from: Date,
  to: Date,
): Volume {
  const volume: Volume = {};
  for (const s of sets) {
    if (s.isWarmup || (s.rir !== null && s.rir >= JUNK_SET_RIR)) continue;
    const at = new Date(s.completedAt).getTime();
    if (!(at >= from.getTime() && at < to.getTime())) continue;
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

export function volumeBand(level: Level, kind: "major" | "minor"): { min: number; max: number } {
  const [min, max] = kind === "major" ? VOLUME_BAND[level] : MINOR_VOLUME_BAND[level];
  return { min, max };
}
