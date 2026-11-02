import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

/**
 * The iOS 27 redesign's purge list, as a test: none of these patterns may come back in the web
 * app's code. Comment lines are skipped, so a comment can still say what was removed and why.
 */
const SRC = `${import.meta.dirname}/../src`;
const files = (readdirSync(SRC, { recursive: true }) as string[])
  .filter((f) => /\.(tsx?|css)$/.test(f) && !f.endsWith("routeTree.gen.ts"))
  .map((f) => ({ f, lines: readFileSync(`${SRC}/${f}`, "utf8").split("\n") }));
const COMMENT = /^\s*(\/\/|\*|\/\*|\{\/\*)/;

// Rings and rounded figures are back (2026-11-03): the owner asked for Hôm nay in Apple Fitness's
// style, so they left this list on purpose.
const BANNED: Array<[why: string, pattern: RegExp]> = [
  ["uppercase eyebrows", /\buppercase\b/],
  ["underlined links", /\bunderline\b/],
  ["letter-spacing", /\btracking-/],
  ["gradients", /\bbg-(gradient|linear)-/],
  ["the card entrance animation", /\bcard-in\b/],
  // Protein has its own hue again (2026-11-03, the owner: calo and đạm looked alike); the
  // other four stay purged.
  ["the old activity colours", /\b(text|bg|fill|stroke|border)-(kcal|workout|weight|streak)\b/],
  ["Konsta's outlined button", /\boutline(?=[\s=}>/]|$)/],
  ["coloured side stripes", /\bborder-l-\d/],
  ["hand-sized text where a .t-* class exists", /text-\[(1[1-9]|2\d|3\d)px\]/],
];

it("keeps the purged anti-patterns out of the web app", () => {
  const hits: string[] = [];
  for (const { f, lines } of files)
    lines.forEach((line, i) => {
      if (COMMENT.test(line)) return;
      for (const [why, re] of BANNED) if (re.test(line)) hits.push(`${f}:${i + 1} ${why}`);
    });
  expect(hits).toEqual([]);
});

it("names close and back only through aria-label, never as words on a button", () => {
  const hits: string[] = [];
  for (const { f, lines } of files)
    lines.forEach((line, i) => {
      if (COMMENT.test(line) || /aria-label/.test(line)) return;
      if (/^\s*(Đóng|Quay lại)\s*$|>(Đóng|Quay lại)</.test(line)) hits.push(`${f}:${i + 1}`);
    });
  expect(hits).toEqual([]);
});
