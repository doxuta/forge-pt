import {
  FOOD_QTY,
  type FoodPick,
  mergePicks,
  normalizeVi,
  overCap,
  splitQuantity,
  toQuantity,
  UNITS,
} from "@forge/engine";
import { z } from "zod";
import data from "./foods.json" with { type: "json" };

// The dish store: versioned content, not a table. Logs snapshot name and numbers, so an id here is
// never renamed or reused. Imported as "@forge/content/foods" (not from the package root) so the
// web loads it only when the food sheet opens.

// Spec §5.7: the 17 groups of dish-inventory.txt §3, in its order. A group is a label of the data;
// nguyen-lieu (100 g raw or dry) also ranks below cooked dishes, and them is what "thêm" asks for.
export const FOOD_CATEGORIES = [
  "bun-pho-mi",
  "com",
  "mon-man",
  "hai-san",
  "canh",
  "rau-dua",
  "banh-xoi-chao",
  "che-an-vat",
  "trai-cay",
  "do-uong",
  "lau-nhau",
  "thuc-an-nhanh",
  "dong-goi",
  "gia-vi",
  "nguyen-lieu",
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
  /** A: met every day (in Đà Nẵng for the owner), B: common, C: now and then. Ranks the search. */
  priority: z.enum(["A", "B", "C"]),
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

/** Lowercase with its marks, single spaces: how a name typed with marks is compared. */
const asTyped = (s: string) => s.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();

// Every label of the store, with its marks and without; first label wins.
const MARKED_LABELS = new Map<string, Food>();
const PLAIN_LABELS = new Map<string, Food>();
for (const f of foods)
  for (const label of [f.nameVi, ...f.aliases]) {
    if (!MARKED_LABELS.has(asTyped(label))) MARKED_LABELS.set(asTyped(label), f);
    if (!PLAIN_LABELS.has(normalizeVi(label))) PLAIN_LABELS.set(normalizeVi(label), f);
  }

/**
 * Whether two names are the same dish name: a name typed with marks must match them ("Bánh bơ" is
 * not Bánh bò, "cà kho" not Cá kho tộ); one typed without any matches by its letters.
 */
export function sameName(typed: string, name: string): boolean {
  const key = asTyped(typed);
  return key === normalizeVi(typed) ? key === normalizeVi(name) : key === asTyped(name);
}

/** The store dish one of whose labels (name or alias) is `name`, as sameName compares them. */
export function dishNamed(name: string): Food | undefined {
  const key = asTyped(name);
  return key === normalizeVi(name) ? PLAIN_LABELS.get(key) : MARKED_LABELS.get(key);
}

/** A typed weight in servings of `food`, at least half a one: 200 g of a 150 g serving is 1,5. */
export const servingsIn = (food: Food, grams: number): number =>
  toQuantity(grams / food.grams) ?? FOOD_QTY.min;

// "mỳ" is "mì" and "tíu" is "tiếu", typed or stored.
const SPELLING = new Map([
  ["my", "mi"],
  ["tiu", "tieu"],
]);
const SPELLING_MARKED = new Map([
  ["mỳ", "mì"],
  ["tíu", "tiếu"],
]);

/** Normalized words: "Phở Bò" → pho, bo. */
const words = (s: string) =>
  normalizeVi(s)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((w) => SPELLING.get(w) ?? w);

/** Words as written, lowercase with their marks: "Phở Bò" → phở, bò. */
const marked = (s: string) =>
  s
    .normalize("NFC")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((w) => SPELLING_MARKED.get(w) ?? w);

/**
 * Whether a typed name starts with the same word as `name`, as sameName holds marks: "pho" is
 * phở, "phở" is not phô, and "mỳ" or "my" is mì.
 */
export function sameHead(typed: string, name: string): boolean {
  const head = marked(typed)[0] ?? "";
  return ASCII.test(head) ? words(head)[0] === words(name)[0] : head === marked(name)[0];
}

/** Each normalized word of a typed text, with the forms it was typed in ("ca" → cá, cà). */
type Marks = ReadonlyMap<string, ReadonlySet<string>>;

function marksOf(text: string): Marks {
  const marks = new Map<string, Set<string>>();
  for (const w of marked(text)) {
    const key = words(w).join(" ");
    marks.set(key, (marks.get(key) ?? new Set()).add(w));
  }
  return marks;
}

const ASCII = /^[a-z0-9]+$/;
/** The forms of `t` typed with a mark: what rule 1 holds a label to. */
const toned = (t: string, marks: Marks) => [...(marks.get(t) ?? [])].filter((w) => !ASCII.test(w));

// Built once: every label (name first, then aliases) as normalized words and as written.
const INDEX = foods.map((food, order) => ({
  food,
  order,
  labels: [food.nameVi, ...food.aliases].map((label, i) => {
    const w = words(label);
    return { words: w, marked: marked(label), text: w.join(" "), isName: i === 0 };
  }),
}));
type Label = (typeof INDEX)[number]["labels"][number];
const LABELS = new Map(INDEX.map((e) => [e.food, e.labels]));

/** Labels with a digit are looked up whole first ("7 up", "333"): see search. */
const EXACT = new Map<string, Food>();
for (const { food, labels } of INDEX)
  for (const l of labels) if (/\d/.test(l.text) && !EXACT.has(l.text)) EXACT.set(l.text, food);

// Size words say how much, not which dish: "cơm tấm lớn" is not Cơm tấm Long Xuyên. Typed with
// their marks only ("nho" is a grape, "lon" a can); "to" without one, and last ("phở to", not "tô").
const SIZE = new Set(["nhỏ", "lớn"]);

/** The dish words of a typed part: no number, no size word. */
function termsOf(rest: string, marks: Marks): string[] {
  const terms = words(rest).filter((t) => !/^\d/.test(t));
  return terms.filter(
    (t, i) =>
      !toned(t, marks).some((w) => SIZE.has(w)) &&
      !(t === "to" && i > 0 && i === terms.length - 1 && marks.get(t)?.has("to")),
  );
}

// Rule 3: raw ingredients rank below cooked dishes unless one of these is typed, marks and all.
const RAW_WORDS = ["sống", "khô", "tươi"];
const PRIORITY = { A: 0, B: 1, C: 2 } as const;

type Hit = { food: Food; order: number; miss: number; bonus: number; rank: number };

/**
 * Store dishes whose labels hold every term, best first (spec §5.1). A term in `whole` must be a
 * whole word of the label, not only start one: a unit or filler word put back ("qua", "to", "da")
 * must not find quay, tôm or đậu. With `unit`, the label must start with it ("quả bơ", not "khổ qua
 * xào trứng"). Order, each rule only breaking ties of the ones before it:
 * 1. Marks: a label missing a word as it was typed with marks goes down ("bơ" is not "bò").
 * 2. A whole label (name or alias) typed exactly, as written when typed with any marks; then one
 *    whose letters are the text but not each word's marks ("Phở bo"), unless raw. Then rule
 *    1's light bonus: a label holding more typed words exactly as written goes up ("canh" before
 *    "cánh", "kho" before "khô").
 * 3. Raw ingredients (nguyen-lieu) below the rest, unless sống, khô or tươi is typed.
 * 4. Priority C below A and B.
 * 5. Name starts with the typed words; every typed word is a word of the name; name starts with the
 *    typed letters; a name holding them; an alias holding them.
 * 6. A before B, then store order.
 */
function matches(
  rest: string,
  marks: Marks,
  whole: ReadonlySet<string> = new Set(),
  unit?: string,
): Food[] {
  const terms = termsOf(rest, marks);
  if (terms.length === 0) return [];
  const query = terms.join(" ");
  const askedRaw = terms.some((t) => RAW_WORDS.some((w) => marks.get(t)?.has(w)));
  // Text typed with marks holds every word as written, a bare one too: in "tôm kho", "kho" is no khô.
  const hasMarks = terms.some((t) => toned(t, marks).length > 0);
  // A word typed with marks is a whole word of a label only as typed: "chá" is not chà.
  const wholeWord = (t: string, label: Label) => {
    const forms = toned(t, marks);
    return forms.length > 0 ? label.marked.some((w) => forms.includes(w)) : label.words.includes(t);
  };
  const labelHit = (label: Label) => {
    const miss = terms.some((t) => {
      const forms = toned(t, marks);
      return forms.length > 0 && !label.marked.some((w) => forms.some((f) => w.startsWith(f)));
    });
    const bonus = terms.filter((t) => label.marked.some((w) => marks.get(t)?.has(w))).length;
    // Rule 2: the whole label, as written when typed with marks (rank 0), else by its letters only
    // (rank 0.5: "Phở bo" is still Phở bò, above Phở bò viên).
    const exact =
      label.text === query &&
      (!hasMarks || terms.every((t, i) => marks.get(t)?.has(label.marked[i] ?? "")));
    const rank = exact
      ? 0
      : label.text === query
        ? 0.5
        : !label.isName
          ? 5
          : label.text.startsWith(`${query} `)
            ? 1
            : terms.every((t) => wholeWord(t, label))
              ? 2
              : label.text.startsWith(query)
                ? 3
                : 4;
    return { miss: Number(miss), bonus, rank };
  };
  const raw = (h: Hit) => Number(h.rank !== 0 && !askedRaw && h.food.category === "nguyen-lieu");
  // Rule 2 before rule 1's light bonus for words typed as written: "trung" is Trứng chiên's alias
  // "trứng", not the bare trung of Bánh trung thu. A label matching by its letters only comes after
  // one matching as written, and never lifts a raw ingredient (rule 3: "tôm kho" is no Tôm khô).
  const exact = (h: Hit) => (h.rank === 0 ? 0 : h.rank === 0.5 && !raw(h) ? 1 : 2);
  const before = (a: Hit, b: Hit) =>
    (a.miss - b.miss || exact(a) - exact(b) || b.bonus - a.bonus || a.rank - b.rank) < 0;
  // Each term takes a word of its own, whole or its start: in "1 chén chè" the unit took "chén", so
  // "chè" does not ride on it into Cơm trắng's "chén cơm". ponytail: greedy, longest term first and
  // a whole word before a word start; a fuller matching is only needed for odd repeats.
  const longest = [...terms].sort((a, b) => b.length - a.length);
  const holds = (label: Label) => {
    const free = [...label.words];
    return longest.every((t) => {
      let i = free.indexOf(t);
      if (i < 0 && !whole.has(t)) i = free.findIndex((w) => w.startsWith(t));
      return i >= 0 && free.splice(i, 1).length > 0;
    });
  };
  const hits: Hit[] = [];
  for (const { food, order, labels } of INDEX) {
    let best: Hit | undefined;
    for (const label of labels) {
      if (unit && label.words[0] !== unit) continue;
      if (!holds(label)) continue;
      const hit = { food, order, ...labelHit(label) };
      if (!best || before(hit, best)) best = hit;
    }
    if (best) hits.push(best);
  }
  const isC = (h: Hit) => Number(h.food.priority === "C");
  hits.sort(
    (a, b) =>
      a.miss - b.miss ||
      exact(a) - exact(b) ||
      b.bonus - a.bonus ||
      raw(a) - raw(b) ||
      isC(a) - isC(b) ||
      a.rank - b.rank ||
      PRIORITY[a.food.priority] - PRIORITY[b.food.priority] ||
      a.order - b.order,
  );
  return hits.map((h) => h.food);
}

// The loose score, when no label holds every word (ai-food-search.txt §6.3, spec §5.1).
const DF = new Map<string, number>();
for (const { labels } of INDEX)
  for (const w of new Set(labels.flatMap((l) => l.words))) DF.set(w, (DF.get(w) ?? 0) + 1);
const idf = (w: string) => Math.log(1 + foods.length / (1 + (DF.get(w) ?? 0)));

// Words that name the same thing in another region or spelling (mỳ, tíu: see SPELLING).
const SYNONYMS = new Map<string, string[]>();
for (const [a, b] of [
  ["heo", "lon"],
  ["bap", "ngo"],
  ["trung", "hot"],
  ["lac", "dau phong"],
  ["dua", "thom"],
  ["khom", "thom"],
  ["cafe", "ca phe"],
  ["cf", "ca phe"],
  ["ran", "chien"],
  ["rang", "chien"],
  ["chen", "bat"],
  ["coc", "ly"],
] as const) {
  SYNONYMS.set(a, [...(SYNONYMS.get(a) ?? []), b]);
  SYNONYMS.set(b, [...(SYNONYMS.get(b) ?? []), a]);
}
// How much or how good, not which dish: worth a quarter of a dish word.
const MODIFIERS = new Set(
  "dac biet lon nho cay nhieu it ngon nong lanh dam vua day du nua tai nam".split(" "),
);
// A container word in front, with no amount ("ly cà phê", "tô phở"), is not part of the name.
const CONTAINERS = new Set(["to", "dia", "chen", "bat", "ly", "coc", "phan", "suat"]);
/** Below this share of the typed words, a loose hit is not shown in the search box. */
const LOOSE_COVER = 0.5;

/** Whether a and b are one insert, delete, change or swap of neighbours apart. */
function oneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length)
    return (
      a.slice(i + 1) === b.slice(i + 1) ||
      (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
    );
  return a.length < b.length ? a.slice(i) === b.slice(i + 1) : a.slice(i + 1) === b.slice(i);
}

