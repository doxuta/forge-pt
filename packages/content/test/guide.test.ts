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
    // cuesEn is the English of the exercise's cuesVi, which may hold a tempo or an angle.
    const withDigits = IDS.filter((id) => {
      const { cuesEn: _, ...g } = guideFor(id) ?? { setupVi: [] };
      return /\d/.test(JSON.stringify(g));
    });
    expect(withDigits).toEqual([]);
  });

  it("says each line in English too, line for line, so the catalog pairs them up", () => {
    const MARKS = /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;
    for (const e of EXERCISES) {
      const g = guideFor(e.id);
      if (!g) continue;
      expect(g.cuesEn?.length, e.id).toBe(e.cuesVi.length);
      expect(g.setupEn?.length, e.id).toBe(g.setupVi.length);
      expect(g.mistakesEn?.length, e.id).toBe(g.mistakesVi.length);
      const en = [
        ...(g.cuesEn ?? []),
        ...(g.setupEn ?? []),
        ...(g.mistakesEn ?? []),
        g.breathingEn ?? "",
        g.safetyEn ?? "",
      ];
      // A "|" would split the line as a plural in t().
      for (const line of en)
        expect(
          line.trim().length > 5 && !MARKS.test(line) && !line.includes("|"),
          `${e.id}: ${line}`,
        ).toBe(true);
      for (const m of g.mistakesEn ?? []) expect(m, e.id).toMatch(/\S: \S/);
    }
  });

  it("gives a Vietnamese line shared by several exercises one English line that fits them all", () => {
    // The exercise screen looks each line up by its Vietnamese text (one t() namespace for cues,
    // set-up, mistakes, breathing and safety), so two English lines for one key would show one
    // exercise another's English.
    const seen = new Map<string, { en: string; id: string }>();
    const clashes: string[] = [];
    for (const e of EXERCISES) {
      const g = guideFor(e.id);
      if (!g) continue;
      const lines: Array<[string, string | undefined]> = [
        ...e.cuesVi.map((vi, i) => [vi, g.cuesEn?.[i]] as [string, string | undefined]),
        ...g.setupVi.map((vi, i) => [vi, g.setupEn?.[i]] as [string, string | undefined]),
        ...g.mistakesVi.map((vi, i) => [vi, g.mistakesEn?.[i]] as [string, string | undefined]),
        [g.breathingVi, g.breathingEn],
        [g.safetyVi, g.safetyEn],
      ];
      for (const [vi, en = ""] of lines) {
        const first = seen.get(vi);
        if (!first) seen.set(vi, { en, id: e.id });
        else if (first.en !== en)
          clashes.push(`${vi}\n  ${first.id}: ${first.en}\n  ${e.id}: ${en}`);
      }
    }
    expect(clashes).toEqual([]);
  });

  it("sends joint pain to Báo đau", () => {
    expect(GUIDE_FOOTER_VI).toContain("Báo đau");
  });

  it("has no guide for an unknown exercise", () => {
    expect(guideFor("no-such-exercise")).toBeNull();
  });
});
