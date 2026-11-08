import { describe, expect, it } from "vitest";
import { dishNamed, foodById, guessFoods, sameName, searchFoods, shortlist } from "../src/foods.ts";
import { HELD_OUT, INVENTORY, MEALS, PROBE } from "./food-golden.ts";

// Spec §5.1: golden queries on the real foods.json, one ranking for the box, guessFoods and the
// AI's shortlist.

const top = (q: string) => searchFoods(q).foods[0]?.id;
const ids = (q: string, n: number) => shortlist(q, n).map((f) => f.id);
const picks = (text: string) => guessFoods(text).map((p) => `${p.foodId}×${p.quantity}`);

// Probe phrases whose first answer is still wrong: each must at least reach the AI. "bìa" is no
// unit (spec §5.1), so "1 bìa đậu" is two words of no one dish; the store has no bún cá ngừ.
const PROBE_MISSES = new Set(["1 bìa đậu", "bún cá ngừ"]);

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
    // Bare too: the "Tam" of Cơm gà Tam Kỳ, typed as written, is no reason to pass cơm tấm.
    expect(top("com tam")).toBe("com-tam-suon");
    expect(picks("1 dia com tam")).toEqual(["com-tam-suon×1"]);
    // Canh bún is priority C, Bánh canh only holds the word.
    expect(top("canh")).toBe("canh-chua-ca");
  });

  it("follows rules 1 to 4 in order", () => {
    // 1: typed "chá", Chả giò lacks it (only "cha"), the cháo do not.
    expect(top("chá")).toBe("chao-ga");
    // 2 before 4: an exact label wins at priority C.
    expect(top("giò heo")).toBe("gio-heo");
    expect(top("chân giò")).toBe("gio-heo");
    // 4: Giò heo (C) starts with "giò" but goes under Chả giò (A), which only holds it; Giò thủ
    // (A) starts with it.
    expect(top("giò")).toBe("gio-thu");
    const gio = searchFoods("giò", 40).foods.map((f) => f.id);
    expect(gio.indexOf("gio-heo")).toBeGreaterThan(gio.indexOf("cha-gio"));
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

  it("ticks the raw or dry food for a weight of a bare ingredient", () => {
    // "50 g yến mạch" is dry oats (190 kcal), not half a bowl of porridge (78 kcal): a weight
    // typed with a bare name takes the raw dish that starts with it when the top dish does not.
    const [oats] = guessFoods("50 g yến mạch");
    expect(oats).toMatchObject({ foodId: "yen-mach-kho", quantity: 0.5 });
    expect(Math.round((foodById("yen-mach-kho")?.kcal ?? 0) * (oats?.quantity ?? 0))).toBe(190);
    expect(picks("100g yến mạch")).toEqual(["yen-mach-kho×1"]);
    // Not a special case: the same for other raw foods named after a dish's second word.
    expect(picks("100 g gạo lứt")).toEqual(["gao-lut-song×1"]);
    expect(picks("200 g bắp bò")).toEqual(["bap-bo-song×2"]);
    // A cooked dish that is named by the same words stays (golden: 200g ức gà is Ức gà luộc); no
    // weight, no change; and the box keeps the porridge first (spec §5.2).
    expect(picks("200g ức gà")).toEqual(["uc-ga-luoc×1.5"]);
    expect(picks("1 chén yến mạch")).toEqual(["yen-mach×1"]);
    expect(picks("yến mạch")).toEqual(["yen-mach×1"]);
    expect(picks("50 g cháo yến mạch")).toEqual(["yen-mach×0.5"]);
    expect(picks("whey với chuối và 50 g yến mạch")[2]).toBe("yen-mach-kho×0.5");
  });

  it("reads kèm typed with its mark as two dishes, kem as ice cream", () => {
    expect(picks("trà đá kèm kem")).toEqual(["tra-da×1", "kem×1"]);
    // A soft separator inside a dish name: before, "ăn kem que" split into "ăn" and "que".
    expect(picks("ăn kem que")).toEqual(["kem×1"]);
    expect(picks("cơm thêm")).toEqual(["com-trang×1"]);
    // A "kèm" in another part leaves this part's kem alone, in guessFoods and in the shortlist.
    const meal = "trà sữa kem phô mai, phở bò kèm rau";
    expect(picks(meal).slice(0, 2)).toEqual(["tra-sua-pho-mai×1", "pho-bo×1"]);
    // The shortlist: a bare "bo" after "bò kho," still reads as bò or bơ, so Bơ đậu phộng stays in.
    expect(ids("bò kho, bo", 40)).toContain("bo-dau-phong");
  });

  it("keeps a filler word that is part of a whole dish name (spec §3)", () => {
    for (const [q, id] of [
      ["Sữa chua uống", "sua-chua-uong"],
      ["Cơm chiên tỏi", "com-chien-toi"],
      ["Quả roi", "qua-roi"],
      ["Tỏi phi", "toi-phi"],
      ["2 ly sữa chua uống", "sua-chua-uong"],
      // In a sentence too, when typed with marks other than the filler's: tỏi is no tối.
      ["trưa ăn cơm chiên tỏi", "com-chien-toi"],
      ["tối qua ăn tỏi phi", "toi-phi"],
    ])
      expect(
        guessFoods(q).map((p) => p.foodId),
        q,
      ).toEqual([id]);
    expect(top("tối qua ăn tỏi phi")).toBe("toi-phi");
    expect(ids("tối qua ăn tỏi phi", 12)[0]).toBe("toi-phi");
  });

  it("matches each typed word to its own word of the label", () => {
    // "chè" must not ride on the "chén" the unit already took: Cơm trắng's "chén cơm" has no chè.
    const che = ["che-dau-xanh", "che-ba-mau", "che-thai"];
    for (const q of ["1 chén chè", "2 chén chè", "chén chè"]) expect(che, q).toContain(top(q));
    expect(picks("1 chén chè")[0]).toMatch(/^che-/);
  });

  it("reads the new units, and mỳ and tíu as mì and tiếu", () => {
    for (const [q, id, n] of [
      ["2 khúc cá", "ca-kho-to", 2],
      ["2 lát bánh mì đen", "banh-mi-den", 2],
      // A slice of bread is the sandwich loaf's slice, not two filled bánh mì.
      ["2 lát bánh mì", "banh-mi-sandwich", 2],
      ["1 củ khoai lang", "khoai-lang-luoc", 1],
      ["1 bịch sữa", "sua-tuoi-co-duong", 1],
      ["1 thanh protein", "thanh-protein", 1],
    ] as const) {
      const { quantity, foods } = searchFoods(q);
      expect([foods[0]?.id, quantity], q).toEqual([id, n]);
    }
    // A unit that starts a name: the dish must start with the name, in whole words. No egg white for
    // "long", no tofu for "đậu", no Trà thanh đào nor Thanh long ruột trắng for "thanh trà"; Đồ
    // chua's alias "củ cải cà rốt chua" starts with củ cải.
    expect(picks("1 thanh long")).toEqual(["thanh-long×1"]);
    expect(picks("2 củ đậu")).toEqual(["cu-dau×2"]);
    expect(picks("1 thanh trà")).toEqual([]);
    expect(picks("1 củ cải")).toEqual(["do-chua×1"]);
    expect(top("mỳ xào bò")).toBe("mi-xao-bo");
    expect(top("hu tiu bo kho")).toBe("hu-tieu-bo-kho");
  });

  // Marks only push down (rule 1): a label whose letters are the whole text still tops the longer
  // names that start with it when one word is typed bare. Only a raw ingredient stays down (rule 3).
  it.each([
    ["Phở bo", "pho-bo"],
    ["bún cha", "bun-cha"],
    ["bánh xeo", "banh-xeo"],
    ["chả gio", "cha-gio"],
    ["Cơm tấm suon", "com-tam-suon"],
    ["Trà dao", "tra-dao"],
    ["Trứng chien", "trung-chien"],
    ["Gỏi cuon", "goi-cuon"],
  ])("tops the whole label typed with some of its marks: %s", (q, id) => {
    expect(top(q)).toBe(id);
    expect(picks(q)).toEqual([`${id}×1`]);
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
    expect(searchFoods("dế nướng").foods).toEqual([]);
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
    expect(dishNamed("phở bò tái nạm")).toBeUndefined();
    expect(sameName("Bánh bơ", "Bánh bò")).toBe(false);
    expect(sameName("bánh bơ", "Bánh bơ")).toBe(true);
    expect(sameName("banh bo", "Bánh bơ")).toBe(true);
  });

  it("ticks nothing for a drink the store lacks: sâm dứa is left to the AI row", () => {
    expect(dishNamed("sâm dứa")).toBeUndefined();
    expect(picks("sâm dứa")).toEqual([]);
  });

  it("puts the plain noodle first for bún (spec §5.1)", () => {
    expect(top("bún")).toBe("bun-tuoi");
    expect(top("bun")).toBe("bun-tuoi");
  });

  it("never reads tôm kho as dried shrimp: no exact label after marks go (spec §5.1 rule 3)", () => {
    expect(top("tôm kho")).toBe("tom-rim");
    // Rule 3: the dried shrimp comes under every cooked dish found, whichever they are.
    const hits = searchFoods("tôm kho", 40).foods;
    const raw = hits.findIndex((f) => f.id === "tom-kho");
    expect(raw).toBeGreaterThan(0);
    expect(hits.slice(raw).every((f) => f.category === "nguyen-lieu")).toBe(true);
    expect(picks("tôm kho")).toEqual(["tom-rim×1"]);
    // Typed with its marks, it is the dried shrimp.
    expect(top("tôm khô")).toBe("tom-kho");
  });

  it("shows Yến mạch khô with the oats, under the porridge (spec §5.2)", () => {
    // Rule 3 keeps raw dishes under cooked ones unless sống, khô or tươi is typed: so the dry oats
    // come after the oat dishes, still on the first screen. A typed weight is most often of dry
    // oats, so then they are the second line (dish-inventory.verify.json).
    for (const q of ["50 g yến mạch", "100g yến mạch"]) {
      const hits = searchFoods(q).foods.map((f) => f.id);
      expect(hits.slice(0, 2), q).toEqual(["yen-mach", "yen-mach-kho"]);
      expect(ids(q, 12).slice(0, 2), q).toEqual(["yen-mach", "yen-mach-kho"]);
    }
    const hits = searchFoods("yến mạch").foods.map((f) => f.id);
    expect(hits[0]).toBe("yen-mach");
    expect(hits).toContain("yen-mach-kho");
    expect(top("yến mạch khô")).toBe("yen-mach-kho");
    expect(top("yến mạch sống")).toBe("yen-mach-kho");
  });
});