/** How well typed word t matches a label: whole 1, word start 0,8, synonym 0,8, one typo 0,55. */
function wordScore(t: string, forms: readonly string[], label: Label): number {
  let best = 0;
  label.words.forEach((w, i) => {
    let m = 0;
    if (w === t) m = 1;
    else if (t.length >= 2 && w.startsWith(t)) m = 0.8;
    // A synonym of two words counts only as the two: "cf" is "ca phe", not any "ca".
    else if (
      SYNONYMS.get(t)?.some((s) => s.split(" ").includes(w) && ` ${label.text} `.includes(` ${s} `))
    )
      m = 0.8;
    else if (t.length >= 4 && w.length >= 4 && w[0] === t[0] && oneEdit(t, w)) m = 0.55;
    // Typed with marks: the same marks count more, other marks less.
    if (m > 0 && forms.length > 0) m *= forms.includes(label.marked[i] ?? "") ? 1.15 : 0.6;
    best = Math.max(best, m);
  });
  return best;
}

/**
 * Every dish with a label sharing a typed word, best first, with its cover: the share of the typed
 * words (by idf, modifiers a quarter) its best label holds.
 */
function scored(rest: string, marks: Marks): Array<{ food: Food; cover: number }> {
  const terms = termsOf(rest, marks);
  if (terms.length > 1 && CONTAINERS.has(terms[0] ?? "")) terms.shift();
  if (terms.length === 0) return [];
  const weight = (t: string) => idf(t) * (MODIFIERS.has(t) ? 0.25 : 1);
  const total = terms.reduce((s, t) => s + weight(t), 0);
  const head = toned(terms[0] ?? "", marks);
  const hits: Array<{ food: Food; cover: number; score: number }> = [];
  for (const { food, labels } of INDEX) {
    let best = { cover: 0, score: 0 };
    for (const label of labels) {
      let got = 0;
      let used = 0;
      for (const t of terms) {
        const m = wordScore(t, toned(t, marks), label);
        if (m > 0) used++;
        got += weight(t) * m;
      }
      if (used === 0) continue;
      const cover = got / total;
      const score =
        cover +
        (0.15 * used) / Math.max(label.words.length, terms.length) +
        // Vietnamese names start with their head word (bún, cơm, bánh): matching it first counts,
        // with its marks when typed with them ("bìa" is no head of Bia lon).
        (label.words[0] === terms[0] && (head.length === 0 || head.includes(label.marked[0] ?? ""))
          ? 0.12
          : 0) +
        (label.isName ? 0.03 : 0);
      if (score > best.score) best = { cover, score };
    }
    if (best.score > 0) hits.push({ food, ...best });
  }
  // Stable: equal scores keep store order.
  return hits.sort((a, b) => b.score - a.score);
}

