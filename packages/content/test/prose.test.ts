import { expect, it } from "vitest";
import { CARDS, TOPIC_CARDS } from "../src/index.ts";

/**
 * The prose a user reads on every card (titles, bodies, details, and the Forge-policy notes shown
 * under them). Sources stay in the source list; the text itself reads as plain Vietnamese.
 */
const texts = [
  ...CARDS.flatMap((c) => [
    [c.ruleId, c.titleVi],
    [c.ruleId, c.bodyVi],
    [c.ruleId, c.detailVi ?? ""],
    ...c.sources.filter((s) => s.strength === "heuristic").map((s) => [c.ruleId, s.citation]),
  ]),
  ...TOPIC_CARDS.flatMap((t) => [
    [t.topicId, t.titleVi],
    [t.topicId, t.bodyVi],
  ]),
] as Array<[string, string]>;

const sentences = (t: string) => t.split(/(?<=[.!?])\s+/).filter(Boolean);

it("names no author, year or guideline acronym in the prose", () => {
  const AUTHOR_YEAR = /\bet al\b|\p{Lu}\p{Ll}+(?: (?:&|và) \p{Lu}\p{Ll}+)? (?:19|20)\d{2}\b/u;
  const ACRONYM = /\b(?:ACSM|AHA|ACC|TOS|KDIGO|NICE|ISSN|WHO|Mifflin|9router)\b/u;
  const found = texts.filter(([, t]) => AUTHOR_YEAR.test(t) || ACRONYM.test(t));
  expect(found.map(([id, t]) => `${id}: ${t.match(AUTHOR_YEAR) ?? t.match(ACRONYM)}`)).toEqual([]);
});

it("uses curly quotes", () => {
  expect(texts.filter(([, t]) => t.includes('"')).map(([id]) => id)).toEqual([]);
});

it("gives every 'Một tổng hợp…' sentence a verb", () => {
  // "Một tổng hợp 20 nghiên cứu về chấn thương." has no predicate once the author name is gone.
  const verbless = texts.flatMap(([id, t]) =>
    sentences(t)
      .filter((s) => /^Một tổng hợp/u.test(s) && !/:|thấy|cho biết|đã so/u.test(s))
      .map((s) => `${id}: ${s}`),
  );
  expect(verbless).toEqual([]);
});
