import type { Exercise, GirthLog, InBodyScan, Muscle, Site } from "../src/index.ts";

// Hand-written copies of catalog entries; the values match what Task 2 pins in @forge/content
// (the engine never depends on the content package).
export const bench: Exercise = {
  id: "barbell-bench-press",
  nameVi: "Đẩy ngực thanh đòn ghế phẳng",
  nameEn: "Barbell Bench Press - Medium Grip",
  pattern: "horizontal_push",
  primary: ["chest"],
  secondary: ["triceps", "front_delts"],
  equipment: ["barbell", "bench"],
  riskClass: "A",
  repRange: [6, 10],
  incrementKg: 2.5,
  loadType: "external",
  e1rmEligible: true,
  unilateral: false,
  longLengthBias: false,
  skill: 2,
  defaultRank: 1,
  cuesVi: [],
  reviewed: false,
};

export const lateralRaise: Exercise = {
  id: "dumbbell-lateral-raise",
  nameVi: "Nâng tạ đơn sang ngang",
  nameEn: "Side Lateral Raise",
  pattern: "isolation",
  primary: ["side_delts"],
  secondary: [],
  equipment: ["dumbbells"],
  riskClass: "C",
  repRange: [12, 25],
  incrementKg: 2,
  loadType: "external",
  e1rmEligible: false,
  unilateral: false,
  longLengthBias: false,
  skill: 1,
  defaultRank: 21,
  cuesVi: [],
  reviewed: false,
};

const FIXTURES = [bench, lateralRaise];

export const byId = (id: string): Exercise | undefined => FIXTURES.find((e) => e.id === id);

/** The owner's sheet: InBody270, 3 Nov 2026 20:19 (printed 11.03.2026), 172 cm, 23, male. */
export const NOV: InBodyScan = {
  id: "nov",
  measuredAt: "2026-11-03T20:19:00+07:00",
  device: "InBody270",
  weightKg: 56.1,
  smmKg: 28.5,
  pbf: 9.9,
  bodyFatKg: 5.6,
  totalBodyWaterL: 37.1,
  proteinKg: 10.1,
  mineralKg: 3.3,
  fatFreeKg: 50.5,
  bmrKcal: 1462,
  visceralLevel: 1,
  waistHip: 0.8,
  score: 71,
  smi: 7.4,
  lean: {
    rightArm: { kg: 2.63, pct: 98.4 },
    leftArm: { kg: 2.71, pct: 101.5 },
    trunk: { kg: 22.6, pct: 106.3 },
    rightLeg: { kg: 8.32, pct: 112.1 },
    leftLeg: { kg: 8.21, pct: 110.7 },
  },
  fat: {
    rightArm: { kg: 0.2, pct: 41.9 },
    leftArm: { kg: 0.2, pct: 35.7 },
    trunk: { kg: 1.9, pct: 46.5 },
    rightLeg: { kg: 1.1, pct: 67 },
    leftLeg: { kg: 1.1, pct: 66 },
  },
};

/** A scan read from a sheet's history strip: weight, muscle and fat % only. */
export const stripScan = (
  id: string,
  measuredAt: string,
  weightKg: number,
  smmKg: number,
  pbf: number,
) =>
  ({
    id,
    measuredAt,
    device: null,
    weightKg,
    smmKg,
    pbf,
    bodyFatKg: null,
    totalBodyWaterL: null,
    proteinKg: null,
    mineralKg: null,
    fatFreeKg: null,
    bmrKcal: null,
    visceralLevel: null,
    waistHip: null,
    score: null,
    smi: null,
    lean: null,
    fat: null,
  }) satisfies InBodyScan;

/** The older column of the same sheet's history strip (22 Apr 2026 16:14). */
export const APR = stripScan("apr", "2026-04-22T16:14:00+07:00", 57, 29.9, 7.2);

/** The template week at 60 minutes, without focus (addendum §14.3). */
export const BASE: Partial<Record<Muscle, number>> = {
  chest: 10,
  triceps: 9.5,
  biceps: 11,
  lats: 12,
  upper_back: 11.5,
  side_delts: 10.5,
  rear_delts: 7.5,
  quads: 11,
  glutes: 12,
  hamstrings: 11,
  calves: 6,
  abs: 6,
};
export const DAY = "2026-11-03";
export const at = (cm: number, day = DAY): GirthLog[] => [{ day, cm }];
/** The owner's tape of 3 Nov: chest, waist, hip, arm, wrist. */
export const OWNER_GIRTHS: Partial<Record<Site, GirthLog[]>> = {
  chest: at(82),
  waist: at(73),
  hip: at(89),
  arm: at(31),
  wrist: at(15),
};
