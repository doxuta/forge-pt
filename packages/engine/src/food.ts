import { addDays, daysBetween, localDate } from "./time.ts";

// Food logging. The dish store is versioned content (@forge/content/foods); everything here is
// pure, so the web and the API compute the same numbers.

export const FOOD_SIZES = ["S", "M", "L"] as const;
export type FoodSize = (typeof FOOD_SIZES)[number];

/** `source` of every dish nobody has checked against an open source with grams. */
export const FOOD_ESTIMATE_SOURCE = "Ước tính (Claude), chưa kiểm chứng";

/** Quantity rules shared by the outbox op, the table check and the AI reply check. */
export const FOOD_QTY = { min: 0.5, max: 10, step: 0.5 } as const;

/**
 * A meal may be logged, listed and fixed on today and the 7 days before it: the outbox keeps a line
 * a week, and Tiến độ's "Tuần qua" counts today−7 to yesterday, so every day it counts can be fixed.
 */
export const FOOD_DAYS_BACK = 7;

/** Whether `day` is one Bữa ăn can still log, list and fix, seen from `today`. */
export const foodDayOk = (day: string, today: string): boolean =>
  day <= today && daysBetween(day, today) <= FOOD_DAYS_BACK;

// Which day and meal a time belongs to. A line's day is always the Vietnam date of its loggedAt
// (the outbox schema holds them together), so "last night's dinner logged after midnight" is a
// matter of which day and time the meal sheet offers, never of a second kind of day.

export type Meal = "sang" | "trua" | "chieu" | "toi";

const VN_HH_MM = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "Asia/Ho_Chi_Minh",
});

/** "07:30": the time of an instant in Vietnam, zero-padded, so two of them compare as strings. */
export const foodTime = (at: Date): string => VN_HH_MM.format(at);

/** The meal of a line, by its time in Vietnam: before 10:30, 14:30, 17:30, then the evening. */
export function mealOf(loggedAt: string): Meal {
  const hhmm = foodTime(new Date(loggedAt));
  if (hhmm < "10:30") return "sang";
  if (hhmm < "14:30") return "trua";
  if (hhmm < "17:30") return "chieu";
  return "toi";
}

/**
 * The small hours: before `before`, what is logged is most likely the evening before (a late
 * dinner written down past midnight), and it is offered on that day at `time`, a dinner hour.
 * ponytail: one fixed hour, not his usual one; the time field is one tap away.
 */
export const FOOD_LATE = { before: "04:00", time: "21:00" } as const;

/** Whether `now` is in the small hours, in Vietnam. */
export const foodLate = (now: Date): boolean => foodTime(now) < FOOD_LATE.before;

/** The day the meal sheet opens on at `now`: yesterday in the small hours, else today. */
export const foodDayAt = (now: Date): string => addDays(localDate(now), foodLate(now) ? -1 : 0);

/**
 * The time of a meal on `day` when none was picked: now on today; on a day gone by the clock's
 * time, or the dinner hour when the sheet opened in the small hours (`late`).
 */
export const foodTimeOn = (day: string, now: Date, late: boolean): string =>
  late && day !== localDate(now) ? FOOD_LATE.time : foodTime(now);

/**
 * The time a logged line takes when it moves from day `from` to day `to` with its time untouched:
 * its own, but a small-hours time moved to an earlier day is that evening's dinner, and a time
 * still to come on today is now.
 */
export function foodTimeMoved(hhmm: string, from: string, to: string, now: Date): string {
  if (to < from && hhmm < FOOD_LATE.before) return FOOD_LATE.time;
  return to !== from && to === localDate(now) && hhmm > foodTime(now) ? foodTime(now) : hhmm;
}

export type FoodNutrients = { kcal: number; proteinG: number; fatG: number; carbG: number };

/** What nutrientsFor needs from a dish: the numbers of size M, quantity 1, and the size factors. */
export type FoodBase = FoodNutrients & { sizes: Record<FoodSize, number> };

/**
 * One dish the AI or the search picked, before the user confirms it. `asked`: the amount he said,
 * only when it is over FOOD_QTY.max and `quantity` holds the cap, so the cap can be told to him.
 */
export type FoodPick = { foodId: string; size: FoodSize; quantity: number; asked?: number };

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
 * "Món quen vừa đủ": from the evening on, the usual dishes that would best close what is left of
 * today's targets, to log in one tap. A Forge choice, no trial behind the numbers: at least
 * `minLeftKcal` left (less is no meal), a dish may pass the calories left by `over` (a target is
 * hit within a tenth, never to the kcal) and must close at least `minShare` of them (a coffee does
 * not answer 800 kcal), at most `max` dishes, from `fromTime` in Vietnam (earlier the day's meals
 * are still to come and a list would only be noise).
 */
export const FOOD_SUGGEST = {
  minLeftKcal: 200,
  over: 0.1,
  minShare: 0.25,
  max: 3,
  fromTime: "17:00",
} as const;

/** Whether `now` is late enough in the day to suggest dishes (not in the small hours: foodLate). */
export const foodSuggestTime = (now: Date): boolean => foodTime(now) >= FOOD_SUGGEST.fromTime;

