import {
  FOOD_QTY,
  type FoodPick,
  mergePicks,
  normalizeVi,
  overCap,
  splitQuantity,
  toQuantity,
} from "@forge/engine";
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

/** A typed weight in servings of `food`, at least half a one: 200 g of a 150 g serving is 1,5. */
export const servingsIn = (food: Food, grams: number): number =>
  toQuantity(grams / food.grams) ?? FOOD_QTY.min;

/**
 * Store dishes whose labels hold every term, best first (see searchFoods). A term in `whole` must
 * be a whole word of the label, not only start one: a unit or filler word put back ("qua", "to",
 * "da") must not find quay, tôm or đậu.
 */
function matches(rest: string, whole: ReadonlySet<string> = new Set()): Food[] {
  // Other numbers ("ức gà 2", "7g" for 7 giờ) are not part of a dish name.
  const terms = words(rest).filter((t) => !/^\d/.test(t));
  if (terms.length === 0) return [];
  const query = terms.join(" ");
  const hits: Array<{ food: Food; rank: number }> = [];
  for (const { food, labels } of INDEX) {
    let rank = Number.POSITIVE_INFINITY;
    for (const label of labels) {
      if (!terms.every((t) => label.words.some((w) => (whole.has(t) ? w === t : w.startsWith(t)))))
        continue;
      const r = !label.isName ? 3 : label.text === query ? 0 : label.text.startsWith(query) ? 1 : 2;
      rank = Math.min(rank, r);
    }
    if (rank !== Number.POSITIVE_INFINITY) hits.push({ food, rank });
  }
  // Array.prototype.sort is stable, so equal ranks keep store order.
  hits.sort((a, b) => a.rank - b.rank);
  return hits.map((h) => h.food);
}

/**
 * Searches the store as the user types: "pho bo" finds "Phở bò", "2 trung" finds an egg with
 * quantity 2, "200 g ức gà" the chicken with quantity 1,5 (a 150 g serving). A leading amount and
 * the unit after it, or a weight, are read off first; every other word must start a word of the
 * name or of one alias. A unit word that also names the dish is kept when that still matches: "1
 * quả bơ" is the fruit, "2 gỏi cuốn" the rolls. Ranks: exact name > name starts with the query >
 * every word in the name > alias; ties keep store order (most eaten first). `quantity` is the best
 * match's; with `grams`, another dish's is servingsIn(it, grams).
 */
export function searchFoods(q: string, limit = 8): Found {
  return search(q, limit);
}

type Found = { quantity: number; foods: Food[]; grams?: number; asked?: number };

/** searchFoods, with `whole` words that must be whole words of a label (see matches). */
function search(q: string, limit = 8, whole: ReadonlySet<string> = new Set()): Found {
  const { quantity, rest, grams, unit, asked } = splitQuantity(q);
  // "1 cuốn bánh cuốn": the unit already in the name is not put back twice.
  const kept =
    unit && !rest.split(" ").includes(unit)
      ? matches(`${unit} ${rest}`, new Set([...whole, unit]))
      : [];
  const found = (kept.length > 0 ? kept : matches(rest, whole)).slice(0, limit);
  const top = found[0];
  return grams && top
    ? { quantity: servingsIn(top, grams), foods: found, grams }
    : { quantity, foods: found, ...(asked !== undefined && { asked }) };
}

// Words around a meal that name no dish: when ("trưa nay", "lúc 12h30", "8g sáng"), who,
// "ăn"/"uống".
const FILLER =
  /\b(?:(?:luc )?\d{1,2} gio|sang|trua|chieu|toi|dem|nay|hom|bua|minh|em|anh|vua|roi|co|an|uong|luc \d{1,2}(?:h|g|:)?\d{0,2}|\d{1,2}h\d{0,2}|(?:[01]?\d|2[0-4])g)\b/g;
// Filler that, once tones are gone, is also a dish word: giờ/giò, đã/đa, qua/quả. Dropped only when
// the part matches nothing with it ("bánh giò", "bánh đa cua", but "hôm qua ăn phở").
const TONELESS = /\b(?:gio|da|qua)\b/g;
const TONELESS_WORDS: ReadonlySet<string> = new Set(["gio", "da", "qua"]);

const stripped = (s: string, re: RegExp) => s.replace(re, " ").replace(/\s+/g, " ").trim();

/**
 * searchFoods on a part whose toneless filler words may be the dish: kept as whole words of a
 * label while that matches, the fewest dropped first ("hôm qua ăn bún chả giò" drops qua, keeps
 * giò).
 */
function toneless(part: string): Found {
  const words = part.split(" ");
  const at = words.flatMap((w, i) => (TONELESS_WORDS.has(w) ? [i] : []));
  // Alone ("hôm qua" before "thêm …") they name nothing. ponytail: more than 3 such words in one
  // part is not a meal; they all go.
  if (at.length === 0 || at.length === words.length || at.length > 3)
    return searchFoods(stripped(part, TONELESS));
  const masks = Array.from({ length: 2 ** at.length }, (_, m) => m).sort(
    (a, b) => bits(a) - bits(b),
  );
  for (const mask of masks) {
    const drop = new Set(at.filter((_, j) => mask & (1 << j)));
    const found = search(words.filter((_, i) => !drop.has(i)).join(" "), 8, TONELESS_WORDS);
    if (found.foods.length > 0) return found;
  }
  return searchFoods(stripped(part, TONELESS));
}
const bits = (m: number) => m.toString(2).replace(/0/g, "").length;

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
    const { quantity, foods: hits, grams, asked } = toneless(stripped(pieces[i] ?? "", FILLER));
    const food = (pieces[i - 1] === " them " && hits.find((f) => f.category === "them")) || hits[0];
    if (food)
      picks.push({
        foodId: food.id,
        size: "M",
        quantity: grams ? servingsIn(food, grams) : quantity,
        ...(grams ? overCap(grams / food.grams) : asked !== undefined && { asked }),
      });
  }
  return mergePicks(picks);
}
