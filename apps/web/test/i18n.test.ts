import { foods } from "@forge/content/foods";
import { afterEach, expect, it } from "vitest";
import { EN } from "../src/i18n/en/index.ts";
import { exName, inLang, lang, setLang, setLangForTest, t } from "../src/lib/i18n.ts";

afterEach(() => {
  setLangForTest("vi");
  localStorage.removeItem("forge.lang");
});

it("speaks Vietnamese by default and fills placeholders", () => {
  expect(lang()).toBe("vi");
  expect(t("Còn {n} kcal", { n: "1.480" })).toBe("Còn 1.480 kcal");
  // An unknown placeholder stays as written rather than vanishing.
  expect(t("Còn {n} kcal")).toBe("Còn {n} kcal");
});

it("reads English from the catalog, falling back to the Vietnamese line", () => {
  setLangForTest("en");
  const [vi, en] = Object.entries(EN).find(([, line]) => !line.includes("|")) ?? [
    "Cài đặt",
    "Cài đặt",
  ];
  expect(t(vi)).toBe(en);
  expect(t("Một câu chưa ai dịch")).toBe("Một câu chưa ai dịch");
});

it("picks the singular or plural English form by n", () => {
  setLangForTest("en");
  expect(t("{n} buổi", { n: 1 })).toMatch(/^1 /);
  // A key not in the catalog falls back to the Vietnamese, untouched.
  expect(t("{n} buổi chưa dịch", { n: 1 })).toBe("1 buổi chưa dịch");
});

it("names exercises and content in the current language", () => {
  const ex = { nameVi: "Squat thanh đòn sau lưng", nameEn: "Barbell Back Squat" };
  expect(exName(ex, "x")).toBe("Squat thanh đòn sau lưng");
  expect(inLang("Bao lâu", "How long")).toBe("Bao lâu");
  setLangForTest("en");
  expect(exName(ex, "x")).toBe("Barbell Back Squat");
  expect(exName(undefined, "barbell-back-squat")).toBe("barbell-back-squat");
  expect(inLang("Bao lâu", "How long")).toBe("How long");
  expect(inLang("Bao lâu", undefined)).toBe("Bao lâu");
});

it("saves the choice and reloads into it", () => {
  let reloaded = false;
  setLang("en", () => {
    reloaded = true;
  });
  expect(localStorage.getItem("forge.lang")).toBe("en");
  expect(lang()).toBe("en");
  expect(reloaded).toBe(true);
});

it("keeps every English line non-empty and every placeholder of the Vietnamese key", () => {
  for (const [vi, en] of Object.entries(EN)) {
    expect(en.trim(), vi).not.toBe("");
    const holes = (s: string) =>
      [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();
    expect(holes(en), vi).toEqual(holes(vi));
  }
});

it("has an English line for every dish serving in the store (spec §5.8)", () => {
  const missing = [...new Set(foods.map((f) => f.serving))].filter((s) => !(s in EN));
  expect(missing).toEqual([]);
  expect(EN["1 trái"]).not.toBe("1 cob");
});

it("never gives one Vietnamese line two English ones across the catalog's files", () => {
  // The catalog is keyed by the Vietnamese text, and index.ts spreads the files in order: a key
  // written again in a later file silently replaces the earlier line ("Vừa" on the finish sheet).
  const files = import.meta.glob<{ default: Record<string, string> }>("../src/i18n/en/*.ts", {
    eager: true,
  });
  const seen = new Map<string, { file: string; en: string }>();
  const clashes: string[] = [];
  for (const [file, mod] of Object.entries(files)) {
    if (file.endsWith("/index.ts")) continue;
    for (const [vi, en] of Object.entries(mod.default)) {
      const first = seen.get(vi);
      if (first && first.en !== en) clashes.push(`${vi}: ${first.file} / ${file}`);
      else seen.set(vi, { file, en });
    }
  }
  expect(clashes).toEqual([]);
});
