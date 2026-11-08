import { FOOD_ESTIMATE_SOURCE } from "@forge/engine";
import { describe, expect, it } from "vitest";
import { checkFood, foodContext, PACKED_SIZES, type PortalRow, SIZES } from "../src/foodCheck.ts";
import { type Food, foodById, foods } from "../src/foods.ts";

// The rules a frozen store dish breaks, written out so a new problem on an old dish, or any problem
// on an appended one, fails. Their numbers and units stay (spec §3): eggs come in 0.85/1.15 sizes,
// and "cây", "nắm", "bìa" are not unit words (spec §5.1 keeps them out of UNITS).
const FROZEN = [
  "trung-chien sizes",
  "kem unit",
  "xuc-xich-nuong unit",
  "hot-vit-lon sizes",
  "dau-phong-rang unit",
  "trung-ga-luoc sizes",
  "trung-cut-luoc sizes",
  "long-trang-trung sizes",
  "hat-dieu unit",
  "hanh-nhan unit",
  "dau-phu-luoc unit",
  "trung-chan sizes",
  "hot-vit-muoi sizes",
];

// An invented dish that passes: 4·6 + 4·34 + 9·10 = 250 kcal in 100 g.
const ok: Food = {
  id: "banh-thu",
  nameVi: "Bánh thử",
  aliases: [],
  category: "banh-xoi-chao",
  priority: "B",
  serving: "1 cái",
  grams: 100,
  kcal: 250,
  proteinG: 6,
  fatG: 10,
  carbG: 34,
  sizes: { ...SIZES },
  source: FOOD_ESTIMATE_SOURCE,
  verified: false,
};

/** The rules a set of rows breaks, checked against the store too when `store`. */
function rules(rows: object[], { store = false, portal = [] as PortalRow[] } = {}) {
  const all = [...(store ? foods : []), ...(rows as Food[])];
  const ctx = foodContext(all, portal);
  return rows.flatMap((r) => checkFood(r, ctx).map((p) => `${p.rule} ${p.level}`));
}

