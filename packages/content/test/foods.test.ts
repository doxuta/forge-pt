import { FOOD_ESTIMATE_SOURCE, normalizeVi, nutrientsFor, syncOpSchema } from "@forge/engine";
import { describe, expect, it } from "vitest";
import { FOOD_CATEGORIES, foodById, foods, guessFoods, searchFoods } from "../src/foods.ts";

const TARGETS = {
  "bun-pho-mi": 60,
  com: 40,
  "banh-xoi-chao": 25,
  "do-uong": 25,
  "che-an-vat": 20,
  gym: 30,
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

const count = (category: string) => foods.filter((f) => f.category === category).length;
const top = (q: string) => searchFoods(q).foods[0];

describe("foods.json", () => {
  it("keeps ids and normalized names unique", () => {
    expect(new Set(foods.map((f) => f.id)).size).toBe(foods.length);
    expect(new Set(foods.map((f) => normalizeVi(f.nameVi))).size).toBe(foods.length);
    for (const f of foods) expect(foodById(f.id)).toBe(f);
    expect(foodById("no-such-dish")).toBeUndefined();
  });

  it("never repeats a search label: names and aliases are distinct across the store", () => {
    const labels = foods.flatMap((f) => [f.nameVi, ...f.aliases].map(normalizeVi));
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("fills each group within ±20% of its target, plus at most 15 add-ons", () => {
    for (const [category, target] of Object.entries(TARGETS)) {
      expect(count(category), category).toBeGreaterThanOrEqual(target * 0.8);
      expect(count(category), category).toBeLessThanOrEqual(target * 1.2);
    }
    expect(count("them")).toBeLessThanOrEqual(15);
    expect(foods.every((f) => FOOD_CATEGORIES.includes(f.category))).toBe(true);
  });

  it("has at least 15 Đà Nẵng dishes, starting with the owner's list", () => {
    expect(foods.filter((f) => f.region === "da-nang").length).toBeGreaterThanOrEqual(15);
    for (const id of DA_NANG) expect(foodById(id)?.region, id).toBe("da-nang");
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
      "bun-cha",
      "bun-cha-ca",
      "bun-cha-gio",
      "bun-chay",
    ]);
    expect(searchFoods("nem").foods.map((f) => f.id)).toEqual([
      "nem-lui", // the name starts with it
      "bun-mam-nem", // a word of the name ("nêm" without its accent)
      "bun-nem-nuong",
      "bun-cha-gio", // alias "bún nem"
      "cha-gio", // alias "nem rán"
    ]);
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

  it("ignores grams typed in the query", () => {
    expect(top("200g ức gà")?.id).toBe("uc-ga-luoc");
  });

  it("puts plain rice first for cơm", () => {
    expect(top("1 chén cơm")?.id).toBe("com-trang");
  });
});

describe("guessFoods", () => {
  it("splits on với and kèm, and skips a part the store does not have", () => {
    expect(guessFoods("phở bò với 1 đĩa cơm cháy chà bông").map((p) => p.foodId)).toEqual([
      "pho-bo",
    ]);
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

  it("skips parts it cannot match", () => {
    expect(guessFoods("món lạ quá, phở gà")).toEqual([
      { foodId: "pho-ga", size: "M", quantity: 1 },
    ]);
    expect(guessFoods("không biết")).toEqual([]);
  });
});
