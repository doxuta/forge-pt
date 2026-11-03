// Food logging. The dish store is versioned content (@forge/content/foods); everything here is
// pure, so the web and the API compute the same numbers.

export const FOOD_SIZES = ["S", "M", "L"] as const;
export type FoodSize = (typeof FOOD_SIZES)[number];

/** `source` of every dish nobody has checked against an open source with grams. */
export const FOOD_ESTIMATE_SOURCE = "Ước tính (Claude), chưa kiểm chứng";

/** Quantity rules shared by the outbox op, the table check and the AI reply check. */
export const FOOD_QTY = { min: 0.5, max: 10, step: 0.5 } as const;

export type FoodNutrients = { kcal: number; proteinG: number; fatG: number; carbG: number };

/** What nutrientsFor needs from a dish: the numbers of size M, quantity 1, and the size factors. */
export type FoodBase = FoodNutrients & { sizes: Record<FoodSize, number> };

/** One dish the AI or the search picked, before the user confirms it. */
export type FoodPick = { foodId: string; size: FoodSize; quantity: number };

/**
 * One logged line. For a store dish the server recomputes name and numbers from the store. For a
 * custom entry (foodId null, size null) the numbers are the line total as typed: they are never
 * multiplied by `quantity`.
 */
export type FoodLogItem = {
  id: string;
  loggedAt: string;
  foodId: string | null;
  name: string;
  size: FoodSize | null;
  quantity: number;
  kcal: number;
  proteinG: number;
  fatG: number | null;
  carbG: number | null;
  /** From the store with verified=false, or an AI estimate of a dish the store lacks: "khoảng". */
  estimate: boolean;
};

/** A "Món quen" chip: everything a new food.log needs except id and time. */
export type RecentFood = Omit<FoodLogItem, "id" | "loggedAt">;

export type FoodTotals = FoodNutrients & { approx: boolean };
export type FoodToday = { day: string; items: FoodLogItem[]; totals: FoodTotals };
export type FoodRecent = { items: RecentFood[] };
/**
 * A dish the store does not have, as the AI estimated it for the portion it assumed ("1 đĩa ~350
 * g"). Logged as a custom line with estimate=true; the user may change the numbers first.
 */
export type FoodEstimate = {
  name: string;
  portion: string;
  kcal: number;
  proteinG: number;
  fatG: number;
  carbG: number;
};
/** `estimates` only on an AI answer that has some. */
export type FoodParse = { source: "ai" | "search"; items: FoodPick[]; estimates?: FoodEstimate[] };

/** Lowercase, no diacritics, đ → d (NFD does not split đ), single spaces: "Phở Bò" → "pho bo". */
export function normalizeVi(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/\s+/g, " ")
    .trim();
}

/** Rounds to the 0.5 step; null below half a serving (or not a number), 10 above 10. */
export function toQuantity(n: number): number | null {
  if (!Number.isFinite(n)) return null;
  const q = Math.round(n / FOOD_QTY.step) * FOOD_QTY.step;
  return q < FOOD_QTY.min ? null : Math.min(q, FOOD_QTY.max);
}

// Normalized unit words. Dropped only right after an amount: "cái" (unit) and "cải" (greens) are
// both "cai", so "cải xào" must keep its first word.
const UNITS = new Set([
  "to",
  "dia",
  "chen",
  "bat",
  "ly",
  "coc",
  "cai",
  "chiec",
  "hop",
  "phan",
  "suat",
  "qua",
  "trai",
  "o",
  "lon",
  "chai",
  "goi",
  "mieng",
  "muong",
  "cuon",
  "xien",
  "hu",
  "con",
]);
const LEADING_AMOUNT = /^(\d+(?:[.,]\d+)?|nua|mot)(?: (.*))?$/;
// A weight anywhere in the text, millilitres for a drink: "200 g ức gà", "ức gà 200g". Not a clock
// time: "12g30", nor an hour glued to its g ("sáng 7g ăn phở" is 7 giờ). ponytail: so a glued
// weight of 24 g or less ("20g whey") stays one serving, as it always was; "20 g whey" reads.
const GRAMS = /(?:^| )(?!(?:[01]?\d|2[0-4])g(?= |$))(\d+(?:[.,]\d+)?) ?(?:g|gr|gam|gram|ml)(?= |$)/;

/**
 * Splits the leading amount off a typed dish: "2 trứng" → 2 + "trung", "1,5 tô phở" → 1.5 + "pho",
 * "nửa ổ bánh mì" → 0.5 + "banh mi". `rest` is normalized. The amount is 1 when there is none or
 * it is not usable (0 servings), else snapped like toQuantity. A weight typed with the dish comes
 * out of `rest`, and as `grams` when no amount leads ("200 g ức gà" → 200 g of "uc ga"): the store
 * turns it into servings. A typed count wins: "2 lon bia 330ml" is two cans.
 */
export function splitQuantity(text: string): { quantity: number; rest: string; grams?: number } {
  const all = normalizeVi(text);
  const g = GRAMS.exec(all);
  const grams = g?.[1] ? Number(g[1].replace(",", ".")) : 0;
  const norm = g ? all.replace(GRAMS, " ").replace(/ +/g, " ").trim() : all;
  const m = LEADING_AMOUNT.exec(norm);
  if (!m?.[1]) return { quantity: 1, rest: norm, ...(grams > 0 && { grams }) };
  const amount = m[1] === "nua" ? 0.5 : m[1] === "mot" ? 1 : Number(m[1].replace(",", "."));
  const words = (m[2] ?? "").split(" ").filter(Boolean);
  if (words.length > 1 && UNITS.has(words[0] ?? "")) words.shift();
  return { quantity: toQuantity(amount) ?? 1, rest: words.join(" ") };
}

// The 1e-9 absorbs float noise: 0.7 × 0.5 × 450 is 157.4999… and must still round to 158.
const round0 = (x: number) => Math.round(x + 1e-9);
const round1 = (x: number) => Math.round(x * 10 + 1e-9) / 10;

/** Numbers of one line: the dish's size-M numbers × size factor × quantity. */
export function nutrientsFor(food: FoodBase, size: FoodSize, quantity: number): FoodNutrients {
  const f = food.sizes[size] * quantity;
  return {
    kcal: round0(food.kcal * f),
    proteinG: round1(food.proteinG * f),
    fatG: round1(food.fatG * f),
    carbG: round1(food.carbG * f),
  };
}

/** Day totals; a custom entry without fat or carb counts 0 there. */
export function foodTotals(
  items: ReadonlyArray<Pick<FoodLogItem, "kcal" | "proteinG" | "fatG" | "carbG" | "estimate">>,
): FoodTotals {
  const sum = (pick: (i: (typeof items)[number]) => number | null) =>
    items.reduce((acc, i) => acc + (pick(i) ?? 0), 0);
  return {
    kcal: sum((i) => i.kcal),
    proteinG: round1(sum((i) => i.proteinG)),
    fatG: round1(sum((i) => i.fatG)),
    carbG: round1(sum((i) => i.carbG)),
    approx: items.some((i) => i.estimate),
  };
}

/** Adds up picks of the same dish and size (first-seen order), at most FOOD_QTY.max each. */
export function mergePicks(picks: readonly FoodPick[]): FoodPick[] {
  const merged = new Map<string, FoodPick>();
  for (const p of picks) {
    const key = `${p.foodId}|${p.size}`;
    const prev = merged.get(key);
    const quantity = Math.min((prev?.quantity ?? 0) + p.quantity, FOOD_QTY.max);
    merged.set(key, { ...p, quantity });
  }
  return [...merged.values()];
}
