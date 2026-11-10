import { describe, expect, it } from "vitest";
import {
  FOOD_LATE,
  type FoodPick,
  foodDayAt,
  foodLate,
  foodSuggestTime,
  foodTime,
  foodTimeMoved,
  foodTimeOn,
  foodTotals,
  mealOf,
  mergePicks,
  normalizeVi,
  nutrientsFor,
  overCap,
  type RecentFood,
  splitQuantity,
  suggestFoods,
  toQuantity,
} from "../src/index.ts";

const pho = { kcal: 450, proteinG: 25, fatG: 10, carbG: 65, sizes: { S: 0.7, M: 1, L: 1.4 } };

describe("normalizeVi", () => {
  it("lowercases, strips diacritics and turns đ into d", () => {
    expect(normalizeVi("Phở Bò")).toBe("pho bo");
    expect(normalizeVi("ĐẬU PHỤ")).toBe("dau phu");
    expect(normalizeVi("Bún đậu mắm tôm")).toBe("bun dau mam tom");
    expect(normalizeVi("Mì Quảng ếch")).toBe("mi quang ech");
  });

  it("collapses whitespace and reads decomposed input the same", () => {
    expect(normalizeVi("  Mì   Quảng\tgà ")).toBe("mi quang ga");
    expect(normalizeVi("Phở gà".normalize("NFD"))).toBe("pho ga");
  });
});

describe("toQuantity", () => {
  it("rounds to the 0.5 step, drops less than half a serving and caps at 10", () => {
    const raw = [0, 0.2, 0.25, 0.5, 1.24, 1.3, 9.8, 10, 10.2, 99, -1, Number.NaN];
    expect(raw.map(toQuantity)).toEqual([null, null, 0.5, 0.5, 1, 1.5, 10, 10, 10, 10, null, null]);
  });
});

