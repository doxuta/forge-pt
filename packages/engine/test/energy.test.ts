import { describe, expect, it } from "vitest";
import {
  ageFrom,
  balanceKcal,
  bmi,
  bmiBand,
  bmiShown,
  bodyPlausibility,
  clampTarget,
  type EnergyContext,
  effectiveRate,
  initialTarget,
  isLean,
  macroTargets,
  maintenancePrior,
  maxDeficit,
  nutritionLimits,
  pal,
  rmr,
  round10,
  sportKcal,
  sportKcalByDay,
  stepsKcal,
  whtrShown,
} from "../src/index.ts";

const NONE: EnergyContext["limits"] = {
  noCalorieDeficit: false,
  deficitCapMild: false,
  noHighProtein: false,
};
const A: EnergyContext = {
  sex: "male",
  age: 30,
  heightCm: 175,
  weightKg: 80,
  waistCm: 88,
  jobActivity: "sedentary",
  daysPerWeek: 4,
  minutesPerSession: 60,
  goal: "lose",
  ratePctPerWeek: 0.5,
  level: "intermediate",
  limits: NONE,
};
const C: EnergyContext = {
  ...A,
  sex: "female",
  age: 60,
  heightCm: 148,
  weightKg: 48,
  waistCm: 75,
  minutesPerSession: 45,
  ratePctPerWeek: 1,
};
const D: EnergyContext = {
  ...A,
  heightCm: 170,
  weightKg: 70,
  waistCm: 85,
  jobActivity: "light",
  daysPerWeek: 5,
  ratePctPerWeek: 1,
};
const B: EnergyContext = {
  ...A,
  sex: "female",
  age: 25,
  heightCm: 158,
  weightKg: 52,
  waistCm: 66,
  ratePctPerWeek: 1,
};
const G: EnergyContext = {
  ...A,
  age: 22,
  heightCm: 172,
  weightKg: 60,
  waistCm: 72,
  daysPerWeek: 5,
  goal: "gain",
  ratePctPerWeek: 0.5,
  level: "novice",
};

