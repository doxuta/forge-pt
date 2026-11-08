import {
  FOOD_ESTIMATE_SOURCE,
  normalizeVi,
  nutrientsFor,
  syncOpSchema,
  UNITS,
} from "@forge/engine";
import { type Food, type FoodCategory, foodSchema } from "./foods.ts";

// The dish checker of spec §5.8: a dish that fails it never goes into foods.json. Run on a written
// chunk by scripts/check-foods.ts, and on the whole store by test/food-check.test.ts.

export type FoodProblem = {
  id: string;
  rule: string;
  /** error: must be fixed. review: passes only with a written `note` on the chunk row. */
  level: "error" | "review";
  message: string;
};

/** A row of the Viện Dinh dưỡng portal: a dish (no gram basis) or a food (per 100 g edible). */
export type PortalRow = { name: string; kcal: number; kind: "dish" | "food" };

/** What one dish is checked against: every dish of the store and of every chunk, itself included. */
export type FoodContext = {
  /** Normalized label (name or alias) → the id of each row carrying it, once per occurrence. */
  labels: Map<string, string[]>;
  ids: Map<string, number>;
  byId: Map<string, Pick<Food, "id" | "kcal">>;
  /** Normalized name → portal rows of that exact name. */
  portal: Map<string, PortalRow[]>;
};

type Labelled = Pick<Food, "id" | "nameVi" | "aliases" | "kcal">;

export function foodContext(
  all: readonly Labelled[],
  portal: readonly PortalRow[] = [],
): FoodContext {
  const ctx: FoodContext = {
    labels: new Map(),
    ids: new Map(),
    byId: new Map(),
    portal: new Map(),
  };
  for (const f of all) {
    ctx.ids.set(f.id, (ctx.ids.get(f.id) ?? 0) + 1);
    ctx.byId.set(f.id, f);
    for (const label of [f.nameVi, ...f.aliases]) {
      const key = normalizeVi(label);
      ctx.labels.set(key, [...(ctx.labels.get(key) ?? []), f.id]);
    }
  }
  for (const p of portal) {
    const key = normalizeVi(p.name);
    ctx.portal.set(key, [...(ctx.portal.get(key) ?? []), p]);
  }
  return ctx;
}

/**
 * kcal per gram (per ml for do-uong) of size M, by group. Derived 2026-11-08 from the 221 store
 * dishes (kcal/grams, min..max per group), the Viện Dinh dưỡng food table (energy per 100 g by
 * table group, e.g. oils 7.3-9, fruit 0.2-3 dried, drinks 0-3.9) and its dish table divided by the
 * inventory's typicalGrams for same-name rows (p5..p95 only: whole pots and 100 g guesses such as
 * Cốm làng Vòng 29.9 or Vịt om sấu 14 are noise), then widened so real dishes pass: spirits need
 * ~2.3 kcal/ml, dried fruit ~3.5, nuts ~7, pure fat 9. A sanity net against typos, not a target.
 */
export const KCAL_PER_G: Record<FoodCategory, readonly [number, number]> = {
  "bun-pho-mi": [0.4, 5], // store 0.72..4.73 (dry instant noodles), portal 0.57..2.21
  com: [0.8, 5], // store 1.13..1.75; cơm cháy is ~4.5
  "mon-man": [0.4, 5], // store 1.03..2.77; soft tofu ~0.5, chà bông ~4.5
  "hai-san": [0.4, 4.5], // store 0.9..1.6, portal 0.41..2.07
  canh: [0.1, 1.5], // store 0.34..0.51, portal 0.32
  "rau-dua": [0.1, 2.5], // store 0.2..0.72; gỏi with nuts and dressing ~2
  "banh-xoi-chao": [0.3, 5.5], // store 0.65..3.17, portal 0.55..5.08 (bánh rán)
  "che-an-vat": [0.3, 7.5], // store 0.87..6 (nuts), macadamia ~7.2
  "trai-cay": [0.15, 3.5], // store 0.35..0.68, food table 0.18..3.01 (dried banana)
  "do-uong": [0, 2.6], // store 0..0.95, portal ≤1.14, spirits ~2.3 per ml
  "lau-nhau": [0.5, 4.5], // portal 0.95..3.72
  "thuc-an-nhanh": [0.6, 4], // store 2.21..3.15, portal 2.04..2.99; ramen ~0.9
  "dong-goi": [0.15, 6.5], // food table: canned 0.19..6.8, sweets ≤5.4, snacks ~5.5
  "gia-vi": [0, 9], // food table: sauces 0.01..7, oils 7.3..9
  "nguyen-lieu": [0.05, 9], // food table: greens 0.1, dry rice 3.5, nuts ~6, fat 9
  gym: [0, 6.5], // store 0.4..6.25; creatine is 0
  them: [0.1, 9], // store 1.5..8.5
};