describe("splitQuantity", () => {
  it("reads a leading amount and drops the unit word right after it", () => {
    expect(splitQuantity("2 trứng")).toEqual({ quantity: 2, rest: "trung" });
    expect(splitQuantity("1 tô phở bò")).toEqual({ quantity: 1, rest: "pho bo", unit: "to" });
    expect(splitQuantity("1,5 đĩa cơm tấm")).toEqual({
      quantity: 1.5,
      rest: "com tam",
      unit: "dia",
    });
    expect(splitQuantity("1.5 chén cơm")).toEqual({ quantity: 1.5, rest: "com", unit: "chen" });
    expect(splitQuantity("2 khúc cá")).toEqual({ quantity: 2, rest: "ca", unit: "khuc" });
    expect(splitQuantity("2 lát bánh mì")).toEqual({ quantity: 2, rest: "banh mi", unit: "lat" });
    // Not units: "cây" is also cay, "nắm" also nấm.
    expect(splitQuantity("1 cây kem")).toEqual({ quantity: 1, rest: "cay kem" });
    // A unit word that starts a name: thanh long is a fruit, củ đậu a root, not a bar of "long".
    expect(splitQuantity("1 thanh long")).toEqual({
      quantity: 1,
      rest: "thanh long",
      unit: "thanh",
    });
    expect(splitQuantity("hai củ đậu")).toEqual({ quantity: 2, rest: "cu dau", unit: "cu" });
    expect(splitQuantity("nửa ổ bánh mì")).toEqual({ quantity: 0.5, rest: "banh mi", unit: "o" });
    expect(splitQuantity("Một ly cà phê sữa đá")).toEqual({
      quantity: 1,
      rest: "ca phe sua da",
      unit: "ly",
    });
  });

  it("defaults to 1 and keeps a unit-like first word when no amount comes before it", () => {
    expect(splitQuantity("phở bò")).toEqual({ quantity: 1, rest: "pho bo" });
    // cải (greens) and cái (a unit) both normalize to "cai"
    expect(splitQuantity("cải xào tỏi")).toEqual({ quantity: 1, rest: "cai xao toi" });
  });

  it("reads a weight typed before or after the dish as grams, never as servings", () => {
    const chicken = { quantity: 1, rest: "uc ga", grams: 200 };
    // "200 g" was 200 servings (capped at 10), "200g" one serving.
    expect(splitQuantity("200 g ức gà")).toEqual(chicken);
    expect(splitQuantity("200g ức gà")).toEqual(chicken);
    expect(splitQuantity("ức gà 200g")).toEqual(chicken);
    expect(splitQuantity("ức gà 200 g")).toEqual(chicken);
    expect(splitQuantity("200 gr ức gà")).toEqual(chicken);
    expect(splitQuantity("200 gam ức gà")).toEqual(chicken);
    expect(splitQuantity("200 Gram ức gà")).toEqual(chicken);
    expect(splitQuantity("1,5 g muối")).toEqual({ quantity: 1, rest: "muoi", grams: 1.5 });
    expect(splitQuantity("sữa tươi 300ml")).toEqual({ quantity: 1, rest: "sua tuoi", grams: 300 });
    // A typed count wins: two cans or boxes, whatever each one weighs.
    expect(splitQuantity("2 hộp sữa chua 100g")).toEqual({
      quantity: 2,
      rest: "sua chua",
      unit: "hop",
    });
    expect(splitQuantity("2 lon bia 330ml")).toEqual({ quantity: 2, rest: "bia", unit: "lon" });
    // Kilos are not grams.
    expect(splitQuantity("1 kg thịt")).toEqual({ quantity: 1, rest: "kg thit" });
    // Unchanged without a weight.
    expect(splitQuantity("2 trứng")).toEqual({ quantity: 2, rest: "trung" });
    expect(splitQuantity("1 tô phở bò")).toEqual({ quantity: 1, rest: "pho bo", unit: "to" });
  });

  it("reads a clock time as no weight: 12g30, or an hour glued to its g (7g is 7 giờ)", () => {
    expect(splitQuantity("lúc 12g30 ăn phở")).toEqual({ quantity: 1, rest: "luc 12g30 an pho" });
    expect(splitQuantity("sáng 7g ăn phở bò")).toEqual({ quantity: 1, rest: "sang 7g an pho bo" });
    expect(splitQuantity("ăn phở bò 7g")).toEqual({ quantity: 1, rest: "an pho bo 7g" });
    expect(splitQuantity("trưa nay 12g ăn 200g cơm")).toEqual({
      quantity: 1,
      rest: "trua nay 12g an com",
      grams: 200,
    });
    // So a glued weight up to 24 g is one serving, as it always was; spaced or heavier, it reads.
    expect(splitQuantity("20g whey")).toEqual({ quantity: 1, rest: "20g whey" });
    expect(splitQuantity("20 g whey")).toEqual({ quantity: 1, rest: "whey", grams: 20 });
    expect(splitQuantity("25g whey")).toEqual({ quantity: 1, rest: "whey", grams: 25 });
  });

  it("keeps the amount usable: snapped to 0.5, at most 10, 1 when nothing was eaten", () => {
    expect(splitQuantity("1.3 tô phở").quantity).toBe(1.5);
    expect(splitQuantity("99 trứng").quantity).toBe(10);
    expect(splitQuantity("0 trứng")).toEqual({ quantity: 1, rest: "trung" });
    // A unit with no dish after it leaves nothing to search ("to" would find tôm rim).
    expect(splitQuantity("2 tô")).toEqual({ quantity: 2, rest: "" });
  });
});

