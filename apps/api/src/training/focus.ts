import {
  allocateFocus,
  type BuildSessionInput,
  type FocusView,
  type FollowHistory,
  type FollowUp,
  focusCandidates,
  focusDose,
  focusExcluded,
  focusTarget,
  focusWeekAt,
  followFocus,
  type GirthLog,
  type InBodyScan,
  lagSignals,
  localMidnight,
  type Muscle,
  nextFocusExercise,
  type PlannedSession,
  placementOrder,
  projectWeek,
  replayFocus,
  type SetLog,
  type Sex,
  type Site,
  TEMPLATES,
  weekStartLocal,
} from "@forge/engine";

/** What `focusFor` reads, all of it already loaded (addendum §11.1). */
export interface FocusInput {
  today: string;
  /** This week's Monday: the dose is read from the days before it, so it holds all week. */
  monday: string;
  /** Every Monday from the program's first week to this one, oldest first. */
  mondays: readonly string[];
  profile: {
    sex: Sex;
    heightCm: number;
    focusMuscles: readonly Muscle[] | null;
    focusSince: string | null;
  };
  scans: readonly InBodyScan[];
  girths: Partial<Record<Site, readonly GirthLog[]>>;
  /** The neutral input of §7.1 at the profile's minutes. */
  neutral: BuildSessionInput;
  basePlanned: Partial<Record<Muscle, number>>;
  /** Done sessions of the 14 days before `monday`, with their plans and logs. */
  recent: ReadonlyArray<{ plan: PlannedSession; logs: readonly SetLog[] }>;
  sickWithin7: boolean;
  hardTwoOfThree: boolean;
  sleepMean7: number | null;
  /** §8's history, loaded on a gain goal once a block can be 8 weeks old; else no follow-up. */
  follow?: FollowHistory;
}

/** Each slot's focus item for `muscle` (`${slot}:focus:${m}`) in this template. */
export const focusItems = (templateKey: BuildSessionInput["templateKey"], muscle: Muscle) =>
  TEMPLATES[templateKey].slots.map((s) => `${s.key}:focus:${muscle}`);

/**
 * The week's priority muscles (addendum §6.3, §11.1): the mode from the profile (null = Forge
 * replays its choice, [] = off, else the owner's), placed in the order of today's evidence, each at
 * its dose, into the spare minutes of the neutral week.
 */
export function focusFor(x: FocusInput): FocusView {
  const { sex, heightCm, focusMuscles, focusSince } = x.profile;
  const lag = lagSignals({ ...x, sex, heightCm });
  const mode = focusMuscles === null ? "auto" : focusMuscles.length === 0 ? "off" : "owner";
  const excluded = focusExcluded(x.neutral.catalog, x.neutral.equipment);
  const weekAt = focusWeekAt({ ...x, sex, heightCm, excluded });
  const applied =
    mode === "auto"
      ? replayFocus(x.mondays, weekAt).muscles
      : (focusMuscles ?? []).map((muscle) => ({ muscle, since: focusSince ?? x.today }));
  // Forge saw the owner's pick lag: a point from the data before `since` or before a later Monday.
  const sawLag = (m: Muscle, since: string) =>
    [since, ...x.mondays.filter((d) => d > since)].some((d) => (weekAt(d).points.get(m) ?? 0) >= 1);
  const order = placementOrder(lag.points, x.basePlanned);
  const sorted = [...applied].sort((a, b) => order(a.muscle, b.muscle));
  const dose = new Map(
    sorted.map(({ muscle }) => [muscle, focusDose({ ...x, muscle })] as [Muscle, 2 | 4]),
  );
  // §8: the judgment and the ladder, replayed from each block's first Monday.
  const { level, catalog, equipment, templateKey } = x.neutral;
  const follows = x.follow
    ? followFocus(x.follow, {
        monday: x.monday,
        muscles: sorted.map(({ muscle, since }) => ({
          muscle,
          since: weekStartLocal(localMidnight(since)),
          target: focusTarget(level, x.basePlanned[muscle]),
        })),
      })
    : new Map<Muscle, FollowUp>();
  // Step 6: at the cap, the focus exercise after the one trained before the last swap, in
  // focusRank order; the builder keeps it in every slot (lastExerciseForItem), and a first time
  // starts with a calibration set.
  const swappedTo = new Map<Muscle, string>();
  const inWeek = new Set(
    ![...follows.values()].some((f) => f.ladder.swaps > 0)
      ? []
      : projectWeek(
          x.neutral,
          TEMPLATES[templateKey].slots.map((sl) => sl.key),
        ).flatMap((p) => p.exercises.map((e) => e.exerciseId)),
  );
  for (const [m, f] of follows) {
    const at = f.ladder.stepAt;
    if (f.ladder.swaps === 0 || at === null) continue;
    const last = (x.follow?.focusSets[m] ?? []).filter((t) => t.day < at).at(-1);
    const id = nextFocusExercise(catalog, equipment, m, last?.exerciseId ?? null, inWeek);
    if (id) swappedTo.set(m, id);
  }
  const keep = new Map(x.neutral.lastExerciseForItem);
  for (const [m, id] of swappedTo) for (const k of focusItems(templateKey, m)) keep.set(k, id);
  const { placements, rows } = allocateFocus({
    input: { ...x.neutral, lastExerciseForItem: keep },
    focus: sorted.map((f) => f.muscle),
    dose,
    extra: new Map([...follows].map(([m, f]) => [m, f.ladder.extra])),
  });
  const muscles = sorted.map(({ muscle, since }, i) => {
    const row = rows[i] as (typeof rows)[number];
    const points = lag.points.get(muscle) ?? 0;
    const f = follows.get(muscle);
    return {
      muscle,
      source: mode === "owner" ? ("owner" as const) : ("auto" as const),
      since,
      dose: dose.get(muscle) ?? 2,
      base: row.base,
      target: row.target,
      planned: row.planned,
      unmet: row.unmet,
      points,
      signals: lag.signals.filter((s) => s.muscle === muscle),
      caughtUp:
        mode === "owner" &&
        points <= 0 &&
        lag.read.has(muscle) &&
        !lag.pending.some((p) => p.muscle === muscle) &&
        lag.lastMeasured !== null &&
        lag.lastMeasured > since &&
        sawLag(muscle, since),
      follow: f ? { ...f, exerciseId: swappedTo.get(muscle) ?? null } : null,
    };
  });
  return {
    mode,
    muscles,
    candidates: focusCandidates(lag, x.basePlanned).filter(
      (c) => !applied.some((f) => f.muscle === c.muscle),
    ),
    pending: lag.pending,
    placements,
    excluded: [...excluded],
  };
}