/** What the search found, and the amount typed with it. */
type Found = { quantity: number; foods: Food[]; grams?: number; asked?: number };

// A typed weight is most often of something raw or dry ("50 g yến mạch"): the first raw dish found
// comes second, under the top one (dish-inventory.verify.json, spec §5.2).
const weighed = (foods: Food[]): Food[] => {
  const raw = foods.find((f) => f.category === "nguyen-lieu");
  const rest = foods.filter((f) => f !== raw);
  return !raw || foods[0] === raw ? foods : [...rest.slice(0, 1), raw, ...rest.slice(1)];
};

const found = (
  foods: Food[],
  { quantity, grams, asked }: { quantity: number; grams?: number; asked?: number },
): Found =>
  grams && foods[0]
    ? { quantity: servingsIn(foods[0], grams), foods: weighed(foods), grams }
    : { quantity, foods, ...(asked !== undefined && { asked }) };

/** Every store dish matching a typed part, with its amount: the AND search, no loose score. */
function search(q: string, marks: Marks, whole: ReadonlySet<string> = new Set()): Found {
  // A label with a digit is tried whole before an amount is read off it: "7 up" is no 7 cans.
  const named = /\d/.test(q) ? EXACT.get(words(q).join(" ")) : undefined;
  if (named)
    return { quantity: 1, foods: [named, ...matches(q, marks, whole).filter((f) => f !== named)] };
  const amount = splitQuantity(q);
  const { rest, unit } = amount;
  // A unit after such a label is no part of it: "bia 333 lon" is one Bia 333.
  const w = words(rest);
  const inRest = /\d/.test(rest)
    ? (EXACT.get(w.join(" ")) ??
      (UNITS.has(w.at(-1) ?? "") ? EXACT.get(w.slice(0, -1).join(" ")) : undefined))
    : undefined;
  if (inRest) return found([inRest], amount);
  // A name starting with its unit word must start the dish too, in whole words: "1 thanh trà" is
  // neither Trà thanh đào nor Thanh long ruột trắng.
  if (unit && rest.startsWith(`${unit} `))
    return found(matches(rest, marks, new Set([...whole, ...rest.split(" ")]), unit), amount);
  // "1 cuốn bánh cuốn": the unit already in the name is not put back twice.
  const kept =
    unit && !rest.split(" ").includes(unit)
      ? matches(`${unit} ${rest}`, marks, new Set([...whole, unit]), unit)
      : [];
  return found(kept.length > 0 ? kept : matches(rest, marks, whole), amount);
}