/** Spec §5.8: S/M/L of most dishes, and of packaged goods and 100 g servings. */
export const SIZES = { S: 0.7, M: 1, L: 1.4 } as const;
export const PACKED_SIZES = { S: 0.5, M: 1, L: 1.5 } as const;

/** The short words the search pins to a dish (spec §5.1): no new dish is named exactly that. */
export const PINNED_NAMES = [
  "Cơm",
  "Trứng",
  "Phở",
  "Bún bò",
  "Bánh mì",
  "Cơm tấm",
  "Sữa chua",
  "Bia",
  "Ức gà",
  "Gỏi cá",
];

// Compared with marks: "bia" is not bò bía, "to" is not tô.
const ALCOHOL = [
  "bia",
  "rượu",
  "soju",
  "sake",
  "whisky",
  "vodka",
  "cocktail",
  "mojito",
  "strongbow",
  "cider",
  "champagne",
];
const NO_ALCOHOL = ["không cồn", "0 độ"];
const RAW = ["sống", "khô", "tươi"];
// A name starting so is a drink: its grams are millilitres, which food-parse reads from do-uong.
const DRINK_HEADS = [
  "cà phê",
  "trà",
  "sinh tố",
  "nước ép",
  "nước ngọt",
  "nước suối",
  "nước khoáng",
  "nước dừa",
  "nước mía",
  "sữa tươi",
  "sữa đậu",
  "sữa hạt",
  "sữa hạnh nhân",
  "whey pha",
  "soda",
  "ca cao",
  "cacao",
  ...ALCOHOL,
];
// Variant words, by family and rank: a higher rank never has fewer kcal than a lower one.
const VARIANTS: ReadonlyArray<Record<string, number>> = [
  { nhỏ: -1, "cỡ nhỏ": -1, mini: -1, "": 0, lớn: 1, "cỡ lớn": 1, to: 1 },
  { "": 0, thường: 0, "đặc biệt": 1 },
];
const WEIGHT_SERVING = "100 g";

const asTyped = (s: string) => s.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
const hasWord = (name: string, w: string) => ` ${asTyped(name)} `.includes(` ${w} `);

