import type { Exercise } from "../src/index.ts";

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
