import { describe, expect, it } from "vitest";
import guide from "../src/guide.json" with { type: "json" };
import { EXERCISES, GUIDE_FOOTER_VI, guideFor } from "../src/index.ts";

const IDS = EXERCISES.map((e) => e.id);

describe("guide.json", () => {
  it("has exactly one guide per catalog exercise", () => {
    expect(Object.keys(guide).sort()).toEqual([...IDS].sort());
  });

  it("fills every field with whole Vietnamese lines", () => {
    for (const id of IDS) {
      const g = guideFor(id);
      expect(g, id).not.toBeNull();
      if (!g) continue;
      expect(g.setupVi.length, id).toBeGreaterThanOrEqual(1);
      expect(g.mistakesVi.length, id).toBeGreaterThanOrEqual(2);
      for (const line of [...g.setupVi, ...g.mistakesVi, g.breathingVi, g.safetyVi])
        expect(line.trim().length, id).toBeGreaterThan(5);
    }
  });

  it("writes each mistake as 'mistake: fix'", () => {
    for (const id of IDS)
      for (const m of guideFor(id)?.mistakesVi ?? []) expect(m, id).toMatch(/\S: \S/);
  });

  it("leaves numbers to the plan: no digit anywhere", () => {
    const withDigits = IDS.filter((id) => /\d/.test(JSON.stringify(guideFor(id))));
    expect(withDigits).toEqual([]);
  });

  it("sends joint pain to Báo đau", () => {
    expect(GUIDE_FOOTER_VI).toContain("Báo đau");
  });

  it("has no guide for an unknown exercise", () => {
    expect(guideFor("no-such-exercise")).toBeNull();
  });
});
