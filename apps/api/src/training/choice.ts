import {
  type LastPerformance,
  type PlannedSession,
  TEMPLATES,
  type TemplateKey,
} from "@forge/engine";

/**
 * The slot to plan when the lifter chose one: `slot` (a row tapped on Tuần này, or the session
 * after a skipped one), else the queue's own `offered`. A skip names the session it skipped
 * (`from`): once the queue no longer offers that one (a session was done since, here or on another
 * phone), the skip means nothing and the queue's own slot stands. Null for a slot the programme
 * does not have.
 * ponytail: the skip lives on the phone that made it and comes in with each request; the queue
 * itself moves only when a session is done. Upgrade path: a skipped-slot column on programs.
 */
export function chosenSlot(
  templateKey: TemplateKey,
  offered: string,
  slot: string | undefined,
  from: string | undefined,
): string | null {
  if (slot === undefined) return offered;
  if (!TEMPLATES[templateKey].slots.some((s) => s.key === slot)) return null;
  return from !== undefined && from !== offered ? offered : slot;
}

/**
 * Each planned set with the reps done on it last time (PlannedSet.lastReps), where it is planned
 * at that same load: the best guess of today's reps, so the reps field starts right more often
 * than the bottom of the range would. A set past the last one logged takes the last one's. A load
 * that changed (a step up, a cut, a lighter week) starts over from the range, so it gets none.
 */
export function withLastReps(
  plan: PlannedSession,
  last: ReadonlyMap<string, LastPerformance>,
): PlannedSession {
  return {
    ...plan,
    exercises: plan.exercises.map((e) => {
      const done = (last.get(e.exerciseId)?.sets ?? [])
        .filter((l) => !l.isWarmup)
        .sort((a, b) => a.setIndex - b.setIndex);
      const tail = done.at(-1);
      if (!tail) return e;
      return {
        ...e,
        sets: e.sets.map((s, i) => {
          const was = done.find((l) => l.setIndex === i) ?? tail;
          if (was.loadKg !== s.loadKg) return s;
          const [lo, hi] = s.targetReps;
          return { ...s, lastReps: Math.min(hi, Math.max(lo, was.reps)) };
        }),
      };
    }),
  };
}
