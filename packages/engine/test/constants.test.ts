import { describe, expect, it } from "vitest";
import {
  ALL_RULE_IDS,
  CHECKIN,
  ENERGY,
  type Exercise,
  MAJOR_MUSCLES,
  MIN_RIR,
  MINOR_MUSCLES,
  REST_SEC,
  VOLUME_BAND,
} from "../src/index.ts";

describe("domain and constants", () => {
  it("has unique rule ids and disjoint major/minor muscle sets", () => {
    expect(new Set(ALL_RULE_IDS).size).toBe(ALL_RULE_IDS.length);
    expect(MAJOR_MUSCLES.filter((m) => (MINOR_MUSCLES as readonly string[]).includes(m))).toEqual(
      [],
    );
  });

  it("keeps the weekly volume bands and rest times from the constraints", () => {
    expect(VOLUME_BAND).toEqual({ novice: [6, 10], intermediate: [10, 16], advanced: [12, 20] });
    expect(MIN_RIR).toEqual({ A: 2, B: 1, C: 0 });
    expect(REST_SEC).toEqual({ compound: 120, isolation: 90, plyometric: 90 });
  });

  it("types an exercise record", () => {
    const e: Exercise = {
      id: "back_squat",
      nameVi: "Squat",
      nameEn: "Back squat",
      pattern: "squat",
      primary: ["quads"],
      secondary: ["glutes"],
      equipment: ["barbell"],
      riskClass: "A",
      repRange: [6, 10],
      incrementKg: 2.5,
      loadType: "external",
      e1rmEligible: true,
      unilateral: false,
      longLengthBias: false,
      skill: 3,
      defaultRank: 1,
      cuesVi: [],
      reviewed: true,
    };
    expect(e.riskClass).toBe("A");
  });

  it("follows the spec for the numbers that waited on the owner (ruling P3)", () => {
    expect(ENERGY.palMax).toBe(2.1); // spec §8.1 "PAL từ 1.4 đến 2.1"
    expect(ENERGY.surplusShare).toBe(0.1); // spec §8.1 "ăn dư 5–10%"
    expect(CHECKIN.maintenanceBand).toBe(0.15);
  });
});
