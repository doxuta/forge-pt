import { MODERATE_LIFT } from "./constants.ts";
import { addDays, daysBetween, localDate, weekStartLocal } from "./time.ts";

/** Onboarding safety answers (ACSM 2015 pre-participation logic, asked in Forge's own words). */
export interface ScreeningAnswers {
  age: number;
  /** Planned, structured exercise >= 30 min at moderate intensity, >= 3 days/week, for 3 months. */
  exercisesRegularly: boolean;
  /** Known cardiovascular, metabolic or renal disease. */
  knownDisease: boolean;
  /** Chest pain, unusual breathlessness, dizziness or fainting. */
  symptoms: boolean;
  pregnantOrBreastfeeding: boolean;
  insulinOrSulfonylurea: boolean;
  kidneyDisease: boolean;
}

export interface ScreeningResult {
  status: "clear" | "see_doctor" | "blocked";
  limits: {
    noCalorieDeficit: boolean;
    deficitCapMild: boolean;
    noHighProtein: boolean;
    /**
     * Moderate intensity only (RIR >= 3, no plyo): known disease, regular exerciser, no clearance
     * yet; or not a regular exerciser who needed the doctor, cleared or not.
     */
    moderateOnly: boolean;
    startNovice: boolean;
  };
}

/**
 * ACSM 2015 screening (Riebe 2015): symptoms, or known disease without regular exercise, need a
 * doctor's clearance first, and without regular exercise the clearance opens light to moderate
 * intensity, not all of it; a regular exerciser with known disease and no symptoms stays at moderate
 * intensity until cleared. `attestedClearance` is the user's own "my doctor agreed". The cleared
 * non-exerciser's limit ends by moderateLimitLifted, read from the log; the rest stays as answered.
 */
export function screen(a: ScreeningAnswers, attestedClearance: boolean): ScreeningResult {
  // Insulin or a sulfonylurea means diagnosed diabetes, and kidney disease is the renal disease
  // ACSM counts as known disease, whatever the question on known disease got.
  const disease = a.knownDisease || a.insulinOrSulfonylurea || a.kidneyDisease;
  const needsDoctor = a.symptoms || (disease && !a.exercisesRegularly);
  const limits = {
    noCalorieDeficit: a.pregnantOrBreastfeeding,
    deficitCapMild: a.insulinOrSulfonylurea && !attestedClearance,
    noHighProtein: a.kidneyDisease,
    moderateOnly: a.exercisesRegularly
      ? disease && !a.symptoms && !attestedClearance
      : disease || a.symptoms,
    startNovice: !a.exercisesRegularly,
  };
  // `!(age >= 18)` also blocks NaN; adults only, clearance never lifts it.
  if (!(a.age >= 18)) return { status: "blocked", limits };
  return { status: needsDoctor && !attestedClearance ? "see_doctor" : "clear", limits };
}

const ANSWER_FLAGS = [
  "exercisesRegularly",
  "knownDisease",
  "symptoms",
  "pregnantOrBreastfeeding",
  "insulinOrSulfonylurea",
  "kidneyDisease",
] as const;

/**
 * A stored screening row as today's rules read it: screen() again on its answers and its clearance
 * (attestedAt set), so a rule change reaches rows answered before it without asking again (kidney
 * disease counting as known disease: see_doctor or moderate only). Null when the stored answers do
 * not parse: the caller keeps what the row stored.
 */
export function rescreen(row: {
  answers: unknown;
  attestedAt: Date | null;
}): ScreeningResult | null {
  const a = row.answers as Record<string, unknown> | null;
  if (
    typeof a !== "object" ||
    a === null ||
    typeof a.age !== "number" ||
    !ANSWER_FLAGS.every((k) => typeof a[k] === "boolean")
  )
    return null;
  return screen(a as unknown as ScreeningAnswers, row.attestedAt !== null);
}

/**
 * ACSM's "gradually progress as tolerated" for a cleared non-exerciser, computed so nothing is
 * stored: enough of the last whole weeks with enough finished sessions, and no new pain lately. It
 * only moves on a Monday or with a pain report, never mid-week by a session's date.
 */
export function moderateLimitLifted(x: {
  sessionDays: readonly string[];
  painDays: readonly string[];
  at: Date;
}): boolean {
  const today = localDate(x.at);
  const monday = weekStartLocal(x.at);
  const from = addDays(monday, -7 * MODERATE_LIFT.weeks);
  const perWeek = new Map<number, number>();
  for (const d of x.sessionDays) {
    if (d < from || d >= monday) continue;
    const week = Math.floor(daysBetween(from, d) / 7);
    perWeek.set(week, (perWeek.get(week) ?? 0) + 1);
  }
  const regular = [...perWeek.values()].filter((n) => n >= MODERATE_LIFT.sessionsPerWeek).length;
  const pain = x.painDays.some(
    (d) => d <= today && daysBetween(d, today) < MODERATE_LIFT.painFreeDays,
  );
  return regular >= MODERATE_LIFT.regularWeeks && !pain;
}
