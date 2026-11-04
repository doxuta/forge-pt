import { formatNumberVi, type Level, type Muscle, type Reason, TEMPLATES } from "@forge/engine";
import { CARDS, type EvidenceCard } from "./evidence.ts";
import { EXERCISES } from "./exercises.ts";

export const MUSCLE_VI: Record<Muscle, string> = {
  chest: "ngực",
  lats: "xô",
  upper_back: "lưng trên",
  front_delts: "vai trước",
  side_delts: "vai giữa",
  rear_delts: "vai sau",
  biceps: "tay trước",
  triceps: "tay sau",
  forearms: "cẳng tay",
  quads: "đùi trước",
  hamstrings: "đùi sau",
  glutes: "mông",
  adductors: "đùi trong",
  calves: "bắp chân",
  abs: "bụng",
  lower_back: "lưng dưới",
};

/** The same muscles as a lifter names them in English, lowercase like MUSCLE_VI. */
export const MUSCLE_EN: Record<Muscle, string> = {
  chest: "chest",
  lats: "lats",
  upper_back: "upper back",
  front_delts: "front delts",
  side_delts: "side delts",
  rear_delts: "rear delts",
  biceps: "biceps",
  triceps: "triceps",
  forearms: "forearms",
  quads: "quads",
  hamstrings: "hamstrings",
  glutes: "glutes",
  adductors: "adductors",
  calves: "calves",
  abs: "abs",
  lower_back: "lower back",
};

export const LEVEL_VI: Record<Level, string> = {
  novice: "mới tập (dưới 1 năm)",
  intermediate: "đã tập đều 1–3 năm",
  advanced: "tập trên 3 năm",
};

const LEVEL_EN: Record<Level, string> = {
  novice: "new to lifting, under 1 year",
  intermediate: "1–3 years of steady training",
  advanced: "over 3 years of training",
};

// Slot keys are unique across templates (`sport.no_heavy_lower` passes the skipped slot's key).
const SLOT_VI = new Map<string, string>(
  Object.values(TEMPLATES).flatMap((t) => t.slots.map((s) => [s.key, s.nameVi] as const)),
);
const SLOT_EN: Readonly<Record<string, string>> = {
  upper_a: "Upper A",
  lower_a: "Lower A",
  upper_b: "Upper B",
  lower_b: "Lower B",
  upper: "Upper",
  lower: "Lower",
  push: "Push",
  pull: "Pull",
  legs: "Legs",
};
/** Word params the engine and API pass in Vietnamese; the English cards are written around these. */
const WORD_EN: Readonly<Record<string, string>> = {
  giảm: "down",
  tăng: "up",
  "ít hơn": "below",
  "nhiều hơn": "above",
  dưới: "lower",
  trên: "upper",
};
const EXERCISE_EN = new Map(EXERCISES.map((e) => [e.nameVi, e.nameEn]));
const MONTH_EN = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const CARD_BY_RULE = new Map(CARDS.map((c) => [c.ruleId, c]));

type Lang = "vi" | "en";

/** Display text for a param value; undefined means it cannot be shown and its sentence is dropped. */
function show(key: string, value: string | number, lang: Lang): string | undefined {
  const en = lang === "en";
  if (key === "muscle")
    return Object.hasOwn(MUSCLE_VI, value)
      ? (en ? MUSCLE_EN : MUSCLE_VI)[value as Muscle]
      : undefined;
  if (key === "skipped") {
    const vi = SLOT_VI.get(String(value));
    return en && vi ? (SLOT_EN[value] ?? vi) : vi;
  }
  if (key === "level")
    return typeof value === "string" && Object.hasOwn(LEVEL_VI, value)
      ? (en ? LEVEL_EN : LEVEL_VI)[value as Level]
      : undefined;
  // A local date "YYYY-MM-DD" reads as "dd/mm" (leading zeros kept, e.g. "03/11"), or "Nov 3".
  if (key === "readyFrom" || key === "restartDay" || key === "offWeek") {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
    return en
      ? `${MONTH_EN[Number(value.slice(5, 7)) - 1]} ${Number(value.slice(8, 10))}`
      : `${value.slice(8, 10)}/${value.slice(5, 7)}`;
  }
  if (key === "loadFactor")
    return typeof value === "number" ? `${Math.round(value * 100)}%` : undefined;
  // "cách đây khoảng 0 giờ" reads wrong right after a match: drop that sentence under one hour.
  if (key === "hours") return typeof value === "number" && value >= 1 ? String(value) : undefined;
  if (typeof value === "number") return en ? groupedEn(value) : groupedVi(value);
  if (!en) return value;
  if (key === "exercise") return EXERCISE_EN.get(value) ?? value;
  // "0–1,5%" from the API: a decimal comma in English reads as a thousands separator.
  if (key === "range") return value.replace(/(\d),(\d)/g, "$1.$2");
  return WORD_EN[value] ?? value;
}

/** A number as Vietnamese write it: a dot between thousands, a comma for decimals ("2.801", "83,3"). */
const groupedVi = (n: number): string => {
  const [whole = "", part] = formatNumberVi(n).split(",");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return part === undefined ? grouped : `${grouped},${part}`;
};

/** The same in English: "2,801", "83.3". */
const groupedEn = (n: number): string => {
  const [whole = "", part] = String(n).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return part === undefined ? grouped : `${grouped}.${part}`;
};

/**
 * Sentences of `text` with `{param}` placeholders filled from `params`. A sentence whose
 * placeholder has no showable value is dropped whole, so the text never contains a raw `{…}`.
 */
function fill(text: string, params: Reason["params"], lang: Lang): string {
  return text
    .split(/(?<=[.!?])\s+/)
    .flatMap((sentence) => {
      let complete = true;
      const filled = sentence.replace(/\{(\w+)\}/g, (_, key: string) => {
        const value = params?.[key];
        const shown = value === undefined ? undefined : show(key, value, lang);
        if (shown === undefined) complete = false;
        return shown ?? "";
      });
      return complete ? [filled] : [];
    })
    .join(" ");
}

/**
 * The explanation card for a reason: body and folded details, placeholders filled (see `fill`), in
 * Vietnamese and in English (the En fields are "" where a card has no English yet).
 */
export function explain(r: Reason): {
  titleVi: string;
  bodyVi: string;
  /** "" when the card has no details. */
  detailVi: string;
  titleEn: string;
  bodyEn: string;
  detailEn: string;
  sources: EvidenceCard["sources"];
} {
  const card = CARD_BY_RULE.get(r.ruleId);
  // A rule id from an older cached plan that this build no longer knows.
  if (!card)
    return {
      titleVi: "Quy tắc của Forge",
      bodyVi: "",
      detailVi: "",
      titleEn: "A Forge rule",
      bodyEn: "",
      detailEn: "",
      sources: [],
    };
  return {
    titleVi: card.titleVi,
    bodyVi: fill(card.bodyVi, r.params, "vi"),
    detailVi: fill(card.detailVi ?? "", r.params, "vi"),
    titleEn: card.titleEn ?? "",
    bodyEn: fill(card.bodyEn ?? "", r.params, "en"),
    detailEn: fill(card.detailEn ?? "", r.params, "en"),
    sources: card.sources,
  };
}
