import { formatNumberVi, type Level, type Muscle, type Reason, TEMPLATES } from "@forge/engine";
import { CARDS, type EvidenceCard } from "./evidence.ts";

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

export const LEVEL_VI: Record<Level, string> = {
  novice: "mới tập (dưới 1 năm)",
  intermediate: "đã tập đều 1–3 năm",
  advanced: "tập trên 3 năm",
};

// Slot keys are unique across templates (`sport.no_heavy_lower` passes the skipped slot's key).
const SLOT_VI = new Map<string, string>(
  Object.values(TEMPLATES).flatMap((t) => t.slots.map((s) => [s.key, s.nameVi] as const)),
);
const CARD_BY_RULE = new Map(CARDS.map((c) => [c.ruleId, c]));

/** Display text for a param value; undefined means it cannot be shown and its sentence is dropped. */
function show(key: string, value: string | number): string | undefined {
  if (key === "muscle")
    return Object.hasOwn(MUSCLE_VI, value) ? MUSCLE_VI[value as Muscle] : undefined;
  if (key === "skipped") return SLOT_VI.get(String(value));
  if (key === "level")
    return typeof value === "string" && Object.hasOwn(LEVEL_VI, value)
      ? LEVEL_VI[value as Level]
      : undefined;
  // A local date "YYYY-MM-DD" reads as "dd/mm" (leading zeros kept, e.g. "03/11").
  if (key === "readyFrom" || key === "restartDay")
    return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? `${value.slice(8, 10)}/${value.slice(5, 7)}`
      : undefined;
  if (key === "loadFactor")
    return typeof value === "number" ? `${Math.round(value * 100)}%` : undefined;
  // "cách đây khoảng 0 giờ" reads wrong right after a match: drop that sentence under one hour.
  if (key === "hours") return typeof value === "number" && value >= 1 ? String(value) : undefined;
  return typeof value === "number" ? groupedVi(value) : value;
}

/** A number as Vietnamese write it: a dot between thousands, a comma for decimals ("2.801", "83,3"). */
const groupedVi = (n: number): string => {
  const [whole = "", part] = formatNumberVi(n).split(",");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return part === undefined ? grouped : `${grouped},${part}`;
};

/**
 * Sentences of `text` with `{param}` placeholders filled from `params`. A sentence whose
 * placeholder has no showable value is dropped whole, so the text never contains a raw `{…}`.
 */
function fill(text: string, params: Reason["params"]): string {
  return text
    .split(/(?<=[.!?])\s+/)
    .flatMap((sentence) => {
      let complete = true;
      const filled = sentence.replace(/\{(\w+)\}/g, (_, key: string) => {
        const value = params?.[key];
        const shown = value === undefined ? undefined : show(key, value);
        if (shown === undefined) complete = false;
        return shown ?? "";
      });
      return complete ? [filled] : [];
    })
    .join(" ");
}

/** The explanation card for a reason: body and folded details, placeholders filled (see `fill`). */
export function explain(r: Reason): {
  titleVi: string;
  bodyVi: string;
  /** "" when the card has no details. */
  detailVi: string;
  sources: EvidenceCard["sources"];
} {
  const card = CARD_BY_RULE.get(r.ruleId);
  // A rule id from an older cached plan that this build no longer knows.
  if (!card) return { titleVi: "Quy tắc của Forge", bodyVi: "", detailVi: "", sources: [] };
  return {
    titleVi: card.titleVi,
    bodyVi: fill(card.bodyVi, r.params),
    detailVi: fill(card.detailVi ?? "", r.params),
    sources: card.sources,
  };
}
