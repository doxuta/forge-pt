import data from "./guide.json" with { type: "json" };

/**
 * How to do an exercise beyond its cuesVi: set-up, common mistakes ("mistake: fix"), breathing and
 * one safety line. Drafted 2026-10-29 from general coaching knowledge, not translated from any
 * source; no numbers (reps, sets and loads come from the plan). The En fields say the same in
 * English, line for line, and `cuesEn` the exercise's cuesVi (exercises.json is generated, so the
 * English cues live here); apps/web/src/i18n/en/content.ts pairs them up for t().
 */
export type ExerciseGuide = {
  setupVi: string[];
  mistakesVi: string[];
  breathingVi: string;
  safetyVi: string;
  setupEn?: string[];
  mistakesEn?: string[];
  breathingEn?: string;
  safetyEn?: string;
  cuesEn?: string[];
};

const GUIDES: Readonly<Record<string, ExerciseGuide>> = data;

/** Shown under every guide. */
export const GUIDE_FOOTER_VI = "Đau nhói ở khớp (khác với mỏi cơ) thì dừng hiệp và bấm Báo đau.";

export const guideFor = (exerciseId: string): ExerciseGuide | null => GUIDES[exerciseId] ?? null;
