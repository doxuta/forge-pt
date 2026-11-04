import type { Exercise } from "./domain.ts";

const KG_PATTERN = /^\d{1,3}([.,]\d{1,2})?$/;
/** The heaviest load a set can log (parseKg, set.log): no plan may ask for more. */
export const MAX_KG = 500;

/** A number as Vietnamese users read it, with a decimal comma: 62.5 → "62,5". Used for every number shown. */
export const formatNumberVi = (n: number): string => String(n).replace(".", ",");

/**
 * `x` cut (never rounded up) to `digits` decimals, for a number shown next to a cut-off: every
 * cut-off with that many decimals then reads the same on the shown value as on the raw one.
 * toPrecision first: 0.57 * 100 is 56.99999…, which must stay 0.57.
 */
export const floorTo = (x: number, digits: number): number =>
  Math.floor(Number((x * 10 ** digits).toPrecision(12))) / 10 ** digits;

/** Parses a user-typed weight in kg ("62,5" and "62.5" both work). Returns null unless 0 < kg <= 500. */
export function parseKg(input: string): number | null {
  const text = input.trim();
  if (!KG_PATTERN.test(text)) return null;
  const kg = Number(text.replace(",", "."));
  return kg > 0 && kg <= MAX_KG ? kg : null;
}

/** Snaps a load to the machine/plate increment. The 1e-9 absorbs float noise such as 22.999999999999996. */
export function roundToIncrement(
  kg: number,
  incrementKg: number,
  mode: "down" | "nearest",
): number {
  const steps = kg / incrementKg + 1e-9;
  const snapped = (mode === "down" ? Math.floor(steps) : Math.round(steps)) * incrementKg;
  return Math.round(snapped * 100) / 100;
}

/** The empty Olympic bar. */
const BAR_KG = 20;
/**
 * A cut rounded down may take off up to this many times the share it meant to (spec: 1.5). So 10 %
 * off a 35 kg bench rounds down to 30 kg (14.3 %, 1/0.7 times the share). A bound under 1/0.7 would
 * give the nearest step there, 32.5 kg, and also 30 kg instead of 25 for 20 % off 35 kg on a 5 kg
 * stack (the 28+ day break ramp).
 */
const CUT_OVERSHOOT = 1.5;

/** Lightest load a planned change may give after `lastKg`: the empty bar, once a barbell lift used it. */
export const minLoadKg = (ex: Pick<Exercise, "equipment">, lastKg: number | null): number =>
  ex.equipment.includes("barbell") && lastKg !== null && lastKg >= BAR_KG ? BAR_KG : 0;

/**
 * A planned cut of `share` (0.1 = 10 % lighter) on the exercise's steps: rounded down, unless that
 * takes off more than CUT_OVERSHOOT times the share; then the nearest step, which can be `kg`
 * itself (the cut is too small for the step, so the load holds). Never under one step nor
 * `minLoadKg`.
 */
export function cutLoad(
  kg: number,
  share: number,
  ex: Pick<Exercise, "equipment" | "incrementKg">,
): number {
  const target = kg * (1 - share);
  const down = roundToIncrement(target, ex.incrementKg, "down");
  const snapped =
    kg - down > kg * share * CUT_OVERSHOOT + 1e-9
      ? Math.min(kg, roundToIncrement(target, ex.incrementKg, "nearest"))
      : down;
  return Math.max(snapped, Math.min(kg, ex.incrementKg), minLoadKg(ex, kg));
}