// "," splits parts but not a decimal comma ("1,5 chén cơm"); so do "+" and ";".
const HARD = /(?<!\d),|,(?!\d)|\+|;/;
// The soft separators split a part only when no label holds it whole ("cơm thêm"). The separator
// is captured so a part brought in by "thêm" can prefer an add-on dish.
const SOFT = /( va | voi | kem | them )/;
const SOFT_WORDS = ["va", "voi", "kem", "them"];

/**
 * The parts of a typed text, as guessFoods splits them on hard and soft separators, each with the
 * marks of its own hard part: a "kèm" after a comma is not the kem of the dish before it. The text is
 * split before normalizeVi, which leaves ",", "+", ";" and digits alone.
 */
const partsOf = (text: string) =>
  text.split(HARD).flatMap((typed) => {
    const marks = marksOf(typed);
    return guarded(typed)
      .split(SOFT)
      .filter((_, i) => i % 2 === 0)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((part) => ({ part, marks }));
  });

/**
 * Searches the store as the user types: "pho bo" finds "Phở bò", "2 trung" finds an egg with
 * quantity 2, "200 g ức gà" the chicken with quantity 1,5 (a 150 g serving). A leading amount and
 * the unit after it, or a weight, are read off first; every other word must start a word of the
 * name or of one alias, ranked as `matches` says. A unit word that also starts the dish is kept
 * when that still matches: "1 quả bơ" is the fruit, "2 gỏi cuốn" the rolls. When no label holds
 * every word of a one-dish text, the closest dishes by score come instead ("bánh mì thịt nướng");
 * a text of several dishes is left to guessFoods. `quantity` is the best match's; with `grams`,
 * another dish's is servingsIn(it, grams).
 */
