import {
  allocateFocus,
  type BuildSessionInput,
  type FocusView,
  focusCandidates,
  focusDose,
  focusExcluded,
  focusWeekAt,
  type GirthLog,
  type InBodyScan,
  lagSignals,
  type Muscle,
  type PlannedSession,
  placementOrder,
  replayFocus,
  type SetLog,
  type Sex,
  type Site,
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
}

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
  const { placements, rows } = allocateFocus({
    input: x.neutral,
    focus: sorted.map((f) => f.muscle),
    dose,
  });
  const muscles = sorted.map(({ muscle, since }, i) => {
    const row = rows[i] as (typeof rows)[number];
    const points = lag.points.get(muscle) ?? 0;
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