/** Every problem of one dish row (a Food, plus an optional `note`). `ctx` must include the row. */
export function checkFood(row: unknown, ctx: FoodContext): FoodProblem[] {
  const { note: _, ...rest } = (row ?? {}) as { note?: unknown };
  const parsed = foodSchema.safeParse(rest);
  const id = typeof (rest as { id?: unknown }).id === "string" ? (rest as Food).id : "?";
  if (!parsed.success)
    return parsed.error.issues.map((i) => ({
      id,
      rule: "schema",
      level: "error",
      message: `${i.path.join(".") || "row"}: ${i.message}`,
    }));
  const f = parsed.data;
  const out: FoodProblem[] = [];
  const bad = (rule: string, message: string, level: FoodProblem["level"] = "error") =>
    out.push({ id: f.id, rule, level, message });

  if (f.verified || f.source !== FOOD_ESTIMATE_SOURCE)
    bad("source", `verified must be false and source "${FOOD_ESTIMATE_SOURCE}" (spec §3)`);

  for (const s of [f.nameVi, f.serving, ...f.aliases])
    if (s !== s.normalize("NFC")) bad("nfc", `"${s}" is not NFC`);

  const atwater = 4 * f.proteinG + 4 * f.carbG + 9 * f.fatG + 7 * (f.alcoholG ?? 0);
  if (Math.abs(atwater - f.kcal) > 0.15 * f.kcal)
    bad("atwater", `4P+4C+9F+7A is ${Math.round(atwater)}, kcal ${f.kcal}: over 15% apart`);

  // 10 × size L must still be a food.log the outbox and food_log_items' CHECK accept: kcal ≤ 20000
  // (M ≤ 1428 at L 1.4, ≤ 1333 at L 1.5), P/F/C ≤ 9999. CUSTOM_MAX bounds custom lines only.
  const op = {
    op: "food.log",
    id: "6f1c2a0e-5b7d-4c1e-9a3b-2d4e6f8a0b1c",
    loggedAt: "2026-11-02T05:00:00.000Z",
    day: "2026-11-02",
    foodId: f.id,
    name: f.nameVi,
    size: "L",
    quantity: 10,
    ...nutrientsFor(f, "L", 10),
  };
  if (!syncOpSchema.safeParse(op).success)
    bad(
      "cap",
      `10 × size L is ${op.kcal} kcal: over 20000 kcal or 9999 g, make the serving smaller`,
    );

  const [lo, hi] = KCAL_PER_G[f.category];
  const density = f.kcal / f.grams;
  if (density < lo || density > hi)
    bad("band", `${density.toFixed(2)} kcal/g is outside ${f.category} ${lo}..${hi}`);

  const want = f.category === "dong-goi" || f.serving === WEIGHT_SERVING ? PACKED_SIZES : SIZES;
  if (f.sizes.S !== want.S || f.sizes.L !== want.L)
    bad("sizes", `sizes must be S ${want.S} / L ${want.L}, not ${f.sizes.S} / ${f.sizes.L}`);

  const unit = /^1 (\S+)/.exec(f.serving)?.[1];
  if (f.serving === WEIGHT_SERVING) {
    if (f.category === "do-uong") bad("unit", `a drink's serving is in ml, not "${f.serving}"`);
  } else if (!unit || !UNITS.has(normalizeVi(unit)))
    bad("unit", `serving "${f.serving}" is not "1 <unit word of the engine>" nor "100 g"`);

  // Dry tea or coffee is an ingredient, not a drink.
  if (f.category !== "do-uong" && f.category !== "nguyen-lieu") {
    const name = asTyped(f.nameVi);
    if (
      unit === "lon" ||
      unit === "chai" ||
      DRINK_HEADS.some((h) => `${name} `.startsWith(`${h} `))
    )
      bad("drink", "a drink belongs in do-uong, where food-parse reads its grams as ml");
  }

  if (PINNED_NAMES.some((p) => asTyped(p) === asTyped(f.nameVi)))
    bad("pinned", `"${f.nameVi}" is a pinned short word (spec §5.8)`);

  // A bare alias ("yến mạch") is an exact label, which outranks the cooked dish (spec §5.1 rule 2).
  // ponytail: aliases only; the inventory names half its raw rows without the word (Nấm rơm, Bột mì),
  // and rule 3 already ranks those below cooked dishes.
  if (f.category === "nguyen-lieu")
    for (const alias of f.aliases)
      if (!RAW.some((w) => hasWord(alias, w)))
        bad("raw-alias", `raw ingredient alias "${alias}" must say sống, khô or tươi`);

  // Drinks only: Cơm rượu's little alcohol stays within Atwater's 15%, and Tôm hấp bia is no drink.
  if (
    f.category === "do-uong" &&
    f.alcoholG === undefined &&
    ALCOHOL.some((w) => hasWord(f.nameVi, w)) &&
    !NO_ALCOHOL.some((w) => asTyped(f.nameVi).includes(w))
  )
    bad("alcohol", "an alcoholic drink needs alcoholG");

  if ((ctx.ids.get(f.id) ?? 0) > 1) bad("id", `id ${f.id} is used more than once`);
  for (const label of [f.nameVi, ...f.aliases]) {
    const owners = ctx.labels.get(normalizeVi(label)) ?? [];
    if (owners.length > 1) {
      const others = owners.filter((o) => o !== f.id);
      const whose = others.length ? others.join(", ") : "itself or a row with its id";
      bad("label", `"${label}" is also a label of ${whose}`);
    }
  }

  for (const family of VARIANTS) {
    const name = asTyped(f.nameVi);
    const word = Object.keys(family).find((w) => w && hasWord(name, w)) ?? "";
    const base = word ? ` ${name} `.replace(` ${word} `, " ").trim() : name;
    for (const [other, rank] of Object.entries(family)) {
      if (rank === family[word]) continue;
      const owner = ctx.labels.get(normalizeVi(other ? `${base} ${other}` : base))?.[0];
      const them = owner && owner !== f.id ? ctx.byId.get(owner) : undefined;
      if (!them) continue;
      const up = (family[word] ?? 0) > rank;
      if (up ? f.kcal < them.kcal : f.kcal > them.kcal)
        bad("variant", `${f.kcal} kcal ${up ? "<" : ">"} ${them.id} ${them.kcal} kcal`);
    }
  }

  // The portal has no gram basis for dishes, so a dish is compared per serving, and a food-table
  // row (per 100 g) only with a 100 g serving. The nearest row of that exact name counts.
  const per100 = f.serving === WEIGHT_SERVING;
  const same = (ctx.portal.get(normalizeVi(f.nameVi)) ?? []).filter(
    (p) => p.kcal > 0 && (p.kind === "food") === per100,
  );
  if (same.length) {
    const off = Math.min(...same.map((p) => Math.abs(f.kcal - p.kcal) / p.kcal));
    if (off > 0.25)
      bad(
        "portal",
        `kcal ${f.kcal} is ${Math.round(off * 100)}% off the portal's ${same.map((p) => p.kcal).join(", ")}: say why in "note"`,
        "review",
      );
  }
  return out;
}