describe("energy targets", () => {
  it.each([
    [A, 1750.35, 1718.21, 1697.44],
    [{ ...A, sex: "female", age: 25, heightCm: 158, weightKg: 52 }, 1222.98, 1226.63, 1166.41],
    [C, 948.32, 1041.68, 949.16],
    [{ ...A, heightCm: 170, weightKg: 70 }, 1619.2, 1577.44, 1554.59],
    [{ ...A, age: 29, heightCm: 168, weightKg: 62 }, 1531.7, 1528.16, 1454.78], // Henry 18–30 band
  ] as const)("RMR Mifflin/Henry/Ganpule %#", (ctx, mifflin, henry, ganpule) => {
    const r = rmr(ctx);
    expect(r.mifflin).toBeCloseTo(mifflin, 2);
    expect(r.henry).toBeCloseTo(henry, 2);
    expect(r.ganpule).toBeCloseTo(ganpule, 2);
  });
  it("maps the job and gym hours onto PAL within 1.4–2.1", () => {
    expect(pal("sedentary", 4, 60)).toBeCloseTo(1.6, 10);
    expect(pal("sedentary", 4, 45)).toBeCloseTo(1.575, 10);
    expect(pal("light", 5, 60)).toBeCloseTo(1.775, 10);
    expect(pal("moderate", 5, 90)).toBeCloseTo(2.0375, 10);
    expect(pal("heavy", 4, 45)).toBe(2.1);
    expect(pal("heavy", 5, 90)).toBe(2.1); // 2.175 and 2.2875 before the cap
    // RB-7: rounded outward, so the range holds kcal (round10 gave high 2800 < 2801)
    expect(maintenancePrior(A)).toEqual({ kcal: 2801, low: 2710, high: 2810 });
  });
  it.each([
    // id, ctx, E0, kcal, bound, macros [P, F, C, fiber, fiberMin]
    ["T1", A, 2801, 2360, [], [160, 71, 270, 33, 21]],
    ["T2", C, 1494, 1200, ["deficit", "floor"], [96, 36, 123, 17, 17]],
    ["T2b lean", { ...C, waistCm: 68 }, 1494, 1200, ["floor"], [115, 36, 104, 17, 17]],
    ["T3", D, 2874, 2160, ["deficit"], [140, 65, 254, 30, 21]],
    [
      "T3b mild",
      { ...D, limits: { ...NONE, deficitCapMild: true } },
      2874,
      2680,
      [],
      [140, 80, 350, 38, 21],
    ],
    ["T4 lean 1.0→0.7", B, 1957, 1560, [], [125, 47, 159, 22, 18]],
    ["T5 gain novice", G, 2553, 2880, [], [120, 86, 407, 40, 21]], // 2.0 g/kg on a gain goal (§17.4); +330 kcal (12.9 %): no surplus cap, the 0.5 %/week rate cap bounds it
    ["T5b gain advanced", { ...G, level: "advanced" }, 2553, 2720, [], [120, 82, 376, 38, 21]],
    [
      "T6 recomp",
      { ...A, goal: "recomp", ratePctPerWeek: 0 },
      2801,
      2800,
      [],
      [128, 84, 383, 39, 21],
    ],
    [
      "T7 heavy 5×90",
      {
        ...A,
        jobActivity: "heavy",
        daysPerWeek: 5,
        minutesPerSession: 90,
        goal: "gain",
        ratePctPerWeek: 0.25,
      },
      3676,
      3900,
      [],
      null,
    ], // PAL 2.1
    [
      "T8 kidney",
      { ...A, limits: { ...NONE, noHighProtein: true } },
      2801,
      2360,
      [],
      [64, 71, 366, 33, 21],
    ],
  ] as const)("%s start target", (_, ctx, e0, kcal, bound, m) => {
    expect(maintenancePrior(ctx).kcal).toBe(e0);
    const t = initialTarget(ctx);
    expect(t.kcal).toBe(kcal);
    expect(t.bound).toEqual(bound);
    if (m)
      expect(macroTargets(t.kcal, ctx)).toMatchObject({
        proteinG: m[0],
        fatG: m[1],
        carbG: m[2],
        fiberG: m[3],
        fiberMinG: m[4],
      });
  });
  it("converts %BW per week with kg per day, never kg per week", () => {
    expect(balanceKcal(-1, 70)).toBeCloseTo(-770, 6);
    expect(balanceKcal(-0.5, 80)).toBeCloseTo(-440, 6);
  });
  it("caps rates and deficits by lean, level, screening and BMI", () => {
    expect(effectiveRate(B)).toBe(-0.7); // lean caps 1.0 → 0.7
    expect(effectiveRate({ ...G, level: "advanced" })).toBe(0.25);
    expect(effectiveRate({ ...D, limits: { ...NONE, deficitCapMild: true } })).toBe(-0.25);
    expect(effectiveRate({ ...A, weightKg: 56.5 })).toBe(0); // BMI 18.4 and lose
    expect(effectiveRate({ ...A, limits: { ...NONE, noCalorieDeficit: true } })).toBe(0);
    expect(maxDeficit(A, 2801)).toBeCloseTo(700.25, 6);
    expect(maxDeficit({ ...A, goal: "recomp", ratePctPerWeek: 0 }, 2801)).toBe(500);
    expect(maxDeficit({ ...D, limits: { ...NONE, deficitCapMild: true } }, 2874)).toBeCloseTo(
      192.5,
      6,
    );
    expect(maxDeficit({ ...A, limits: { ...NONE, noCalorieDeficit: true } }, 2801)).toBe(0);
  });
  it("clamps the weekly step first and lets the floor win last", () => {
    expect(
      clampTarget(2000, { maintenanceKcal: 2681, prevKcal: 2360, exemptStep: false, ctx: A }),
    ).toMatchObject({ kcal: 2210, bound: ["step"] });
    const f = clampTarget(1000, {
      maintenanceKcal: 1494,
      prevKcal: 1000,
      exemptStep: false,
      ctx: C,
    });
    expect(f.kcal).toBe(1200);
    expect(f.bound).toContain("floor");
    // a learned maintenance below the formula: the deficit cap is measured on the formula estimate (2801 at 80 kg)
    const anchored = clampTarget(1900, {
      maintenanceKcal: 2381,
      prevKcal: 2050,
      exemptStep: false,
      ctx: A,
    });
    expect(anchored.kcal).toBeCloseTo(2100.75, 6);
    expect(anchored.lo).toBeCloseTo(2100.75, 6);
    expect(anchored.bound).toEqual(["deficit"]);
    // owner 2026-10-30 "bỏ mức trần": no surplus cap, above the formula or not (it held rate-0 goals under E)
    expect(
      clampTarget(3300, { maintenanceKcal: 2900, prevKcal: null, exemptStep: true, ctx: G }),
    ).toMatchObject({ kcal: 3300, bound: [] });
  });
  it("reads screening limits defensively", () => {
    expect(nutritionLimits(undefined)).toEqual(NONE);
    expect(nutritionLimits({ limits: [], answers: {} })).toEqual(NONE);
    expect(nutritionLimits({ limits: { noCalorieDeficit: "yes" }, answers: null })).toEqual(NONE);
    expect(
      nutritionLimits({
        limits: {
          noCalorieDeficit: true,
          deficitCapMild: true,
          noHighProtein: true,
          moderateOnly: true,
        },
        answers: {},
      }),
    ).toEqual({ noCalorieDeficit: true, deficitCapMild: true, noHighProtein: true });
    // "Bác sĩ đã đồng ý" cleared exercise only: screen() stored deficitCapMild false, the answer still caps the deficit
    expect(
      nutritionLimits({
        limits: { deficitCapMild: false },
        answers: { insulinOrSulfonylurea: true },
      }),
    ).toEqual({ ...NONE, deficitCapMild: true });
  });
  it("ages by the Vietnam calendar year and bands BMI on the shown value", () => {
    expect(ageFrom(1996, new Date("2026-12-31T16:59:00Z"))).toBe(30);
    expect(ageFrom(1996, new Date("2026-12-31T17:00:00Z"))).toBe(31);
    // Shown BMI is cut to 1 decimal (never rounded up), so the shown number and its band always agree.
    expect([18.44, 18.49, 19.99, 22.96, 24.94, 25].map(bmiShown)).toEqual([
      18.4, 18.4, 19.9, 22.9, 24.9, 25,
    ]);
    expect([18.44, 18.49, 19.99, 22.96, 24.94, 25].map(bmiBand)).toEqual([
      "under",
      "under",
      "low",
      "normal",
      "over",
      "obese",
    ]);
    expect([
      isLean(B),
      isLean(C),
      isLean({ ...C, waistCm: 68 }),
      isLean({ ...B, waistCm: null }),
      isLean({ ...A, waistCm: null }),
    ]).toEqual([true, false, true, true, false]); // an unknown waist under BMI 23 fails closed: lean
  });
  it("reads a BMI that is exactly a cut-off by hand as that cut-off, not just under it", () => {
    // 64 / 1.6² is 24.999999999999996 in floating point.
    expect([bmi(64, 160), bmi(51.2, 160), bmi(76.8, 160), bmi(64.8, 180)]).toEqual([
      25, 20, 30, 20,
    ]);
    expect(bmiBand(bmi(64, 160))).toBe("obese");
    expect(bmiShown(bmi(51.2, 160))).toBe(20);
    expect(bmiBand(bmi(51.2, 160))).toBe("normal");
    // BMI 20.0 is out of the low band, so a lose goal gets its deficit.
    const at20: EnergyContext = { ...A, sex: "female", heightCm: 160, weightKg: 51.2, waistCm: 70 };
    expect(initialTarget(at20).kcal).toBeLessThan(maintenancePrior(at20).kcal);
  });
  it("cuts the shown waist-to-height ratio like BMI, so it agrees with the lean cut-off", () => {
    expect(whtrShown(78.9, 158)).toBe(0.49);
    expect(isLean({ ...A, heightCm: 158, weightKg: 52, waistCm: 78.9 })).toBe(true);
    expect(whtrShown(79, 158)).toBe(0.5);
    expect(isLean({ ...A, heightCm: 158, weightKg: 52, waistCm: 79 })).toBe(false);
    expect(whtrShown(57, 100)).toBe(0.57);
  });
  it("COMPUTED-1: a lean-BMI cut with no waist gets the lean caps, not the non-lean ones", () => {
    // male 23 y, 172 cm, 62 kg (BMI 21.0, above the low band), sedentary 4 x 60, lose 1.0 %/week
    const thin: EnergyContext = { ...A, age: 23, heightCm: 172, weightKg: 62, ratePctPerWeek: 1 };
    const noWaist = { ...thin, waistCm: null };
    expect(initialTarget(noWaist).kcal).toBe(initialTarget({ ...thin, waistCm: 78 }).kcal);
    expect([effectiveRate(noWaist), initialTarget(noWaist).kcal]).toEqual([-0.7, 2060]);
    expect(macroTargets(initialTarget(noWaist).kcal, noWaist).proteinGPerKg).toBe(2.4);
  });
  it("protein follows the goal: 2.0 g/kg on any gain goal, 1.6 at maintenance, the kidney cap first", () => {
    const perKg = (c: EnergyContext) => macroTargets(2500, c).proteinGPerKg;
    expect(perKg({ ...G, ratePctPerWeek: 0.25 })).toBe(2);
    expect(perKg({ ...G, ratePctPerWeek: 0 })).toBe(2);
    expect(perKg({ ...G, goal: "recomp", ratePctPerWeek: 0 })).toBe(1.6);
    expect(perKg({ ...G, limits: { ...G.limits, noHighProtein: true } })).toBe(0.8);
  });
  it("owner case: 172 cm, 56 kg (BMI 18.9) choosing to lose gets maintenance, no deficit", () => {
    const owner: EnergyContext = { ...A, age: 23, heightCm: 172, weightKg: 56, ratePctPerWeek: 1 };
    expect(bmiBand(56 / 1.72 ** 2)).toBe("low"); // not "under": 18.9 is not underweight
    expect(effectiveRate(owner)).toBe(0);
    expect(initialTarget(owner).kcal).toBe(round10(maintenancePrior(owner).kcal));
  });
  it.each([
    // heightCm 100: BMI is the weight in kg, so no float noise near the cut-offs.
    [18.49, "under", 0],
    [18.5, "low", 0],
    [19.99, "low", 0],
    [20, "normal", -0.5],
  ] as const)("LOW-BMI: BMI %s is %s and a lose goal gets rate %s", (b, band, rate) => {
    const ctx: EnergyContext = { ...A, heightCm: 100, weightKg: b, waistCm: 40 };
    expect(bmiBand(b)).toBe(band);
    expect(effectiveRate(ctx)).toBe(rate);
    if (rate === 0) expect(maxDeficit(ctx, 2000)).toBe(0);
    else expect(maxDeficit(ctx, 2000)).toBeGreaterThan(0);
    // The low band only blocks a cut: gain and recomp are untouched.
    expect(effectiveRate({ ...ctx, goal: "gain", ratePctPerWeek: 0.25 })).toBe(0.25);
  });
  it("gates safety on the raw BMI, the same value the shown band is cut from", () => {
    // 170 cm: 53.38 kg is BMI 18.47 (shown 18.4), 66.38 kg is 22.97 (shown 22.9).
    const under = { ...A, heightCm: 170, weightKg: 53.38, waistCm: 75 };
    expect(bmiBand(53.38 / 1.7 ** 2)).toBe("under");
    expect(effectiveRate(under)).toBe(0);
    expect(maxDeficit(under, 2000)).toBe(0);
    const lean = { ...under, weightKg: 66.38 };
    expect(bmiBand(66.38 / 1.7 ** 2)).toBe("normal");
    expect(isLean(lean)).toBe(true);
    expect(isLean({ ...lean, weightKg: 66.5 })).toBe(false);
  });
});

