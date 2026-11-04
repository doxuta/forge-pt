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
    /** Known disease, regular exerciser, no clearance yet: moderate intensity only (RIR >= 3, no plyo). */
    moderateOnly: boolean;
    startNovice: boolean;
  };
}

/**
 * ACSM 2015 screening (Riebe 2015): symptoms, or known disease without regular exercise, need a
 * doctor's clearance first; a regular exerciser with known disease and no symptoms stays at moderate
 * intensity until cleared. `attestedClearance` is the user's own "my doctor agreed".
 */
export function screen(a: ScreeningAnswers, attestedClearance: boolean): ScreeningResult {
  // Insulin or a sulfonylurea means diagnosed diabetes, whatever the question on known disease got.
  const disease = a.knownDisease || a.insulinOrSulfonylurea;
  const needsDoctor = a.symptoms || (disease && !a.exercisesRegularly);
  const limits = {
    noCalorieDeficit: a.pregnantOrBreastfeeding,
    deficitCapMild: a.insulinOrSulfonylurea && !attestedClearance,
    noHighProtein: a.kidneyDisease,
    moderateOnly: disease && a.exercisesRegularly && !a.symptoms && !attestedClearance,
    startNovice: !a.exercisesRegularly,
  };
  // `!(age >= 18)` also blocks NaN; adults only, clearance never lifts it.
  if (!(a.age >= 18)) return { status: "blocked", limits };
  return { status: needsDoctor && !attestedClearance ? "see_doctor" : "clear", limits };
}