describe("checkFood", () => {
  it("passes every store dish but the frozen exceptions", () => {
    const ctx = foodContext(foods);
    const got = foods.flatMap((f) => checkFood(f, ctx).map((p) => `${p.id} ${p.rule}`));
    expect(got).toEqual(FROZEN);
  });

  it("passes a good invented dish, with or without a note", () => {
    expect(rules([ok], { store: true })).toEqual([]);
    expect(rules([{ ...ok, note: "vì sao" }])).toEqual([]);
  });

  it("fails what the schema rejects: an unknown group, a name over 60", () => {
    expect(rules([{ ...ok, category: "pizza" }])).toEqual(["schema error"]);
    expect(rules([{ ...ok, nameVi: "B".repeat(61) }])).toEqual(["schema error"]);
  });

  it("fails a verified dish or another source", () => {
    expect(rules([{ ...ok, verified: true }])).toEqual(["source error"]);
    expect(rules([{ ...ok, source: "USDA" }])).toEqual(["source error"]);
  });

  it("fails a label that is not NFC", () => {
    expect(rules([{ ...ok, nameVi: ok.nameVi.normalize("NFD") }])).toEqual(["nfc error"]);
  });

  it("fails kcal over 15% off Atwater", () => {
    expect(rules([{ ...ok, kcal: 300 }])).toEqual(["atwater error"]);
  });

  it("fails a dish whose 10 × size L is over the outbox cap", () => {
    // 4·50 + 4·190 + 9·60 = 1500 kcal: × 1.4 × 10 = 21000.
    const big = { ...ok, grams: 400, kcal: 1500, proteinG: 50, carbG: 190, fatG: 60 };
    expect(rules([big])).toEqual(["cap error"]);
    expect(rules([{ ...big, kcal: 1420, proteinG: 47, carbG: 180, fatG: 57 }])).toEqual([]);
  });

  it("fails kcal per gram outside the group's band", () => {
    expect(rules([{ ...ok, grams: 20 }])).toEqual(["band error"]);
  });

  it("wants 0.7/1.4 sizes, and 0.5/1.5 for packaged goods and 100 g servings", () => {
    expect(rules([{ ...ok, sizes: { ...PACKED_SIZES } }])).toEqual(["sizes error"]);
    expect(rules([{ ...ok, category: "dong-goi" }])).toEqual(["sizes error"]);
    expect(rules([{ ...ok, category: "dong-goi", sizes: { ...PACKED_SIZES } }])).toEqual([]);
  });

  it("wants a serving of 1 engine unit word, or 100 g outside drinks", () => {
    expect(rules([{ ...ok, serving: "1 mẹt" }])).toEqual(["unit error"]);
    expect(rules([{ ...ok, serving: "100 g", sizes: { ...PACKED_SIZES } }])).toEqual([]);
    const drink = { ...ok, category: "do-uong", serving: "100 g", grams: 300 };
    expect(rules([{ ...drink, sizes: { ...PACKED_SIZES } }])).toEqual(["unit error"]);
  });

  it("puts drinks in do-uong, where their grams read as ml", () => {
    expect(rules([{ ...ok, nameVi: "Trà thử" }])).toEqual(["drink error"]);
    expect(rules([{ ...ok, serving: "1 lon" }])).toEqual(["drink error"]);
    // Chè comes in a glass and stays a dessert.
    expect(rules([{ ...ok, nameVi: "Chè thử", serving: "1 ly" }])).toEqual([]);
  });

  it("names no new dish exactly as a pinned short word", () => {
    expect(rules([{ ...ok, nameVi: "Cơm tấm", category: "com" }])).toEqual(["pinned error"]);
    // Compared with marks: cốm is not cơm.
    expect(rules([{ ...ok, nameVi: "Cốm" }])).toEqual([]);
  });

  it("gives a raw ingredient no bare alias (spec §5.2: Yến mạch khô)", () => {
    // 4·17 + 4·66 + 9·7 = 395 ≈ 389 kcal in 100 g.
    const oats = {
      ...ok,
      nameVi: "Yến mạch khô",
      category: "nguyen-lieu",
      serving: "100 g",
      kcal: 389,
      proteinG: 17,
      carbG: 66,
      fatG: 7,
      sizes: { ...PACKED_SIZES },
    };
    expect(rules([oats])).toEqual([]);
    expect(rules([{ ...oats, aliases: ["yến mạch cán khô"] }])).toEqual([]);
    expect(rules([{ ...oats, aliases: ["yến mạch"] }])).toEqual(["raw-alias error"]);
  });

  it("wants alcoholG on an alcoholic drink, read with marks", () => {
    // 4·48 = 192 ≈ 200: Atwater alone would not catch it.
    const drink = { ...ok, category: "do-uong", serving: "1 ly", grams: 200, kcal: 200 };
    const sweet = { ...drink, proteinG: 0, fatG: 0, carbG: 48 };
    expect(rules([{ ...sweet, nameVi: "Cocktail thử" }])).toEqual(["alcohol error"]);
    expect(rules([{ ...sweet, nameVi: "Cocktail thử", alcoholG: 1 }])).toEqual([]);
    expect(rules([{ ...sweet, nameVi: "Bia thử không cồn" }])).toEqual([]);
    expect(rules([{ ...ok, nameVi: "Bò bía thử" }])).toEqual([]);
    // Cooked with beer is no drink.
    expect(rules([{ ...ok, nameVi: "Bánh hấp bia" }])).toEqual([]);
  });

  it("keeps ids and labels unique across the store and every chunk", () => {
    expect(rules([ok, { ...ok, nameVi: "Bánh thử hai" }])).toEqual(["id error", "id error"]);
    expect(rules([{ ...ok, aliases: ["banh thu"] }])).toEqual(["label error", "label error"]);
    expect(rules([{ ...ok, nameVi: "Bò kho thử", aliases: ["bo kho"] }], { store: true })).toEqual([
      "label error",
    ]);
  });

  it("keeps a special or big bowl at least the plain one, a small one at most", () => {
    const pho = foodById("pho-bo")!;
    const like = (nameVi: string, k: number) => ({
      ...pho,
      id: `pho-${k * 10}`,
      nameVi,
      aliases: [],
      kcal: Math.round(pho.kcal * k),
      proteinG: pho.proteinG * k,
      fatG: pho.fatG * k,
      carbG: pho.carbG * k,
    });
    expect(rules([like("Phở bò đặc biệt", 0.8)], { store: true })).toEqual(["variant error"]);
    expect(rules([like("Phở bò nhỏ", 1.2)], { store: true })).toEqual(["variant error"]);
    expect(rules([like("Phở bò lớn", 1.3), like("Phở bò nhỏ", 0.7)], { store: true })).toEqual([]);
    // Big against small with no plain one between them.
    expect(rules([like("Phở thử lớn", 0.7), like("Phở thử nhỏ", 0.8)])).toEqual([
      "variant error",
      "variant error",
    ]);
  });

  it("asks for a note when an exact portal name is over 25% off", () => {
    const portal = (kcal: number, kind: PortalRow["kind"] = "dish") => [
      { name: "Bánh thử", kcal, kind },
    ];
    expect(rules([ok], { portal: portal(150) })).toEqual(["portal review"]);
    expect(rules([ok], { portal: [...portal(150), ...portal(240)] })).toEqual([]);
    // A food-table row is per 100 g: it counts only against a 100 g serving.
    expect(rules([ok], { portal: portal(150, "food") })).toEqual([]);
  });
});
