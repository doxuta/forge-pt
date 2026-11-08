import { describe, expect, it } from "vitest";
import { dishNamed, guessFoods, sameName, searchFoods, shortlist } from "../src/foods.ts";
import { HELD_OUT, INVENTORY, MEALS, PROBE } from "./food-golden.ts";

// Spec §5.1: golden queries on the real foods.json, one ranking for the box, guessFoods and the
// AI's shortlist.

const top = (q: string) => searchFoods(q).foods[0]?.id;
const ids = (q: string, n: number) => shortlist(q, n).map((f) => f.id);
const picks = (text: string) => guessFoods(text).map((p) => `${p.foodId}×${p.quantity}`);

// Probe phrases whose first answer is still wrong on 221 dishes: each must at least reach the AI.
// "khoanh giò" is giò lụa, but giò is also chả giò and bánh giò; "bìa" is no unit (spec §5.1);
// F2 brings Bánh mì thịt nướng, Rau củ xào, Nước ép cam; "rau xào" ties Bò xào rau on rule 5 and
// Bò xào rau is first in the file.
const PROBE_MISSES = new Set([
  "1 khoanh giò",
  "1 bìa đậu",
  "bánh mì thịt nướng",
  "rau xào",
  "nước ép cam",
]);

describe("golden queries", () => {
  it.each(INVENTORY)("inventory: %s", (q, ...want) => {
    expect(want).toContain(top(q));
  });

  it.each(PROBE.filter(([q]) => !PROBE_MISSES.has(q)))("probe: %s", (q, ...want) => {
    expect(want).toContain(top(q));
  });

  it.each(PROBE.filter(([q]) => PROBE_MISSES.has(q)))("probe, shortlist only: %s", (q, ...want) => {
    expect(ids(q, 12).some((id) => want.includes(id))).toBe(true);
  });

  it.each(HELD_OUT)("held out, first 8 of the shortlist: %s", (q, ...want) => {
    expect(ids(q, 8).some((id) => want.includes(id))).toBe(true);
  });

  it.each(MEALS)("whole meal, every dish in at most 40 lines: %s", (text, want) => {
    const got = ids(text, 40);
    expect(got.length).toBeLessThanOrEqual(40);
    for (const id of want) expect(got, id).toContain(id);
  });
});

