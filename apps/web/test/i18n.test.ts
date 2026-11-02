import { afterEach, expect, it } from "vitest";
import { EN } from "../src/i18n/en/index.ts";
import { lang, setLang, setLangForTest, t } from "../src/lib/i18n.ts";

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
  const [vi, en] = Object.entries(EN)[0] ?? ["Cài đặt", "Cài đặt"];
  expect(t(vi)).toBe(en);
  expect(t("Một câu chưa ai dịch")).toBe("Một câu chưa ai dịch");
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
    const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    expect(holes(en), vi).toEqual(holes(vi));
  }
});