describe("splitQuantity, as people really type", () => {
  it("reads a dot before exactly 3 digits as thousands, as the kcal field does", () => {
    expect(splitQuantity("1.000 g cơm")).toEqual({ quantity: 1, rest: "com", grams: 1000 });
    expect(splitQuantity("1.200 ml nước mía")).toEqual({
      quantity: 1,
      rest: "nuoc mia",
      grams: 1200,
    });
    expect(splitQuantity("10.000 g cơm").grams).toBe(10000);
    // A decimal stays a decimal.
    expect(splitQuantity("1.5 g muối").grams).toBe(1.5);
    expect(splitQuantity("1,5 g muối").grams).toBe(1.5);
  });

  it("reads a spelled count before a unit, and rưỡi", () => {
    expect(splitQuantity("ba quả trứng")).toEqual({ quantity: 3, rest: "trung", unit: "qua" });
    expect(splitQuantity("hai tô phở")).toEqual({ quantity: 2, rest: "pho", unit: "to" });
    expect(splitQuantity("một tô rưỡi phở")).toEqual({ quantity: 1.5, rest: "pho", unit: "to" });
    expect(splitQuantity("1 tô rưỡi phở").quantity).toBe(1.5);
    // Before a unit that is also a dish word, nấm and muối stay dishes, tones or no tones.
    for (const text of ["nấm cuộn thịt", "nam cuon thit", "nấm xiên nướng", "nam xien nuong"])
      expect(splitQuantity(text).quantity, text).toBe(1);
    expect(splitQuantity("nấm hộp")).toEqual({ quantity: 1, rest: "nam hop" });
    expect(splitQuantity("muoi chai")).toEqual({ quantity: 1, rest: "muoi chai" });
    expect(splitQuantity("nấm hộp xào")).toEqual({ quantity: 1, rest: "nam hop xao" });
    // A count with its tones, or with a dish behind a plain unit, still counts.
    expect(splitQuantity("năm cuộn gỏi")).toMatchObject({ quantity: 5, rest: "goi" });
    expect(splitQuantity("mười chai")).toMatchObject({ quantity: 10, rest: "" });
    expect(splitQuantity("nam to pho")).toEqual({ quantity: 5, rest: "pho", unit: "to" });
    expect(splitQuantity("muoi lon bia")).toEqual({ quantity: 10, rest: "bia", unit: "lon" });
    expect(splitQuantity("hai cuốn gỏi")).toMatchObject({ quantity: 2, rest: "goi" });
    // Without a unit a number word may be the dish: nấm, ba chỉ, muối.
    expect(splitQuantity("nấm xào")).toEqual({ quantity: 1, rest: "nam xao" });
    expect(splitQuantity("ba chỉ nướng")).toEqual({ quantity: 1, rest: "ba chi nuong" });
  });

  it("reads a count after the dish: x2, ×2, or with its unit", () => {
    expect(splitQuantity("bún bò huế x2")).toEqual({ quantity: 2, rest: "bun bo hue" });
    expect(splitQuantity("phở bò ×2")).toEqual({ quantity: 2, rest: "pho bo" });
    expect(splitQuantity("phở bò 2 tô")).toEqual({ quantity: 2, rest: "pho bo" });
    // Over the cap "N unit" after the dish is its name, not a count.
    expect(splitQuantity("bia 333 lon")).toEqual({ quantity: 1, rest: "bia 333 lon" });
    expect(splitQuantity("phở bò 10 tô")).toEqual({ quantity: 10, rest: "pho bo" });
    expect(splitQuantity("phở bò 11 tô")).toEqual({ quantity: 1, rest: "pho bo 11 to" });
    expect(splitQuantity("phở bò x20")).toMatchObject({ quantity: 10, rest: "pho bo", asked: 20 });
    // A bare number or a clock time after the dish is not a count.
    expect(splitQuantity("ức gà 2")).toEqual({ quantity: 1, rest: "uc ga 2" });
    expect(splitQuantity("ăn phở bò 7g")).toEqual({ quantity: 1, rest: "an pho bo 7g" });
  });
});

describe("nutrientsFor", () => {
  it("scales size M by the size factor and the quantity", () => {
    expect(nutrientsFor(pho, "M", 1)).toEqual({ kcal: 450, proteinG: 25, fatG: 10, carbG: 65 });
    expect(nutrientsFor(pho, "L", 2)).toEqual({ kcal: 1260, proteinG: 70, fatG: 28, carbG: 182 });
  });

  it("rounds kcal to a whole number and grams to one decimal, halves up despite float noise", () => {
    // 0.7 × 0.5 is 0.34999… in binary floats: 450 × 0.35 must still round to 158.
    expect(nutrientsFor(pho, "S", 0.5)).toEqual({
      kcal: 158,
      proteinG: 8.8,
      fatG: 3.5,
      carbG: 22.8,
    });
    expect(nutrientsFor({ ...pho, proteinG: 28.3 }, "S", 1).proteinG).toBe(19.8);
  });
});

describe("foodTotals", () => {
  it("sums the day, counts a missing fat or carb as 0 and flags estimates", () => {
    expect(foodTotals([])).toEqual({ kcal: 0, proteinG: 0, fatG: 0, carbG: 0, approx: false });
    const items = [
      { kcal: 450, proteinG: 25.3, fatG: 10, carbG: 65, estimate: true },
      { kcal: 300, proteinG: 0.1, fatG: null, carbG: null, estimate: false },
    ];
    expect(foodTotals(items)).toEqual({
      kcal: 750,
      proteinG: 25.4,
      fatG: 10,
      carbG: 65,
      approx: true,
    });
    expect(foodTotals(items.slice(1)).approx).toBe(false);
  });
});

describe("overCap", () => {
  it("gives the amount only when snapped over the cap", () => {
    expect([9.8, 10, 10.2, 10.3, 40].map(overCap)).toEqual([
      {},
      {},
      {},
      { asked: 10.5 },
      { asked: 40 },
    ]);
    expect(splitQuantity("40 tô phở")).toEqual({
      quantity: 10,
      rest: "pho",
      unit: "to",
      asked: 40,
    });
    expect(splitQuantity("10 tô phở")).toEqual({ quantity: 10, rest: "pho", unit: "to" });
  });
});