export function searchFoods(q: string, limit = 8): Found {
  const marks = marksOf(q);
  // Like guessFoods, past filler: "ăn cơm" is cơm, not the An of Cơm gà Hội An. A whole label keeps
  // every word ("cơm gà hội an", "rau muống xào tỏi"); text without filler is searched as typed.
  const plain = guarded(q);
  const bare = stripped(plain, FILLER);
  const all = search(bare === "" ? plain : unfilled(plain), marks);
  if (all.foods.length === 0 && partsOf(q).length === 1) {
    // The loose score reads past filler too: "ăn chay" is chay.
    const amount = splitQuantity(bare);
    const close = scored(amount.rest, marks).filter((h) => h.cover >= LOOSE_COVER);
    return found(
      close.slice(0, limit).map((h) => h.food),
      amount,
    );
  }
  return { ...all, foods: all.foods.slice(0, limit) };
}

// Words around a meal that name no dish: when ("trưa nay", "lúc 12h30", "8g sáng"), who,
// "ăn"/"uống".
const FILLER =
  /\b(?:(?:luc )?\d{1,2} gio|sang|trua|chieu|toi|dem|nay|hom|bua|minh|em|anh|vua|roi|co|an|uong|luc \d{1,2}(?:h|g|:)?\d{0,2}|\d{1,2}h\d{0,2}|(?:[01]?\d|2[0-4])g)\b/g;
