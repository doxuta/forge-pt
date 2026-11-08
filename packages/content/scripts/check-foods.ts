// Checks written dish chunks before they go into foods.json (spec §5.8).
// Run: node packages/content/scripts/check-foods.ts <chunk.json>... [--portal <vf-vdd dir>]
// Labels and ids must be unique across the store and every *.json in the first chunk's folder (the
// other writers' chunks), so run it once more over all of them before merging: out/*.json.
// Exit 0: all pass. 1: an error. 2: only reviews without a written "note".
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { checkFood, type FoodProblem, foodContext, type PortalRow } from "../src/foodCheck.ts";
import { foods } from "../src/foods.ts";

const args = process.argv.slice(2);
const at = args.indexOf("--portal");
const portalDir =
  at >= 0 ? args.splice(at, 2)[1] : join(homedir(), ".cache/forge-food/research/downloads/vf-vdd");
const targets = args.map((a) => resolve(a));
if (!targets.length || !portalDir) {
  console.error("usage: check-foods.ts <chunk.json>... [--portal <dir>]");
  process.exit(1);
}

const rowsOf = (file: string): unknown[] | undefined => {
  try {
    const rows = JSON.parse(readFileSync(file, "utf8"));
    return Array.isArray(rows) ? rows : undefined;
  } catch {
    return undefined;
  }
};

const chunks = new Map<string, unknown[]>();
for (const file of targets) {
  const rows = rowsOf(file);
  if (!rows) {
    console.error(`${file}: not a JSON array of dishes`);
    process.exit(1);
  }
  chunks.set(file, rows);
}
const folder = dirname(targets[0] ?? ".");
for (const name of readdirSync(folder).filter((n) => n.endsWith(".json"))) {
  const file = join(folder, name);
  if (chunks.has(file)) continue;
  const rows = rowsOf(file);
  // A sibling still being written: its labels are not known yet.
  if (rows) chunks.set(file, rows);
  else console.warn(`warning: skipped ${name}, not a JSON array yet`);
}

// Rows too broken for the schema still claim their labels, so a clash shows on both sides.
type Labelled = { id: string; nameVi: string; aliases: string[]; kcal: number };
const labelled = (r: unknown): r is Labelled => {
  const x = r as Partial<Labelled> | null;
  return typeof x?.id === "string" && typeof x.nameVi === "string" && Array.isArray(x.aliases);
};
const all = [...foods, ...[...chunks.values()].flat().filter(labelled)];

const portal: PortalRow[] = [];
const pages = (kind: string) =>
  existsSync(join(portalDir, kind))
    ? readdirSync(join(portalDir, kind))
        .filter((n) => n.endsWith(".json"))
        .flatMap((n) => JSON.parse(readFileSync(join(portalDir, kind, n), "utf8")).data)
    : [];
for (const r of pages("dish"))
  portal.push({ name: r.name_vi, kcal: Number(r.total_energy), kind: "dish" });
for (const r of pages("food"))
  portal.push({ name: r.name_vi, kcal: Number(r.energy), kind: "food" });
if (!portal.length) console.warn(`warning: no portal rows in ${portalDir}, portal rule skipped`);

const ctx = foodContext(all, portal);
const sheets = readFileSync(
  new URL("../../../apps/web/src/i18n/en/sheets.ts", import.meta.url),
  "utf8",
);
const english = new Set([...sheets.matchAll(/^\s*"([^"]+)":/gm)].map((m) => m[1]));
const noEnglish = new Set<string>();

let dishes = 0;
let errors = 0;
let reviews = 0;
for (const file of targets)
  for (const row of chunks.get(file) ?? []) {
    dishes++;
    const note = (row as { note?: unknown })?.note;
    const noted = typeof note === "string" && note.trim() !== "";
    const problems: FoodProblem[] = checkFood(row, ctx);
    const serving = (row as { serving?: unknown })?.serving;
    if (typeof serving === "string" && !english.has(serving)) noEnglish.add(serving);
    if (!problems.length) continue;
    const failed = problems.some((p) => p.level === "error");
    if (failed) errors++;
    else if (!noted) reviews++;
    for (const p of problems) {
      const tag = p.level === "review" ? (noted ? "review (noted)" : "review") : "error";
      console.log(`${basename(file)} ${p.id}: ${tag} ${p.rule}: ${p.message}`);
    }
  }

if (noEnglish.size)
  console.log(
    `todo at merge, add EN lines to sheets.ts for servings: ${[...noEnglish].join(", ")}`,
  );
console.log(`${dishes} dishes: ${errors} with errors, ${reviews} with reviews lacking a note`);
process.exit(errors ? 1 : reviews ? 2 : 0);