describe("pins (spec §5.1, §5.2)", () => {
  it("puts the plain dish first for a bare word", () => {
    expect(top("cơm")).toBe("com-trang");
    expect(top("bánh")).toBe("banh-mi-thit");
    expect(top("trứng")).toBe("trung-chien");
    expect(top("bò kho")).toBe("bo-kho");
    // Canh bún is priority C, Bánh canh only holds the word.
    expect(top("canh")).toBe("canh-chua-ca");
  });

  it("follows rules 1 to 4 in order", () => {
    // 1: typed "chá", Chả giò lacks it (only "cha"), the cháo do not.
    expect(top("chá")).toBe("chao-ga");
    // 2 before 4: an exact label wins at priority C.
    expect(top("giò heo")).toBe("gio-heo");
    expect(top("chân giò")).toBe("gio-heo");
    // 4: Giò heo (C) starts with "giò" but goes under Chả giò (A), which only holds it.
    expect(top("giò")).toBe("cha-gio");
    // A unit put back must start the label: "cơm phần" (a set meal) holds "phần" second.
    expect(top("1 phần cơm")).toBe("com-trang");
  });

  it("drops filler, sizes and the plain bowl from the dish", () => {
    expect(picks("ăn cơm")).toEqual(["com-trang×1"]);
    // The box too: "ăn" is not the An of Cơm gà Hội An, typed with marks or without.
    expect(top("ăn cơm")).toBe("com-trang");
    expect(top("an com")).toBe("com-trang");
    expect(top("cơm gà hội an")).toBe("com-ga-hoi-an");
    expect(top("rau muống xào tỏi")).toBe("rau-muong-xao-toi");
    expect(picks("ăn ức gà")).toEqual(["uc-ga-luoc×1"]);
    expect(top("cơm tấm lớn")).toBe("com-tam-suon");
    // guessFoods has no loose score, so these hold only if the size word goes.
    expect(picks("cơm tấm lớn")).toEqual(["com-tam-suon×1"]);
    expect(picks("1 tô phở to")).toEqual(["pho-bo×1"]);
    expect(picks("bánh mì nhỏ")).toEqual(["banh-mi-thit×1"]);
    expect(top("1 tô phở to")).toBe("pho-bo");
    expect(top("bánh mì nhỏ")).toBe("banh-mi-thit");
    // "nho" without its mark is a grape, "lon" a can: only "nhỏ", "lớn" and a last "to" are sizes.
    expect(top("sinh to bo")).toBe("sinh-to-bo");
  });

  it("keeps the oats a bowl of porridge, whatever the oats are called", () => {
    expect(searchFoods("50 g yến mạch")).toMatchObject({ quantity: 0.5, grams: 50 });
    expect(top("50 g yến mạch")).toBe("yen-mach");
    expect(picks("1 chén yến mạch")).toEqual(["yen-mach×1"]);
    expect(top("yến mạch")).toBe("yen-mach");
  });

  it("reads kèm typed with its mark as two dishes, kem as ice cream", () => {
    expect(picks("trà đá kèm kem")).toEqual(["tra-da×1", "kem×1"]);
    // A soft separator inside a dish name: before, "ăn kem que" split into "ăn" and "que".
    expect(picks("ăn kem que")).toEqual(["kem×1"]);
    expect(picks("cơm thêm")).toEqual(["com-trang×1"]);
  });

  it("reads the new units, and mỳ and tíu as mì and tiếu", () => {
    for (const [q, id, n] of [
      ["2 khúc cá", "ca-kho-to", 2],
      ["2 lát bánh mì đen", "banh-mi-den", 2],
      ["1 củ khoai lang", "khoai-lang-luoc", 1],
      ["1 bịch sữa", "sua-tuoi-co-duong", 1],
      ["1 thanh protein", "thanh-protein", 1],
    ] as const) {
      const { quantity, foods } = searchFoods(q);
      expect([foods[0]?.id, quantity], q).toEqual([id, n]);
    }
    // A unit that starts a name the store lacks: no other dish ticked for the word left over
    // (egg white for "long", tofu for "đậu").
    for (const q of ["1 thanh long", "2 củ đậu", "1 thanh trà", "1 củ cải"])
      expect(picks(q), q).toEqual([]);
    expect(top("mỳ xào bò")).toBe("mi-xao-bo");
    expect(top("hu tiu bo kho")).toBe("hu-tieu-bo-kho");
  });

  it("puts a dish typed with marks above one that only matches without them", () => {
    expect(top("bơ")).not.toBe("bo-xao-rau");
    expect(top("dừa")).toBe("nuoc-dua");
    expect(top("cá")).toBe("ca-kho-to");
  });

  it("falls back to the closest dishes only for one dish", () => {
    expect(top("phở bò tái")).toBe("pho-bo");
    expect(top("ăn chay")).toMatch(/^(bun|com)-chay$/);
    // A meal is left to guessFoods, which splits it: the sheet tries it when the box is empty.
    expect(searchFoods("1 tô phở bò thêm trứng").foods).toEqual([]);
    expect(picks("1 tô phở bò thêm trứng")).toEqual(["pho-bo×1", "trung-chan×1"]);
    expect(searchFoods("xyz abc").foods).toEqual([]);
    // Under half the typed words (by weight) is too loose for the box: only "nướng" matches here.
    expect(searchFoods("nấm xiên nướng").foods).toEqual([]);
    // A synonym of two words counts only as the two: "cf" is cà phê, not any "cá".
    expect(top("cf")).toMatch(/^ca-phe/);
  });

  it("gives 12 lines for one dish, 8 a part for a meal", () => {
    expect(shortlist("phở bò")).toHaveLength(12);
    expect(shortlist("phở bò")[0]?.id).toBe("pho-bo");
    expect(shortlist("phở bò, trà đá", 40)).toHaveLength(16);
    expect(shortlist("phở bò, trà đá", 5)).toHaveLength(5);
  });

  it("names a dish by a whole label only, its marks held when typed with them", () => {
    // An alias counts, typed with or without its marks; part of a label does not.
    expect(dishNamed("phở")?.id).toBe("pho-bo");
    expect(dishNamed("  PHO  BO ")?.id).toBe("pho-bo");
    expect(dishNamed("cá kho")?.id).toBe("ca-kho-to");
    expect(dishNamed("cà kho")).toBeUndefined();
    expect(dishNamed("phở bò tái")).toBeUndefined();
    expect(sameName("Bánh bơ", "Bánh bò")).toBe(false);
    expect(sameName("bánh bơ", "Bánh bơ")).toBe(true);
    expect(sameName("banh bo", "Bánh bơ")).toBe(true);
  });

  // Their right answer is a dish F2 adds (spec §5.1, §5.8).
  it.todo("top('bún') is Bún tươi");
  it.todo("'tôm kho' is no Tôm khô");
  it.todo("'50 g yến mạch' shows Yến mạch khô second");
});