// Filler that, once tones are gone, is also a dish word: giờ/giò, đã/đa, qua/quả. Dropped only when
// the part matches nothing with it ("bánh giò", "bánh đa cua", but "hôm qua ăn phở").
const TONELESS = /\b(?:gio|da|qua)\b/g;
const TONELESS_WORDS: ReadonlySet<string> = new Set(["gio", "da", "qua"]);

// Lowercase again: see guarded.
const stripped = (s: string, re: RegExp) =>
  s.replace(re, " ").replace(/\s+/g, " ").trim().toLowerCase();

// Spec §3: a filler word typed with marks that are not the filler's own is a dish word: "tỏi" is no
// "tối", "rọi" no "rồi", "cổ" no "có". Typed bare, it is still filler.
const FILLER_FORMS: ReadonlySet<string> = new Set(
  "sáng trưa chiều tối tôi đêm hôm bữa mình vừa rồi có ăn uống".split(" "),
);
const FILLER_WORDS: ReadonlySet<string> = new Set([...FILLER_FORMS].map(normalizeVi));

/**
 * normalizeVi(written), with each filler word typed with other marks upper-cased so the lowercase
 * FILLER passes it by. ponytail: the case is the flag; search and stripped lowercase it again.
 */
function guarded(written: string): string {
  const typed = asTyped(written).split(" ");
  return normalizeVi(written)
    .split(" ")
    .map((w, i) =>
      FILLER_WORDS.has(w) && typed[i] !== w && !FILLER_FORMS.has(typed[i] ?? "")
        ? w.toUpperCase()
        : w,
    )
    .join(" ");
}

/** A part past its filler words, unless it is a whole label with them: "Tỏi phi" (spec §3). */
const unfilled = (part: string) =>
  dishNamed(splitQuantity(part).rest) ? part.trim().toLowerCase() : stripped(part, FILLER);

/**
 * search on a part whose toneless filler words may be the dish: kept as whole words of a label
 * while that matches, the fewest dropped first ("hôm qua ăn bún chả giò" drops qua, keeps giò).
 * `keep`: words that must be whole words of a label too (a soft separator inside a dish name).
 */
function toneless(part: string, marks: Marks, keep: readonly string[] = []): Found {
  const words = part.split(" ");
  const at = words.flatMap((w, i) => (TONELESS_WORDS.has(w) ? [i] : []));
  const none = () => search(stripped(part, TONELESS), marks, new Set(keep));
  // Alone ("hôm qua" before "thêm …") they name nothing. ponytail: more than 3 such words in one
  // part is not a meal; they all go.
  if (at.length === 0 || at.length === words.length || at.length > 3) return none();
  const masks = Array.from({ length: 2 ** at.length }, (_, m) => m).sort(
    (a, b) => bits(a) - bits(b),
  );
  for (const mask of masks) {
    const drop = new Set(at.filter((_, j) => mask & (1 << j)));
    const hit = search(
      words.filter((_, i) => !drop.has(i)).join(" "),
      marks,
      new Set([...TONELESS_WORDS, ...keep]),
    );
    if (hit.foods.length > 0) return hit;
  }
  return none();
}
const bits = (m: number) => m.toString(2).replace(/0/g, "").length;