describe("sportKcal", () => {
  it("counts the net cost: (MET − 1) × kg × hours, rounded to 10", () => {
    // Casual football 7 MET, 55 kg, 90 min: 6 × 55 × 1.5 = 495 → 500.
    expect(sportKcal("football", 90, 5, 55)).toBe(500);
    // Hard (sRPE 7+): 10 MET → 9 × 55 × 1.5 = 742.5 → 740.
    expect(sportKcal("football", 90, 7, 55)).toBe(740);
    // Social badminton 5.5 MET, 60 kg, 60 min: 4.5 × 60 = 270.
    expect(sportKcal("badminton", 60, 4, 60)).toBe(270);
  });

  it("adds up a day's sports by the Vietnam day they started on", () => {
    const byDay = sportKcalByDay(
      [
        { kind: "run", startedAt: new Date("2026-11-02T16:30:00Z"), durationMin: 30, srpe: 5 }, // 23:30 +07
        { kind: "run", startedAt: new Date("2026-11-02T17:30:00Z"), durationMin: 30, srpe: 5 }, // 00:30 next day
        { kind: "other", startedAt: new Date("2026-11-03T01:00:00Z"), durationMin: 60, srpe: 8 },
      ],
      60,
    );
    // run casual 7 MET: 6 × 60 × 0.5 = 180; other hard 7 MET: 6 × 60 = 360.
    expect([...byDay]).toEqual([
      ["2026-11-02", 180],
      ["2026-11-03", 540],
    ]);
  });
});

