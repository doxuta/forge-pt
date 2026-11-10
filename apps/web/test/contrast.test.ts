import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

/**
 * WCAG AA (4.5:1) for the text tokens the tour measured under it (critique 2026-11-11, item 14),
 * computed from styles.css itself: a token changed later must still pass on the surfaces it sits on.
 */
const css = readFileSync(`${import.meta.dirname}/../src/styles.css`, "utf8").replace(
  /\/\*[\s\S]*?\*\//g,
  "",
);
const block = (open: RegExp) => new RegExp(`${open.source}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? "";
const tokens = (body: string) =>
  Object.fromEntries(
    [...body.matchAll(/--color-([\w-]+):\s*([^;]+);/g)].map(([, name = "", value = ""]) => [
      name,
      value.trim(),
    ]),
  );
const LIGHT = tokens(block(/@theme/));
const DARK = { ...LIGHT, ...tokens(block(/\n\.dark/)) };

type Rgba = [r: number, g: number, b: number, a: number];
/** "#1a62d9" or "rgb(235 235 245 / 0.6)". */
function parse(value: string): Rgba {
  const hex = /^#([0-9a-f]{6})$/i.exec(value)?.[1];
  if (hex) return [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)).concat(1) as Rgba;
  const [r = 0, g = 0, b = 0, a = 1] = (value.match(/[\d.]+/g) ?? []).map(Number);
  return [r, g, b, a];
}
/** `fg` laid over an opaque `bg`. */
const over = (fg: Rgba, bg: Rgba): Rgba => [
  fg[0] * fg[3] + bg[0] * (1 - fg[3]),
  fg[1] * fg[3] + bg[1] * (1 - fg[3]),
  fg[2] * fg[3] + bg[2] * (1 - fg[3]),
  1,
];
const luminance = ([r, g, b]: Rgba) =>
  [r, g, b]
    .map((v) => v / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i]!, 0);
function contrast(theme: Record<string, string>, text: string, surface: string) {
  const bg = parse(theme[surface] ?? "");
  const [a, b] = [luminance(over(parse(theme[text] ?? ""), bg)), luminance(bg)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

it("keeps training figures readable on the page colour, not only on a card", () => {
  // "65 phút" on Tuần's rows sits on the page: #1e6ef4 was 4.10:1 there.
  expect(contrast(LIGHT, "training-text", "bg")).toBeGreaterThanOrEqual(4.5);
  expect(contrast(LIGHT, "training-text", "card")).toBeGreaterThanOrEqual(4.5);
  expect(contrast(DARK, "training-text", "bg")).toBeGreaterThanOrEqual(4.5);
  expect(contrast(DARK, "training-text", "card")).toBeGreaterThanOrEqual(4.5);
});

it("gives placeholders and other text people must read the secondary colour, which passes AA", () => {
  // Every surface a field sits on: a card, a sheet's card, the page.
  for (const theme of [LIGHT, DARK])
    for (const surface of ["card", "sheet-card", "bg"])
      expect(contrast(theme, "text-2", surface), surface).toBeGreaterThanOrEqual(4.5);
  // The tertiary colour does not, in either scheme: chevrons, empty circles and days still to
  // come only, never a placeholder or a line of text.
  expect(contrast(LIGHT, "text-3", "card")).toBeLessThan(3);
  expect(contrast(DARK, "text-3", "card")).toBeLessThan(3);
  const src = `${import.meta.dirname}/../src`;
  for (const file of [
    "components/ui.tsx",
    "components/SetRow.tsx",
    "components/inbody/InBodySheet.tsx",
    "routes/_app.bai-tap.tsx",
    "routes/_app.so-do.tsx",
  ])
    expect(readFileSync(`${src}/${file}`, "utf8"), file).not.toMatch(/placeholder:text-text-3/);
});
