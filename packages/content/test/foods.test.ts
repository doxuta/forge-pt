import { FOOD_ESTIMATE_SOURCE, normalizeVi, nutrientsFor, syncOpSchema } from "@forge/engine";
import { describe, expect, it } from "vitest";
import {
  FOOD_CATEGORIES,
  foodById,
  foods,
  guessFoods,
  searchFoods,
  servingsIn,
} from "../src/foods.ts";
import FROZEN from "./foods-frozen.json" with { type: "json" };

// dish-inventory.txt §3, "Mục tiêu 1": the 221 dishes after spec §5.7's moves, plus batches A and B
// (spec §5.8). Sinh tố whey, Whey pha sữa and Sữa hạnh nhân không đường are drinks, so do-uong has
// three more and gym three fewer.
const TARGETS = {
  "bun-pho-mi": 151,
  com: 85,
  "mon-man": 167,
  "hai-san": 46,
  canh: 51,
  "rau-dua": 79,
  "banh-xoi-chao": 116,
  "che-an-vat": 129,
  "trai-cay": 47,
  "do-uong": 151,
  "lau-nhau": 34,
  "thuc-an-nhanh": 33,
  "dong-goi": 56,
  "gia-vi": 45,
  "nguyen-lieu": 74,
  gym: 76,
} as const;

// Spec appendix A.1: the Đà Nẵng dishes the owner eats first.
const DA_NANG = [
  "mi-quang-ga",
  "mi-quang-tom-thit",
  "mi-quang-ca-loc",
  "mi-quang-ech",
  "bun-cha-ca",
  "banh-xeo",
  "banh-canh-ca-loc",
  "bun-mam-nem",
  "banh-trang-cuon-thit-heo",
  "be-thui",
  "banh-beo",
  "banh-nam",
  "banh-bot-loc",
  "nem-lui",
  "cao-lau",
  "bun-bo-hue",
  "goi-ca-nam-o",
];

// dish-inventory.json's da-nang rows among batches A and B (spec §5.7: region keeps da-nang).
const DA_NANG_ADDED = [
  "bun-bo-dac-biet",
  "mi-quang-thit-heo",
  "mi-quang-dac-biet",
  "ca-nuc-kho",
  "ca-nuc-chien",
  "ca-ngu-kho",
  "oc-hut",
  "bia-larue",
  "mam-nem",
  "ca-nuc-tuoi",
  "bun-bo-gio-heo",
  "bun-bo-tai",
  "bun-mam-nem-heo-quay",
  "bun-cha-ca-dac-biet",
  "mi-quang-ga-trung",
  "mi-quang-chay",
  "com-ga-tam-ky",
  "com-ca-nuc-kho",
  "com-ca-ngu-kho",
  "cha-bo-da-nang",
  "ca-nuc-kho-dua",
  "ca-nuc-hap",
  "ca-nuc-cuon-banh-trang",
  "ca-bac-ma-kho",
  "ca-bac-ma-chien",
  "ram-cuon-cai",
  "chip-chip-hap",
  "canh-chua-ca-nuc",
  "goi-mit",
  "banh-mi-hoi-an",
  "banh-uot-thit-nuong",
  "banh-trang-kep",
  "hoa-hong-trang",
  "banh-beo-nam-loc",
  "che-sau",
  "che-hue",
  "tau-hu-cocktail",
  "sua-chua-muoi",
  "kem-xoi",
  "xoai-xanh-mam-ruoc",
  "bon-bon",
  "soi-mi-quang-tuoi",
];

const count = (category: string) => foods.filter((f) => f.category === category).length;
const top = (q: string) => searchFoods(q).foods[0];

