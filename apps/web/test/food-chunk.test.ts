import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

/**
 * Spec §5.7: the dish list (@forge/content/foods, its JSON and its index) loads with the meal
 * sheet, never with Hôm nay. Any value imported from it statically, anywhere in the web app, would
 * pull it into the chunk that imports it; so the only way in is the sheet's own import(), and
 * every other mention is `import type`, which the build erases. (An inline `import { type X }`
 * is not enough: under verbatimModuleSyntax it leaves `import "…"` behind.)
 */
const SRC = `${import.meta.dirname}/../src`;
const STORE = /["']@forge\/content\/foods["']|content\/src\/foods|foods\.json/;
// `typeof import("…")` is a type; a bare import("…") is the lazy load.
const LAZY = /(?<!typeof\s)import\(\s*["']@forge\/content\/foods["']\s*\)/g;
const SHEET = "components/food/FoodLogSheet.tsx";

const files = (readdirSync(SRC, { recursive: true }) as string[])
  .filter((f) => /\.tsx?$/.test(f))
  .map((f) => ({ f, src: readFileSync(`${SRC}/${f}`, "utf8") }));

it("loads the dish list only through the meal sheet's own import()", () => {
  const lazy = files.flatMap(({ f, src }) => (src.match(LAZY) ?? []).map(() => f));
  expect(lazy).toEqual([SHEET]);
});

it("imports nothing but types from the dish list anywhere else in the web app", () => {
  const hits: string[] = [];
  for (const { f, src } of files) {
    // Every import or export statement naming the store, comments aside.
    const code = src
      .replace(LAZY, "")
      .replace(/typeof\s+import\([^)]*\)/g, "")
      .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    for (const statement of code.match(/\b(?:import|export)\b[^;]*?;/g) ?? [])
      if (STORE.test(statement) && !/^import type\s/.test(statement.trim()))
        hits.push(`${f}: ${statement.replace(/\s+/g, " ")}`);
  }
  expect(hits).toEqual([]);
});

it("keeps the dish list out of the content and engine entries the app imports", () => {
  const root = `${import.meta.dirname}/../../../packages`;
  expect(readFileSync(`${root}/content/src/index.ts`, "utf8")).not.toMatch(/foods/);
  const engine = (readdirSync(`${root}/engine/src`) as string[]).filter((f) => f.endsWith(".ts"));
  for (const f of engine)
    expect(readFileSync(`${root}/engine/src/${f}`, "utf8"), f).not.toMatch(STORE);
});