/**
 * The dish a part ticks: the top one, except that a weight typed with a bare ingredient ("50 g yến
 * mạch") is of the raw or dry food when one's name starts with the words typed and the top dish's
 * does not (Cháo yến mạch). "200 g ức gà" keeps Ức gà luộc, named by those words too; the box keeps
 * the cooked dish first (weighed, spec §5.2).
 */
function ticked({ foods, grams }: Found, part: string): Food | undefined {
  const top = foods[0];
  if (!grams || !top) return top;
  const { rest } = splitQuantity(part);
  const starts = (f: Food) => `${normalizeVi(f.nameVi)} `.startsWith(`${rest} `);
  const raw = foods.find((f) => f.category === "nguyen-lieu");
  return raw && starts(raw) && !starts(top) ? raw : top;
}

const pickOf = (food: Food, { quantity, grams, asked }: Found): FoodPick => ({
  foodId: food.id,
  size: "M",
  quantity: grams ? servingsIn(food, grams) : quantity,
  ...(grams ? overCap(grams / food.grams) : asked !== undefined && { asked }),
});

/**
 * The /food/parse answer without AI: the meal split on ",", ";" and "+", then on "và", "với",
 * "kèm" and "thêm" unless a dish is named with them ("trà đá kèm kem" is two dishes: no label holds
 * kem past its first word), the top dish of each part at size M
 * with the amount typed in front of it. A part after "thêm" ("phở bò thêm trứng") picks an add-on
 * (category "them": trứng chần, not trứng chiên) when one matches. Parts without a match are
 * skipped: no loose score here, a wrong dish would be ticked.
 */
export function guessFoods(text: string): FoodPick[] {
  const picks: FoodPick[] = [];
  // Split before normalizeVi (see partsOf), so each part has its own marks.
  for (const written of text.split(HARD)) {
    const marks = marksOf(written);
    const hard = guarded(written);
    const piece = unfilled(hard);
    const soft = piece.split(" ").filter((w) => SOFT_WORDS.includes(w));
    const one = soft.length > 0 ? toneless(piece, marks, soft) : undefined;
    const first = one && ticked(one, piece);
    // Typed with its marks, a soft word stays inside a dish only if a label of it has that word
    // ("cơm thêm"): "kèm" is never the kem of Trà sữa kem phô mai.
    const typed = soft.flatMap((w) => toned(w, marks));
    const held = (food: Food) =>
      LABELS.get(food)?.some((l) => typed.every((f) => l.marked.includes(f)));
    if (one && first && held(first)) {
      picks.push(pickOf(first, one));
      continue;
    }
    const pieces = hard.split(SOFT);
    for (let i = 0; i < pieces.length; i += 2) {
      const part = unfilled(pieces[i] ?? "");
      const hit = toneless(part, marks);
      const food =
        (pieces[i - 1] === " them " && hit.foods.find((f) => f.category === "them")) ||
        ticked(hit, part);
      if (food) picks.push(pickOf(food, hit));
    }
  }
  return mergePicks(picks);
}

/**
 * The dishes to show the AI for a typed meal (spec §5.3): for each part, the dishes holding every
 * word, then the closest by score; 12 for a one-dish text, 8 per part for more, taken a rank of
 * each part at a time so a long first part does not crowd out a short last one. At most `n`.
 */
export function shortlist(text: string, n = 40): Food[] {
  const parts = partsOf(text)
    .map(({ part, marks }) => ({ p: unfilled(part), marks }))
    .filter(({ p }) => p);
  const per = parts.length === 1 ? 12 : 8;
  const lists = parts.map(({ p, marks }) => {
    const and = search(p, marks).foods;
    const loose = scored(splitQuantity(p).rest, marks).map((h) => h.food);
    return [...new Set([...and, ...loose])].slice(0, per);
  });
  const out = new Set<Food>();
  for (let i = 0; i < per; i++)
    for (const list of lists) {
      const food = list[i];
      if (food && out.size < n) out.add(food);
    }
  return [...out];
}
