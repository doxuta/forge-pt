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
 * intensity until cleared. `attestedClearance` is the user's own "my doctor agreed".
 *
 * ponytail: ACSM lets the cleared non-exerciser "gradually progress as tolerated"; nothing lifts
 * moderateOnly yet, which is stricter than ACSM. Upgrade path: lift it in assemble.ts once the log
 * meets the definition of regular on ScreeningAnswers.exercisesRegularly (owner's call).
 */
export function screen(a: ScreeningAnswers, attestedClearance: boolean): ScreeningResult {
  const needsDoctor = a.symptoms || (a.knownDisease && !a.exercisesRegularly);
  const limits = {
    noCalorieDeficit: a.pregnantOrBreastfeeding,
    deficitCapMild: a.insulinOrSulfonylurea && !attestedClearance,
    noHighProtein: a.kidneyDisease,
    moderateOnly: a.exercisesRegularly
      ? a.knownDisease && !a.symptoms && !attestedClearance
      : a.knownDisease || a.symptoms,
    startNovice: !a.exercisesRegularly,
  };
  // `!(age >= 18)` also blocks NaN; adults only, clearance never lifts it.
  if (!(a.age >= 18)) return { status: "blocked", limits };
  return { status: needsDoctor && !attestedClearance ? "see_doctor" : "clear", limits };
}