describe("foods.json", () => {
  it("keeps ids and normalized names unique", () => {
    expect(new Set(foods.map((f) => f.id)).size).toBe(foods.length);
    expect(new Set(foods.map((f) => normalizeVi(f.nameVi))).size).toBe(foods.length);
    for (const f of foods) expect(foodById(f.id)).toBe(f);
    expect(foodById("no-such-dish")).toBeUndefined();
  });

  it("keeps the 221 first dishes in place: same id, unit and numbers (spec §3)", () => {
    // [id, serving, grams, kcal, protein, fat, carb, alcohol, S, L] as set by the 2026-11-08 calorie
    // audit (grams are the edible part). Change them only on purpose, with the reason in the commit.
    const now = foods
      .slice(0, FROZEN.length)
      .map((f) => [
        f.id,
        f.serving,
        f.grams,
        f.kcal,
        f.proteinG,
        f.fatG,
        f.carbG,
        f.alcoholG ?? 0,
        f.sizes.S,
        f.sizes.L,
      ]);
    expect(FROZEN).toHaveLength(221);
    expect(now).toEqual(FROZEN);
    // The new ones come after, batch A (priority A) before batch B.
    const added = foods.slice(FROZEN.length).map((f) => f.priority);
    expect(added.indexOf("B")).toBeGreaterThan(added.lastIndexOf("A"));
  });

  it("never repeats a search label: names and aliases are distinct across the store", () => {
    const labels = foods.flatMap((f) => [f.nameVi, ...f.aliases].map(normalizeVi));
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("fills each group within ±20% of its target, plus at most 30 add-ons", () => {
    for (const [category, target] of Object.entries(TARGETS)) {
      expect(count(category), category).toBeGreaterThanOrEqual(target * 0.8);
      expect(count(category), category).toBeLessThanOrEqual(target * 1.2);
    }
    expect(count("them")).toBeLessThanOrEqual(30);
    expect(foods.every((f) => FOOD_CATEGORIES.includes(f.category))).toBe(true);
  });

  it("has at least 15 Đà Nẵng dishes, starting with the owner's list", () => {
    expect(foods.filter((f) => f.region === "da-nang").length).toBeGreaterThanOrEqual(15);
    for (const id of DA_NANG) expect(foodById(id)?.region, id).toBe("da-nang");
    const added = foods.slice(FROZEN.length).filter((f) => f.region === "da-nang");
    expect(added.map((f) => f.id)).toEqual(DA_NANG_ADDED);
  });

  it("orders sizes S < M = 1 < L", () => {
    for (const f of foods) {
      expect(f.sizes.M, f.id).toBe(1);
      expect(f.sizes.S, f.id).toBeLessThan(1);
      expect(f.sizes.L, f.id).toBeGreaterThan(1);
    }
  });

  it("keeps kcal within 15% of 4·protein + 4·carb + 9·fat (+ 7·alcohol)", () => {
    for (const f of foods) {
      const atwater = 4 * f.proteinG + 4 * f.carbG + 9 * f.fatG + 7 * (f.alcoholG ?? 0);
      expect(Math.abs(atwater - f.kcal), f.id).toBeLessThanOrEqual(0.15 * f.kcal);
    }
  });

  it("labels every unchecked number as an estimate and every checked one with its link", () => {
    for (const f of foods) {
      if (f.verified) expect(f.source, f.id).toMatch(/https?:\/\//);
      else expect(f.source, f.id).toBe(FOOD_ESTIMATE_SOURCE);
    }
  });

  it("turns every dish, even 10 × size L, into a food.log the outbox accepts", () => {
    for (const f of foods) {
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
      expect(syncOpSchema.safeParse(op).success, f.id).toBe(true);
    }
  });

  it("weighs a miếng of tofu as a piece, not a whole bìa (bìa is no unit, spec §5.1)", () => {
    for (const id of ["dau-phu-chien", "dau-phu-ap-chao"]) {
      const tofu = foodById(id)!;
      expect([tofu.serving, tofu.grams <= 60], id).toEqual(["1 miếng", true]);
    }
  });

  it("sells bubble tea as S 350 / M 500 / L 700 ml, and once with less sugar and no topping", () => {
    const tea = foodById("tra-sua-tran-chau")!;
    expect([tea.sizes.S, tea.sizes.M, tea.sizes.L].map((k) => k * tea.grams)).toEqual([
      350, 500, 700,
    ]);
    const light = foodById("tra-sua-it-duong")!;
    expect(light.nameVi).toBe("Trà sữa ít đường không topping");
    expect(light.kcal).toBeLessThan(tea.kcal);
  });
});

describe("searchFoods", () => {
  it("finds dishes typed without diacritics", () => {
    expect(top("pho bo")?.nameVi).toBe("Phở bò");
    expect(top("mi quang")?.nameVi).toMatch(/^Mì Quảng/);
    expect(top("dau phu")?.nameVi.toLowerCase()).toContain("đậu phụ");
    expect(top("phở bò")?.id).toBe("pho-bo");
  });

  it("reads the amount in front: 2 trung is an egg, twice", () => {
    const { quantity, foods: hits } = searchFoods("2 trung");
    expect(quantity).toBe(2);
    expect(normalizeVi(hits[0]!.nameVi)).toMatch(/^trung/);
    expect(searchFoods("1 tô phở bò").quantity).toBe(1);
    expect(searchFoods("nửa ổ bánh mì")).toMatchObject({ quantity: 0.5 });
  });

  it("ranks the exact name, then names starting with the query, then words in a name, then aliases", () => {
    // Ties keep store order. "chay" starts with "cha" too.
    expect(searchFoods("bun cha").foods.map((f) => f.id)).toEqual([
      "bun-cha", // the exact name
      "bun-cha-ca", // names starting with it
      "bun-cha-gio",
      "bun-cha-ca-dac-biet",
      "bun-thit-nuong-cha-gio", // both words in the name
      "bun-chay", // the name starts with the letters
      "bun-gio-heo", // an alias holds them
      "bun-bi",
    ]);
    expect(searchFoods("nem").foods.map((f) => f.id)).toEqual([
      "nem-lui", // the name starts with it, priority A, store order
      "nem-chua-ran",
      "nem-chua", // priority B
      "nem-nuong",
      "nem-nuong-cuon-banh-trang",
      "bun-nem-nuong", // a word of the name
      "cha-gio", // alias "nem rán", priority A
      "goi-cuon", // alias "nem cuốn", priority A
    ]);
    // "nêm" is not "nem" as typed: Bún mắm nêm comes after every "nem" (spec §5.1 rule 1).
    const nem = searchFoods("nem", 40).foods.map((f) => f.id);
    expect(nem.indexOf("bun-mam-nem")).toBeGreaterThan(nem.indexOf("bun-cha-gio"));
    // only an alias says "mỳ"
    expect(top("mỳ quảng ếch")?.id).toBe("mi-quang-ech");
  });

  it("matches word starts while typing and caps the list", () => {
    expect(top("pho b")?.id).toBe("pho-bo");
    expect(top("ca phe s")?.id).toBe("ca-phe-sua-da");
    expect(searchFoods("bun").foods).toHaveLength(8);
    expect(searchFoods("bun", 3).foods).toHaveLength(3);
  });

  it("returns nothing for an empty or unknown query", () => {
    expect(searchFoods("").foods).toEqual([]);
    expect(searchFoods("   ").foods).toEqual([]);
    expect(searchFoods("xyz abc").foods).toEqual([]);
    expect(searchFoods("2").foods).toEqual([]);
  });

  it("counts grams typed with the dish in servings of the dish found, never as x10", () => {
    // Ức gà luộc is a 150 g serving: 200 g is 1,33, so 1,5.
    for (const q of ["200 g ức gà", "200g ức gà", "ức gà 200g"]) {
      const { quantity, foods: hits } = searchFoods(q);
      expect([hits[0]?.nameVi, quantity], q).toEqual(["Ức gà luộc", 1.5]);
    }
    expect(searchFoods("300 g ức gà").quantity).toBe(2);
    // A drink's serving is in millilitres (trà đá: 300); at least half a serving, at most 10.
    const tea = searchFoods("trà đá 600ml");
    expect([tea.foods[0]?.id, tea.quantity]).toEqual(["tra-da", 2]);
    expect(searchFoods("10 g ức gà").quantity).toBe(0.5);
    expect(searchFoods("5000 g ức gà").quantity).toBe(10);
    // Counts without a weight are as before.
    expect(searchFoods("2 trứng").quantity).toBe(2);
    const pho = searchFoods("1 tô phở bò");
    expect([pho.foods[0]?.id, pho.quantity]).toEqual(["pho-bo", 1]);
  });

  it("keeps a typed count when a weight comes with it", () => {
    for (const [q, id, n] of [
      ["2 lon bia 330ml", "bia-lon", 2],
      ["2 hộp sữa chua 100g", "sua-chua-co-duong", 2],
      ["3 quả trứng 50g", "trung-chien", 3],
    ] as const) {
      const { quantity, foods: hits } = searchFoods(q);
      expect([hits[0]?.id, quantity], q).toEqual([id, n]);
    }
  });

  it("gives the weight for every dish found, each in its own servings", () => {
    // 200 g is 1,5 bowls of plain rice (150 g) but half a plate of cơm tấm sườn (400 g).
    const { foods: hits, quantity, grams } = searchFoods("200g cơm");
    expect([hits[0]?.id, quantity, grams]).toEqual(["com-trang", 1.5, 200]);
    const suon = hits.find((f) => f.id === "com-tam-suon")!;
    expect(servingsIn(suon, grams!)).toBe(0.5);
    expect(searchFoods("2 trứng").grams).toBeUndefined();
  });

  it("puts plain rice first for cơm", () => {
    expect(top("1 chén cơm")?.id).toBe("com-trang");
  });
});

describe("guessFoods", () => {
  it("keeps the amount said when a dish is over the cap, typed or weighed", () => {
    expect(guessFoods("40 tô phở bò")).toEqual([
      { foodId: "pho-bo", size: "M", quantity: 10, asked: 40 },
    ]);
    expect(guessFoods("10 tô phở bò")).toEqual([{ foodId: "pho-bo", size: "M", quantity: 10 }]);
    const pho = foodById("pho-bo")!;
    expect(guessFoods(`${pho.grams * 12} g phở bò`)).toEqual([
      { foodId: "pho-bo", size: "M", quantity: 10, asked: 12 },
    ]);
  });

  it("splits on với and kèm, and skips a part the store does not have", () => {
    // A made-up dish: Cơm cháy chà bông is in the store since spec §5.8.
    expect(guessFoods("phở bò với 1 đĩa bánh gõ lá xoan").map((p) => p.foodId)).toEqual(["pho-bo"]);
    const two = guessFoods("cơm tấm sườn kèm 1 ly trà đá").map((p) => p.foodId);
    expect(two[0]).toMatch(/^com-tam/);
    expect(two).toHaveLength(2);
  });

  it("splits a meal on commas, +, và and thêm, one top dish per part at size M", () => {
    const picks = guessFoods("1 tô phở bò thêm trứng");
    expect(picks[0]).toEqual({ foodId: "pho-bo", size: "M", quantity: 1 });
    expect(picks).toHaveLength(2);
    // "thêm" points at an add-on: the poached egg in the bowl, not a fried egg on rice.
    expect(picks[1]).toEqual({ foodId: "trung-chan", size: "M", quantity: 1 });
    expect(guessFoods("trứng")[0]?.foodId).not.toBe("trung-chan");
    expect(guessFoods("2 bánh mì, 1 ly cà phê sữa đá và chuối")).toEqual([
      { foodId: "banh-mi-thit", size: "M", quantity: 2 },
      { foodId: "ca-phe-sua-da", size: "M", quantity: 1 },
      { foodId: "chuoi", size: "M", quantity: 1 },
    ]);
  });

  it("keeps a decimal comma inside its amount and adds up repeats", () => {
    expect(guessFoods("1,5 chén cơm + canh chua")).toEqual([
      { foodId: "com-trang", size: "M", quantity: 1.5 },
      { foodId: "canh-chua-ca", size: "M", quantity: 1 },
    ]);
    expect(guessFoods("phở bò, phở bò")).toEqual([{ foodId: "pho-bo", size: "M", quantity: 2 }]);
  });

  it("reads grams in a sentence too, and a clock time as no weight", () => {
    expect(guessFoods("trưa ăn 200g ức gà, 1 chén cơm")).toEqual([
      { foodId: "uc-ga-luoc", size: "M", quantity: 1.5 },
      { foodId: "com-trang", size: "M", quantity: 1 },
    ]);
    // "7g" is 7 giờ wherever it stands.
    for (const [text, foodId] of [
      ["lúc 12g30 ăn phở bò", "pho-bo"],
      ["lúc 8g ăn phở bò", "pho-bo"],
      ["8g sáng ăn phở bò", "pho-bo"],
      ["sáng 7g ăn phở bò", "pho-bo"],
      ["7g ăn phở bò", "pho-bo"],
      ["ăn phở bò 7g", "pho-bo"],
      ["trưa nay 12g ăn cơm tấm", "com-tam-suon"],
      ["tối qua 20g ăn bún bò", "bun-bo-hue"],
    ])
      expect(guessFoods(text), text).toEqual([{ foodId, size: "M", quantity: 1 }]);
    // A count stays a count; an add-on's weight is in the add-on's servings (thêm thịt bò: 50 g).
    expect(guessFoods("tối qua ăn 2 lon bia 330ml")).toEqual([
      { foodId: "bia-lon", size: "M", quantity: 2 },
    ]);
    expect(guessFoods("phở bò thêm 50g thịt bò")).toEqual([
      { foodId: "pho-bo", size: "M", quantity: 1 },
      { foodId: "them-thit-bo", size: "M", quantity: 1 },
    ]);
  });

  it("reads amounts and dish names as people type them when AI is resting", () => {
    const ids = (text: string) => guessFoods(text).map((p) => `${p.foodId}×${p.quantity}`);
    for (const [text, want] of [
      // A thousands dot: 1 kg of rice, not 1 g.
      ["1.000 g cơm", ["com-trang×6.5"]],
      ["1.200 ml nước mía", ["nuoc-mia×3"]],
      // Spelled counts, rưỡi, and counts after the dish.
      ["ba quả trứng", ["trung-chien×3"]],
      ["hai tô phở", ["pho-bo×2"]],
      ["một tô rưỡi phở", ["pho-bo×1.5"]],
      ["phở bò 2 tô", ["pho-bo×2"]],
      ["phở bò x2", ["pho-bo×2"]],
      ["bún bò huế x2", ["bun-bo-hue×2"]],
      // "8g" is 8 giờ, so the 2 still leads.
      ["8g sáng ăn 2 trứng", ["trung-chien×2"]],
      // A unit alone names no dish.
      ["2 tô", []],
      // Toneless filler that is the dish: giò, đa; a unit word that is the dish: quả bơ, gỏi.
      ["bánh giò và trà đá", ["banh-gio×1", "tra-da×1"]],
      ["sáng ăn bánh giò", ["banh-gio×1"]],
      ["bánh đa cua, trà đá", ["banh-da-cua×1", "tra-da×1"]],
      ["1 quả bơ", ["qua-bo×1"]],
      ["1 trái bơ", ["qua-bo×1"]],
      ["2 gỏi cuốn", ["goi-cuon×2"]],
      ["1 gỏi cá", ["goi-ca-nam-o×1"]],
      // Still filler when it is filler, and a word put back must be a whole word of the dish: "da"
      // never finds đậu, "to" never tôm, "qua" never quay.
      ["hôm qua ăn phở bò", ["pho-bo×1"]],
      ["đã ăn phở bò", ["pho-bo×1"]],
      ["lúc 7 giờ ăn bánh giò", ["banh-gio×1"]],
      ["hôm qua ăn bún chả giò", ["bun-cha-gio×1"]],
      ["hôm qua ăn chả giò", ["cha-gio×1"]],
      ["1 tô bún mắm", ["bun-mam×1"]],
      ["1 quả chả giò", ["cha-gio×1"]],
      ["tối qua đã ăn 2 lon bia 330ml", ["bia-lon×2"]],
    ] as const)
      expect(ids(text), text).toEqual(want);
    expect(searchFoods("1 quả bơ").foods[0]?.id).toBe("qua-bo");
    expect(searchFoods("2 gỏi cuốn").foods[0]?.id).toBe("goi-cuon");
  });

  it("skips parts it cannot match", () => {
    expect(guessFoods("món lạ quá, phở gà")).toEqual([
      { foodId: "pho-ga", size: "M", quantity: 1 },
    ]);
    expect(guessFoods("không biết")).toEqual([]);
  });
});

describe("dish words read as counts", () => {
  it("takes no amount or another dish from them, in the search box and without AI", () => {
    // Bia 333 is in the store since spec §5.8: a unit after its name is no part of it.
    expect(guessFoods("bia 333 lon")).toEqual([
      expect.objectContaining({ foodId: "bia-333", quantity: 1 }),
    ]);
    expect(searchFoods("bia 333 lon")).toMatchObject({ quantity: 1 });
    expect(searchFoods("bia 333 lon").foods[0]?.id).toBe("bia-333");
    // The search box may show loose matches for them (spec §5.1), but never as 5 or 10 of one.
    for (const text of ["nấm cuộn thịt", "nấm xiên nướng", "nấm hộp", "muối chai"]) {
      expect(guessFoods(text), text).toEqual([]);
      expect(searchFoods(text).quantity, text).toBe(1);
    }
  });
});
