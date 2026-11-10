import { describe, expect, it } from "vitest";
import { bmiBand } from "../src/energy.ts";
import {
  GIRTH_STANDARD,
  gradeSite,
  type StandardBody,
  siteStandard,
  weightStandard,
} from "../src/standards.ts";

// The owner's body on 2026-11-11: 172 cm, wrist 15, ankle 20.
const owner: StandardBody = { sex: "male", heightCm: 172, wristCm: 15, ankleCm: 20 };
const range = (site: Parameters<typeof siteStandard>[0], body = owner) => {
  const s = siteStandard(site, body);
  return s && [s.lowCm, s.highCm];
};

describe("each tape site's standard", () => {
  it("is the middle half of lean men of his height and frame", () => {
    expect(range("neck")).toEqual([34.5, 36.6]);
    expect(range("shoulder")).toEqual([103.9, 109.5]);
    expect(range("chest")).toEqual([87.7, 93.9]);
    expect(range("arm")).toEqual([27.7, 31.2]);
    expect(range("hip")).toEqual([87.4, 92.4]);
    expect(range("calf")).toEqual([33.0, 34.9]);
    expect(range("thigh")).toEqual([46.6, 52.1]);
  });

  it("grades his own tape: chest and shoulders under, the rest in", () => {
    const tape = { neck: 36.5, shoulder: 97.3, chest: 82, arm: 31, hip: 89, calf: 33.5, thigh: 51 };
    const grades = Object.fromEntries(
      Object.entries(tape).map(([site, cm]) => {
        const s = siteStandard(site as keyof typeof tape, owner);
        return [site, s && gradeSite(s, cm)];
      }),
    );
    expect(grades).toEqual({
      neck: "within",
      shoulder: "below",
      chest: "below",
      arm: "within",
      hip: "within",
      calf: "within",
      thigh: "within",
    });
  });

  it("counts the range's own ends as in it", () => {
    const s = siteStandard("arm", owner);
    if (!s) throw new Error("no standard");
    expect(gradeSite(s, 27.7)).toBe("within");
    expect(gradeSite(s, 27.6)).toBe("below");
    expect(gradeSite(s, 31.2)).toBe("within");
    expect(gradeSite(s, 31.3)).toBe("above");
  });

  it("grows with the frame bone and, but for the arm and calf, with height", () => {
    for (const [site, s] of Object.entries(GIRTH_STANDARD)) {
      if (s.frame) expect(s.b[2], site).toBeGreaterThan(0.9);
      expect(s.low, site).toBeLessThan(0);
      expect(s.high, site).toBeGreaterThan(0);
    }
    const tall = { ...owner, heightCm: 185 };
    expect(range("chest", tall)?.[0]).toBeGreaterThan(87.7);
    const broad = { ...owner, wristCm: 17.5 };
    expect(range("arm", broad)?.[0]).toBeGreaterThan(31.2);
  });

  it("has none without the frame bone it needs, for a woman, or for the bones and the forearm", () => {
    expect(range("chest", { ...owner, wristCm: null })).toBeNull();
    expect(range("calf", { ...owner, wristCm: null })).toEqual([33.0, 34.9]);
    expect(range("calf", { ...owner, ankleCm: null })).toBeNull();
    expect(range("thigh", { ...owner, wristCm: null, ankleCm: null })).toEqual([46.6, 52.1]);
    expect(range("chest", { ...owner, sex: "female" })).toBeNull();
    for (const site of ["forearm", "wrist", "ankle"] as const) expect(range(site)).toBeNull();
  });

  it("holds the waist under half the height, whoever it is", () => {
    const s = siteStandard("waist", { ...owner, sex: "female", wristCm: null, ankleCm: null });
    expect(s).toEqual({ kind: "limit", lowCm: null, highCm: 85.9 });
    if (!s) throw new Error("no standard");
    expect(gradeSite(s, 73)).toBe("within");
    expect(gradeSite(s, 85.9)).toBe("within");
    expect(gradeSite(s, 86)).toBe("above");
    // 171.5 cm: half is 85.75, so 85.7 is the last tenth under it.
    expect(siteStandard("waist", { ...owner, heightCm: 171.5 })?.highCm).toBe(85.7);
  });
});

describe("the weight standard", () => {
  it("is the Ministry of Health's normal BMI at his height, ends agreeing with bmiBand", () => {
    const w = weightStandard(172, 58.2);
    expect(w).toEqual({ lowKg: 54.8, highKg: 68, grade: "within" });
    const bmiAt = (kg: number) => bmiBand(kg / 1.72 ** 2);
    expect(bmiAt(54.7)).toBe("under");
    expect(bmiAt(54.8)).not.toBe("under");
    expect(bmiAt(68)).toBe("normal");
    expect(bmiAt(68.1)).toBe("over");
  });

  it("grades under, in and above it, and nothing without a weight", () => {
    expect(weightStandard(172, 54).grade).toBe("below");
    expect(weightStandard(172, 56).grade).toBe("within"); // Forge's "low" band is inside it
    expect(weightStandard(172, 70).grade).toBe("above");
    expect(weightStandard(172, null).grade).toBeNull();
  });
});