describe("mergePicks", () => {
  const p = (foodId: string, size: FoodPick["size"], quantity: number): FoodPick => ({
    foodId,
    size,
    quantity,
  });

  it("adds up the same dish and size, keeps first-seen order, caps at 10", () => {
    expect(mergePicks([p("a", "M", 1), p("b", "M", 1), p("a", "M", 2), p("a", "L", 1)])).toEqual([
      p("a", "M", 3),
      p("b", "M", 1),
      p("a", "L", 1),
    ]);
    expect(mergePicks([p("a", "M", 6), p("a", "M", 6)])).toEqual([
      { ...p("a", "M", 10), asked: 12 },
    ]);
    expect(mergePicks([p("a", "M", 6), p("a", "M", 4)])).toEqual([p("a", "M", 10)]);
    expect(mergePicks([{ ...p("a", "M", 10), asked: 40 }, p("a", "M", 2)])).toEqual([
      { ...p("a", "M", 10), asked: 42 },
    ]);
  });
});

/** An instant at hh:mm on a Vietnam day (+07). */
const vn = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+07:00`);

describe("which day and meal a time belongs to", () => {
  it("names the meal of a time in Vietnam: before 10:30, 14:30, 17:30, then evening", () => {
    expect(
      ["00:00", "10:29", "10:30", "14:29", "14:30", "17:29", "17:30", "23:59"].map((t) =>
        mealOf(vn("2026-11-11", t).toISOString()),
      ),
    ).toEqual(["sang", "sang", "trua", "trua", "chieu", "chieu", "toi", "toi"]);
    expect(foodTime(new Date("2026-11-10T17:30:00Z"))).toBe("00:30");
  });

  it("counts 00:00 to 03:59 in Vietnam as still last night, and 04:00 as the new day", () => {
    const late = (t: string) => foodLate(vn("2026-11-11", t));
    expect(["00:00", "00:30", "03:59"].map(late)).toEqual([true, true, true]);
    expect(["04:00", "12:00", "23:59"].map(late)).toEqual([false, false, false]);
    expect(foodDayAt(vn("2026-11-11", "00:30"))).toBe("2026-11-10");
    expect(foodDayAt(vn("2026-11-11", "03:59"))).toBe("2026-11-10");
    expect(foodDayAt(vn("2026-11-11", "04:00"))).toBe("2026-11-11");
    // New Year's night: yesterday is the day before, whatever the month.
    expect(foodDayAt(vn("2027-01-01", "01:00"))).toBe("2026-12-31");
  });

  it("files a meal with no time picked at now on today, in the evening on a day gone by at night", () => {
    const night = vn("2026-11-11", "00:30");
    const noon = vn("2026-11-11", "12:10");
    expect(foodTimeOn("2026-11-11", night, true)).toBe("00:30");
    expect(foodTimeOn("2026-11-10", night, true)).toBe(FOOD_LATE.time);
    expect(foodTimeOn("2026-11-08", night, true)).toBe(FOOD_LATE.time);
    // By day a past day takes the clock's time, as before.
    expect(foodTimeOn("2026-11-10", noon, false)).toBe("12:10");
    expect(foodTimeOn("2026-11-11", noon, false)).toBe("12:10");
    // The late time is a dinner.
    expect(mealOf(vn("2026-11-10", FOOD_LATE.time).toISOString())).toBe("toi");
  });

  it("gives a logged dish moved to another day a time that fits it", () => {
    const now = vn("2026-11-11", "00:45");
    // Logged at 00:40 as breakfast of the new day: moved back it is last night's dinner.
    expect(foodTimeMoved("00:40", "2026-11-11", "2026-11-10", now)).toBe(FOOD_LATE.time);
    expect(foodTimeMoved("03:59", "2026-11-11", "2026-11-09", now)).toBe(FOOD_LATE.time);
    // Any other time keeps its clock time on the new day.
    expect(foodTimeMoved("12:30", "2026-11-10", "2026-11-09", now)).toBe("12:30");
    expect(foodTimeMoved("04:00", "2026-11-11", "2026-11-10", vn("2026-11-11", "05:00"))).toBe(
      "04:00",
    );
    // Moved to today, a time still to come there is now.
    expect(foodTimeMoved("21:00", "2026-11-10", "2026-11-11", now)).toBe("00:45");
    expect(foodTimeMoved("00:10", "2026-11-10", "2026-11-11", now)).toBe("00:10");
    // Not moved: as it is.
    expect(foodTimeMoved("00:40", "2026-11-11", "2026-11-11", now)).toBe("00:40");
  });
});

describe("the usual dishes that close what is left today", () => {
  const dish = (name: string, kcal: number, proteinG: number, size: "S" | "M" | "L" | null = "M") =>
    ({
      foodId: size ? name : null,
      name,
      size,
      quantity: 1,
      kcal,
      proteinG,
      fatG: 0,
      carbG: 0,
      estimate: false,
    }) as RecentFood;
  // Most often eaten first, as GET /api/food/recent sends them.
  const recent = [
    dish("Cà phê sữa", 120, 2),
    dish("Cơm tấm sườn", 695, 33),
    dish("Phở bò", 485, 30),
    dish("Sữa tươi 2 hộp", 390, 20, null),
    dish("Lẩu nướng", 1400, 80),
  ];

  it("ranks by the calories and the protein a dish leaves open, and never far past the calories", () => {
    // The owner's evening on the sim: 815 kcal and 84 g of protein to go.
    const got = suggestFoods({ recent, leftKcal: 815, leftProteinG: 84 });
    // Cơm tấm closes most of both; the hot pot is far over; a coffee is under a quarter of it.
    expect(got.map((f) => f.name)).toEqual(["Cơm tấm sườn", "Phở bò", "Sữa tươi 2 hộp"]);
  });

  it("leaves out a dish that closes under a quarter of the calories left", () => {
    const names = (leftKcal: number) =>
      suggestFoods({ recent, leftKcal, leftProteinG: 20 }).map((f) => f.name);
    expect(names(480)).toContain("Cà phê sữa"); // 120 is a quarter of 480
    expect(names(481)).not.toContain("Cà phê sữa");
  });

  it("lets a dish pass the calories left by a tenth, no more", () => {
    const names = (leftKcal: number) =>
      suggestFoods({ recent, leftKcal, leftProteinG: 20 }).map((f) => f.name);
    expect(names(632)).toContain("Cơm tấm sườn"); // 695 is within 632 + 10 %
    expect(names(631)).not.toContain("Cơm tấm sườn");
  });

  it("suggests nothing when little is left, and nothing when no usual dish fits", () => {
    expect(suggestFoods({ recent, leftKcal: 199, leftProteinG: 40 })).toEqual([]);
    expect(suggestFoods({ recent, leftKcal: -50, leftProteinG: 40 })).toEqual([]);
    expect(
      suggestFoods({ recent: [dish("Lẩu nướng", 1400, 80)], leftKcal: 400, leftProteinG: 40 }),
    ).toEqual([]);
    expect(suggestFoods({ recent: [], leftKcal: 800, leftProteinG: 40 })).toEqual([]);
  });

  it("counts calories only when protein is a ceiling or already met: never a nudge to more protein", () => {
    const lean = [dish("Ức gà", 300, 60), dish("Xôi", 580, 12)];
    // Protein short: the chicken leaves less open in all.
    expect(suggestFoods({ recent: lean, leftKcal: 600, leftProteinG: 60 })[0]?.name).toBe("Ức gà");
    // A ceiling (null) or met (0 or under): the dish nearest the calories.
    for (const leftProteinG of [null, 0, -10])
      expect(suggestFoods({ recent: lean, leftKcal: 600, leftProteinG })[0]?.name).toBe("Xôi");
  });

  it("offers a dish once, in the size that fits best, and at most three dishes", () => {
    const sizes = [
      dish("Phở bò", 380, 22, "S"),
      dish("Phở bò", 485, 30, "M"),
      dish("Phở bò", 620, 38, "L"),
    ];
    const got = suggestFoods({ recent: sizes, leftKcal: 600, leftProteinG: 40 });
    expect(got).toHaveLength(1);
    expect(got[0]?.size).toBe("L");
    const many = Array.from({ length: 6 }, (_, i) => dish(`Món ${i}`, 500 + i, 25));
    expect(suggestFoods({ recent: many, leftKcal: 520, leftProteinG: 30 })).toHaveLength(3);
  });

  it("starts in the evening, Vietnam time, and is quiet in the small hours", () => {
    expect(foodSuggestTime(new Date("2026-11-11T16:59:00+07:00"))).toBe(false);
    expect(foodSuggestTime(new Date("2026-11-11T17:00:00+07:00"))).toBe(true);
    expect(foodSuggestTime(new Date("2026-11-11T23:30:00+07:00"))).toBe(true);
    expect(foodSuggestTime(new Date("2026-11-12T00:30:00+07:00"))).toBe(false);
  });
});