/**
 * The usual dishes (`recent`, most often eaten first) that best close what is left today: how near
 * a dish brings the calories to the target, plus the share of the protein still short it leaves
 * open. More protein than is short costs nothing; a dish over the calories left by more than
 * FOOD_SUGGEST.over, or closing under FOOD_SUGGEST.minShare of them, is left out. `leftProteinG` is null when protein is not a target to reach (a
 * ceiling, as with kidney disease): then only the calories count, and nothing suggests eating
 * more protein. One line per dish name (its best size), best first, ties by how often it is eaten.
 */
export function suggestFoods(x: {
  recent: readonly RecentFood[];
  leftKcal: number;
  leftProteinG: number | null;
}): RecentFood[] {
  const { leftKcal, leftProteinG } = x;
  if (leftKcal < FOOD_SUGGEST.minLeftKcal) return [];
  const short = leftProteinG !== null && leftProteinG > 0 ? leftProteinG : null;
  const scored = x.recent
    .filter(
      (f) =>
        f.kcal >= leftKcal * FOOD_SUGGEST.minShare && f.kcal <= leftKcal * (1 + FOOD_SUGGEST.over),
    )
    .map((food, order) => ({
      food,
      order,
      score:
        Math.abs(leftKcal - food.kcal) / leftKcal +
        (short === null ? 0 : Math.max(0, short - food.proteinG) / short),
    }))
    .sort((a, b) => a.score - b.score || a.order - b.order);
  const names = new Set<string>();
  const out: RecentFood[] = [];
  for (const { food } of scored) {
    if (names.has(food.name)) continue;
    names.add(food.name);
    out.push(food);
    if (out.length === FOOD_SUGGEST.max) break;
  }
  return out;
}

/**
 * A dish the store does not have, as the AI estimated it for ONE portion as it assumed it ("1 đĩa
 * ~350 g"); `quantity` is how many he said. Logged as a custom line with estimate=true, the numbers
 * times quantity; the user may change them first.
 */
