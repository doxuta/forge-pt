import { type FoodPick, mergePicks, normalizeVi, splitQuantity } from "@forge/engine";
import { z } from "zod";
import data from "./foods.json" with { type: "json" };

// The dish store: versioned content, not a table. Logs snapshot name and numbers, so an id here is
// never renamed or reused. Imported as "@forge/content/foods" (not from the package root) so the
// web loads it only when the food sheet opens.

export const FOOD_CATEGORIES = [
  "bun-pho-mi",
  "com",
  "banh-xoi-chao",
  "do-uong",
  "che-an-vat",
  "gym",
  "them",
] as const;
export type FoodCategory = (typeof FOOD_CATEGORIES)[number];

const grams = z.number().min(0);

export const foodSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  nameVi: z.string().min(1).max(60),
  // Real synonyms only: forms without diacritics are derived by the search.
  aliases: z.array(z.string().min(1)),
  category: z.enum(FOOD_CATEGORIES),
  region: z.literal("da-nang").optional(),
  /** Natural unit of size M: "1 tô", "1 ly", "1 quả". */
  serving: z.string().min(1),
  /** Grams of size M; millilitres for drinks (category do-uong). */
  grams: z.number().positive(),
  // Numbers of size M, quantity 1.
  kcal: z.int().min(0),
  proteinG: grams,
  fatG: grams,
  carbG: grams,
  /** Beer: its energy is mostly alcohol (7 kcal/g), so kcal ≠ 4·P + 4·C + 9·F. */
  alcoholG: z.number().positive().optional(),
  sizes: z
    .strictObject({ S: z.number().positive(), M: z.literal(1), L: z.number() })
    .refine((s) => s.S < 1 && s.L > 1, "sizes must be S < M = 1 < L"),
  /** FOOD_ESTIMATE_SOURCE, or the URL of the open source that was actually checked. */
  source: z.string().min(1),
  verified: z.boolean(),
});

export type Food = z.infer<typeof foodSchema>;

// Parsed at load so a bad edit fails fast.
export const foods: readonly Food[] = foodSchema.array().parse(data);

const byId = new Map(foods.map((f) => [f.id, f]));

export function foodById(id: string): Food | undefined {
  return byId.get(id);
}

const words = (s: string) =>
  normalizeVi(s)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

// Built once: every label (name first, then aliases) as normalized words.
const INDEX = foods.map((food) => ({
  food,
  labels: [food.nameVi, ...food.aliases].map((label, i) => {
    const w = words(label);
    return { words: w, text: w.join(" "), isName: i === 0 };
  }),
}));

/**
 * Searches the store as the user types: "pho bo" finds "Phở bò", "2 trung" finds an egg with
 * quantity 2. A leading amount and the unit after it are read off first; every other word must
 * start a word of the name or of one alias. Ranks: exact name > name starts with the query >
 * every word in the name > alias; ties keep store order (most eaten first).
 */
export function searchFoods(q: string, limit = 8): { quantity: number; foods: Food[] } {
  const { quantity, rest } = splitQuantity(q);
  // Grams ("200g") are not part of a dish name.
  const terms = words(rest).filter((t) => !/^\d/.test(t));
  if (terms.length === 0) return { quantity, foods: [] };
  const query = terms.join(" ");
  const hits: Array<{ food: Food; rank: number }> = [];
  for (const { food, labels } of INDEX) {
    let rank = Number.POSITIVE_INFINITY;
    for (const label of labels) {
      if (!terms.every((t) => label.words.some((w) => w.startsWith(t)))) continue;
      const r = !label.isName ? 3 : label.text === query ? 0 : label.text.startsWith(query) ? 1 : 2;
      rank = Math.min(rank, r);
    }
    if (rank !== Number.POSITIVE_INFINITY) hits.push({ food, rank });
  }
  // Array.prototype.sort is stable, so equal ranks keep store order.
  hits.sort((a, b) => a.rank - b.rank);
  return { quantity, foods: hits.slice(0, limit).map((h) => h.food) };
}

// Words around a meal that name no dish: when ("trưa nay", "lúc 12h30"), who, "ăn"/"uống".
const FILLER =
  /\b(?:sang|trua|chieu|toi|dem|nay|qua|hom|bua|minh|em|anh|vua|roi|da|co|an|uong|luc \d{1,2}(?:h|g|:)?\d{0,2}|\d{1,2}h\d{0,2}|gio)\b/g;

// "," splits parts but not a decimal comma ("1,5 chén cơm"). The separator is captured so a part
// brought in by "thêm" can prefer an add-on dish.
const PARTS = /((?<!\d),|,(?!\d)|\+|;| va | voi | kem | them )/;

/**
 * The /food/parse answer without AI: the meal split on ",", ";", "+", "và", "với", "kèm" and "thêm", the top dish of
 * each part at size M with the amount typed in front of it. A part after "thêm" ("phở bò thêm
 * trứng") picks an add-on (category "them": trứng chần, not trứng chiên) when one matches. Parts
 * without a match are skipped.
 */
export function guessFoods(text: string): FoodPick[] {
  const picks: FoodPick[] = [];
  const pieces = normalizeVi(text).split(PARTS);
  for (let i = 0; i < pieces.length; i += 2) {
    const part = (pieces[i] ?? "").replace(FILLER, " ").replace(/\s+/g, " ").trim();
    const { quantity, foods: hits } = searchFoods(part);
    const food = (pieces[i - 1] === " them " && hits.find((f) => f.category === "them")) || hits[0];
    if (food) picks.push({ foodId: food.id, size: "M", quantity });
  }
  return mergePicks(picks);
}
