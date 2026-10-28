const KG_PATTERN = /^\d{1,3}([.,]\d{1,2})?$/;
const MAX_KG = 500;

/** A number as Vietnamese users read it, with a decimal comma: 62.5 → "62,5". Used for every number shown. */
export const formatNumberVi = (n: number): string => String(n).replace(".", ",");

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