describe("stepsKcal", () => {
  it("costs 0.38 kcal per kg per 1,000 steps, rounded to 10", () => {
    // 6,000 steps at 55 kg: 6 × 0.38 × 55 = 125.4 → 130.
    expect(stepsKcal(6000, 55)).toBe(130);
    expect(stepsKcal(-5000, 55)).toBe(-100);
  });
});

it("holds every goal at maintenance while pregnant or breastfeeding", () => {
  const limits = { ...NONE, noCalorieDeficit: true };
  expect(effectiveRate({ ...A, goal: "gain", ratePctPerWeek: 0.5, limits })).toBe(0);
  expect(effectiveRate({ ...A, goal: "lose", ratePctPerWeek: 0.5, limits })).toBe(0);
});

it("reads a height and weight together: refuses what no adult is, asks once about what is rare", () => {
  expect(bodyPlausibility(70, 172)).toBe("ok");
  // Refused: 250 cm/30 kg (BMI 4.8), 100 cm/250 kg (BMI 250), a 50 kg woman typing 250 for 150 cm.
  expect(bodyPlausibility(30, 250)).toBe("impossible");
  expect(bodyPlausibility(250, 100)).toBe("impossible");
  expect(bodyPlausibility(50, 250)).toBe("impossible");
  // Real class III obesity (BMI 77) and a very thin adult are asked about, never refused.
  expect(bodyPlausibility(250, 180)).toBe("unusual");
  expect(bodyPlausibility(40, 165)).toBe("unusual");
  // The slip nothing else catches: 100 cm for 170.
  expect(bodyPlausibility(70, 100)).toBe("unusual");
});