export type FoodEstimate = {
  name: string;
  portion: string;
  kcal: number;
  proteinG: number;
  fatG: number;
  carbG: number;
  // Optional here only so older callers still compile: the API's parser drops a reply line without
  // any of them (spec §5.3), so every estimate it sends has them all.
  quantity?: number;
  grams?: number;
  parts?: Array<{ n: string; g: number }>;
  alcoholG?: number;
  nhom?: string;
  /** Shown but not ticked: its energy is 15-25 % off, or it is far from store dishes like it. */
  flagged?: true;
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

/** The `asked` of a pick: the amount snapped as toQuantity does, when that is over the cap. */
export function overCap(n: number): { asked?: number } {
  const q = Math.round(n / FOOD_QTY.step) * FOOD_QTY.step;
  return q > FOOD_QTY.max ? { asked: q } : {};
}

// Normalized unit words. Dropped only right after an amount: "cái" (unit) and "cải" (greens) are
// both "cai", so "cải xào" must keep its first word. The dish checker (content foodCheck.ts) allows
// only these as a serving's unit.
export const UNITS: ReadonlySet<string> = new Set([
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
  // lát, củ, khúc, khoanh, bịch, thanh, múi, viên. Not bìa, nắm, cây (spec §5.1): "cay" is also
  // mì cay, "nam" nấm and nậm.
  "lat",
  "cu",
  "khuc",
  "khoanh",
  "bich",
  "thanh",
  "mui",
  "vien",
]);
// A unit word that starts a name: "1 thanh long" is a dragon fruit, not a bar of "long", and the word
// left over would find some other dish. ponytail: the common ones only; add a name when one turns up.
const UNIT_NAMES = new Set([
  "thanh long",
  "thanh tra",
  "thanh mai",
  "cu dau",
  "cu cai",
  "cu san",
  "cu kieu",
  "cu den",
  "cu sen",
  "cu nang",
  "khuc bach",
]);
// Spelled counts. All but "một" (and "nửa") count only before a unit word: "ba" also starts
// "bánh" and "ba chỉ", "nam" is nấm too, "muoi" is muối.
const NUMBER_WORDS = new Map([
  ["hai", 2],
  ["ba", 3],
  ["bon", 4],
  ["nam", 5],
  ["sau", 6],
  ["bay", 7],
  ["tam", 8],
  ["chin", 9],
  ["muoi", 10],
]);
/**
 * Whether a spelled count really is one. "nam" and "muoi" lost their tones: as typed, "nấm" and
 * "muối" are dishes. Typed without tones, they count only with a dish behind a unit that is not one
 * itself ("nam to pho", not "nam hop" nor "nam cuon thit").
 */
function spelledCount(first: string, unit: string, dish: string, typed: string): boolean {
  if (first !== "nam" && first !== "muoi") return true;
  const nfc = typed.normalize("NFC");
  if (/(?:^|\s)(?:nấm|muối)(?:\s|$)/iu.test(nfc)) return false;
  if (/(?:^|\s)(?:năm|mười)(?:\s|$)/iu.test(nfc)) return true;
  return dish !== "" && unit !== "cuon" && unit !== "xien";
}
const NUMBER = /^\d+(?:[.,]\d+)?$/;
// A count after the dish: "bún bò x2", "phở bò ×2" (or "phở bò 2 tô", with its unit).
const TRAILING = /^[x×](\d+(?:[.,]\d+)?)$/;
// A weight anywhere in the text, millilitres for a drink: "200 g ức gà", "ức gà 200g", "1.000 g
// cơm". Not a clock time: "12g30", nor an hour glued to its g ("sáng 7g ăn phở" is 7 giờ). ponytail:
// so a glued weight of 24 g or less ("20g whey") stays one serving, as it always was; "20 g whey"
// reads.
const GRAMS =
  /(?:^| )(?!(?:[01]?\d|2[0-4])g(?= |$))(\d{1,3}(?:\.\d{3})+|\d+(?:[.,]\d+)?) ?(?:g|gr|gam|gram|ml)(?= |$)/;

/** "1,5" and "1.5" are one and a half; a dot before exactly 3 digits groups thousands ("1.000"). */
const numberOf = (s: string): number =>
  /^\d{1,3}(?:\.\d{3})+$/.test(s) ? Number(s.replace(/\./g, "")) : Number(s.replace(",", "."));

/**
 * Splits the amount off a typed dish: "2 trứng" → 2 + "trung", "1,5 tô phở" → 1.5 + "pho",
 * "nửa ổ bánh mì" → 0.5 + "banh mi", "ba quả trứng" → 3 + "trung", "một tô rưỡi phở" → 1.5 + "pho",
 * "bún bò x2" → 2 + "bun bo". `rest` is normalized; `unit` is the unit word dropped after a leading
 * amount, for the search to try it back ("1 quả bơ" is the fruit, "2 gỏi cuốn" the rolls), or the
 * unit word a name starts with, left in `rest` ("1 thanh long": the dish starts with thanh). A unit
 * with no dish after it ("2 tô") leaves nothing to search. The amount is 1 when there is none or it
 * is not usable (0 servings), else snapped like toQuantity. A weight typed with the dish comes out
 * of `rest`, and as `grams` when no amount comes with it ("200 g ức gà" → 200 g of "uc ga"): the
 * store turns it into servings. A typed count wins: "2 lon bia 330ml" is two cans.
 */
export function splitQuantity(text: string): {
  quantity: number;
  rest: string;
  grams?: number;
  unit?: string;
  asked?: number;
} {
  const all = normalizeVi(text);
  const g = GRAMS.exec(all);
  const grams = g?.[1] ? numberOf(g[1]) : 0;
  const words = (g ? all.replace(GRAMS, " ") : all).split(" ").filter(Boolean);
  const [first = "", second = "", third = ""] = words;
  let amount: number | undefined;
  let unit: string | undefined;
  if (NUMBER.test(first)) amount = numberOf(first);
  else if (first === "nua") amount = 0.5;
  else if (first === "mot") amount = 1;
  else if (NUMBER_WORDS.has(first) && UNITS.has(second) && spelledCount(first, second, third, text))
    amount = NUMBER_WORDS.get(first);
  if (amount !== undefined) {
    words.shift();
    // A unit word starting a name stays in it, still named: the dish must start with it.
    if (UNITS.has(words[0] ?? ""))
      unit = UNIT_NAMES.has(`${words[0]} ${words[1]}`) ? words[0] : words.shift();
    if (words[0] === "ruoi") {
      words.shift();
      amount += 0.5;
    }
    // "2 tô": a unit, no dish.
    if (unit && words.length === 0) unit = undefined;
  } else {
    // "phở bò 2 tô", "bún bò x2"
    const last = words.length >= 3 && UNITS.has(words.at(-1) ?? "") ? 2 : 1;
    const n = words.at(-last) ?? "";
    // Over the cap, "N unit" is a name, not a count: "bia 333 lon". An "x20" is meant as a count.
    const counted = last === 2 && NUMBER.test(n) && numberOf(n) <= FOOD_QTY.max;
    const tail = TRAILING.exec(n)?.[1] ?? (counted ? n : undefined);
    if (tail && words.length > last) {
      amount = numberOf(tail);
      words.splice(-last);
    }
  }
  const rest = words.join(" ");
  if (amount === undefined) return { quantity: 1, rest, ...(grams > 0 && { grams }) };
  return { quantity: toQuantity(amount) ?? 1, rest, ...(unit && { unit }), ...overCap(amount) };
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

/** Adds up picks of the same dish and size (first-seen order), at most FOOD_QTY.max each; `asked` keeps the sum. */
export function mergePicks(picks: readonly FoodPick[]): FoodPick[] {
  const merged = new Map<string, FoodPick>();
  for (const p of picks) {
    const key = `${p.foodId}|${p.size}`;
    const prev = merged.get(key);
    const sum = (prev?.asked ?? prev?.quantity ?? 0) + (p.asked ?? p.quantity);
    merged.set(key, { ...p, quantity: Math.min(sum, FOOD_QTY.max), ...overCap(sum) });
  }
  return [...merged.values()];
}
