import { EN } from "../i18n/en/index.ts";

/**
 * Forge speaks Vietnamese, or English when the owner picks it in Cài đặt (per device). Every string
 * a user can see is written in Vietnamese in the code and passed through t(): with English on, the
 * line comes from the English catalog (src/i18n/en), keyed by the Vietnamese text itself; with
 * Vietnamese on, or a line not translated yet, the Vietnamese is shown. {name} placeholders are
 * filled from `vars` in either language. An English line may hold a singular and a plural form
 * split by "|" ("{n} session|{n} sessions"): the first is used when vars.n is 1. A switch reloads
 * the app, so every screen, cached label and Intl formatter starts again in the new language.
 */
export type Lang = "vi" | "en";

const KEY = "forge.lang";

function read(): Lang {
  try {
    return localStorage.getItem(KEY) === "en" ? "en" : "vi";
  } catch {
    return "vi";
  }
}

let current: Lang = read();

/** The language on this device. */
export const lang = (): Lang => current;

/** BCP 47 tag for Intl and <html lang>. */
export const locale = (): string => (current === "en" ? "en-US" : "vi-VN");

/** Saves the choice and reloads into it. */
export function setLang(next: Lang, reload: () => void = () => window.location.reload()): void {
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // Private mode: the choice lasts until the reload only.
  }
  current = next;
  reload();
}

/** Test hook: switch without a reload. */
export const setLangForTest = (next: Lang) => {
  current = next;
};

/** The line in the current language, placeholders filled. */
export function t(vi: string, vars?: Record<string, string | number>): string {
  let line = current === "en" ? (EN[vi] ?? vi) : vi;
  if (current === "en" && line.includes("|")) {
    const [one = line, many = line] = line.split("|");
    line = Number(vars?.n) === 1 ? one : many;
  }
  return vars
    ? line.replace(/\{(\w+)\}/g, (all, k: string) => (k in vars ? String(vars[k]) : all))
    : line;
}

/** An exercise's name in the current language: its standard English name, or the Vietnamese one. */
export const exName = (
  ex: { nameVi: string; nameEn: string } | undefined,
  fallback: string,
): string => (ex ? (current === "en" ? ex.nameEn : ex.nameVi) : fallback);

/** A content card's text in the current language, Vietnamese when no English is written yet. */
export const inLang = (vi: string, en: string | undefined): string =>
  current === "en" && en ? en : vi;
