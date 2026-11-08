import type { CheckinStatus, IntakeAnswer, TodayTargets } from "./checkin.ts";
import type { Goal } from "./domain.ts";

/** The only data the weekly AI note sees (spec §9 "engine computes, AI explains"). Key order is hashed. */
export interface NoteFacts {
  goal: Goal;
  status: CheckinStatus;
  /** null with every kcal field while pregnant or breastfeeding (paused_screening): no target set. */
  targetKcal: number | null;
  maintenanceKcal: number | null;
  fromKcal: number | null;
  toKcal: number | null;
  changeKcal: number | null; // |toKcal − fromKcal|, null when no change
  undone: boolean;
  weekKg: number; // frozen on this week's check-in row: inputs.weightKg
  slopeKgPerWeek: number | null; // frozen on this week's check-in row: inputs.slopeKgPerWeek
  intake: IntakeAnswer | null;
  sessionsDone: number; // last week (m − 7 … m − 1), done gym sessions
  sessionsTarget: number; // max(1, slots − 1)
}

export const NOTE = { maxChars: 600, maxTokens: 1024, retryMinutes: 60, maxAttempts: 6 } as const; // [Claude]
// Served in any week (held, calibrating, changed or undone), so it claims no change of target.
export const NOTE_FALLBACK =
  "Chưa có nhận xét cho tuần này. Bấm “Tìm hiểu thêm về calo tuần này” để xem chỉ tiêu tuần này và lý do.";
export const NOTE_HIDDEN = "Nhận xét có số của bạn nên đang ẩn.";

export function noteFacts(
  t: TodayTargets,
  x: {
    goal: Goal;
    weekKg: number;
    slopeKgPerWeek: number | null;
    sessionsDone: number;
    sessionsTarget: number;
  },
): NoteFacts {
  // Pregnant or breastfeeding: need rises above maintenance (NASEM 2023), so the note gets no kcal
  // figure it could write as a target.
  const held = t.status === "paused_screening";
  const c = held ? null : t.weekChange;
  return {
    goal: x.goal,
    status: t.status,
    targetKcal: held ? null : t.targetKcal,
    maintenanceKcal: held ? null : t.maintenanceKcal,
    fromKcal: c ? c.fromKcal : null,
    toKcal: c ? c.toKcal : null,
    changeKcal: c ? Math.abs(c.toKcal - c.fromKcal) : null,
    undone: c ? c.undone : false,
    weekKg: x.weekKg,
    slopeKgPerWeek: x.slopeKgPerWeek,
    intake: t.intake?.answer ?? (t.intake?.fromLogs?.answer === "more" ? "more" : null),
    sessionsDone: x.sessionsDone,
    sessionsTarget: x.sessionsTarget,
  };
}

/**
 * Words the owner could not read (spec addendum D.3): never in a screen's copy (apps/web's
 * copy-words test reads this list), never in the weekly note (the prompt lists them, and a note
 * that still uses one is dropped for the fallback).
 */
export const JARGON = [
  "xu hướng",
  "hiệu chỉnh",
  "mức duy trì",
  "sàng lọc",
  "dự báo",
  "tham chiếu",
  "thâm hụt",
  "deload",
  "e1RM",
  "RIR",
  "sRPE",
  // Phrases the owner stumbled on in the "Vì sao?" cards (review VIS-F7).
  "ăn chênh",
  "quy ước tự đặt",
  "mức vận động là",
  "Ngưỡng tự đặt",
] as const;

/** JARGON as one case-insensitive pattern; the ASCII words match whole words only. */
export const JARGON_PATTERN = new RegExp(
  JARGON.map((w) => (/^[A-Za-z0-9]+$/.test(w) ? `\\b${w}\\b` : w)).join("|"),
  "iu",
);

// No \b: "ỡ" is not a \w character. A false block only shows the fallback, which is safe.
// ponytail: small numbers in words ("hai buổi") still pass; the prompt asks for digits.
const BLOCKED = /trăm|nghìn|ngàn|triệu|chục|mươi|mười|rưỡi|gấp đôi|gấp ba|lỡ|bỏ buổi/i;
const THOUSANDS = /^[1-9]\d{0,2}(\.\d{3})+$/; // "3.230" = 3230; "0.180" stays a decimal

/** "3.230" → 3230, "0,18" → 0.18; NaN for anything else odd ("1,2,3"). */
const readNumber = (token: string) =>
  Number(THOUSANDS.test(token) ? token.replaceAll(".", "") : token.replace(",", "."));

// Letters only Vietnamese spelling uses (precomposed after NFKC); English never has them.
const VI_LETTER = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

// Vietnamese words with no tone mark or hat, and the units and names a note may use. Units and
// the app's name count as neither Vietnamese nor English: "Lên 3230 kcal." is a note.
const VI_PLAIN = new Set(
  "anh cho chi con khi nay theo trong tay sau hay hai bao cao thay thanh nhanh nhau vui xin tin tim gian giao kia".split(
    " ",
  ),
);
const NEUTRAL = new Set(["kcal", "calo", "forge", "gym"]);
// Markup an AI adds around a note: braces, tags, code ticks, bold, headings, list bullets.
const MARKUP = /[{}<>`]|\*\*|__|^\s*#|^\s*[-*•]\s/m;

/**
 * A reply that is JSON, markup, a scrap or English is not a note for the owner: its first word
 * must be Vietnamese (no "Here is the note: …"), and so must most of its words of 3+ letters.
 */
function looksLikeVietnameseProse(s: string): boolean {
  if (MARKUP.test(s)) return false;
  const words = (s.match(/\p{L}+/gu) ?? []).map((w) => w.toLowerCase());
  if (words.join("").length < 5) return false; // a scrap: "OK.", "Ừ."
  const vi = (w: string) => VI_LETTER.test(w) || VI_PLAIN.has(w);
  const first = words.find((w) => !NEUTRAL.has(w));
  if (first === undefined || !vi(first)) return false;
  const counted = words.filter((w) => w.length >= 3 && !NEUTRAL.has(w));
  return counted.filter(vi).length >= 0.6 * counted.length;
}

/** Which guard turned a reply away; the log names it. */
export type NoteRejection =
  | "empty_or_long"
  | "link"
  | "blocked_word"
  | "not_prose"
  | "jargon"
  | "number";

/**
 * The AI note, or the guard that rejects it: every digit must be one of the engine's numbers
 * (±0.05), and the text must read as plain Vietnamese prose free of the words the owner could not
 * read.
 */
export function judgeNote(
  text: string,
  facts: NoteFacts,
): { note: string } | { rejectedBy: NoteRejection } {
  // NFKC composes a decomposed "lỡ" for the word filter and folds full-width, superscript and
  // circled digits to ASCII for the number scan; any other numeric character (Arabic-Indic,
  // Devanagari …) cannot be checked, so it rejects the note.
  const s = text.trim().normalize("NFKC");
  if (!s || s.length > NOTE.maxChars) return { rejectedBy: "empty_or_long" };
  if (/http/i.test(s)) return { rejectedBy: "link" };
  if (BLOCKED.test(s)) return { rejectedBy: "blocked_word" };
  if (!looksLikeVietnameseProse(s)) return { rejectedBy: "not_prose" };
  if (JARGON_PATTERN.test(s)) return { rejectedBy: "jargon" };
  if (/(?![0-9])\p{N}/u.test(s)) return { rejectedBy: "number" };
  const known = Object.values(facts)
    .filter((v): v is number => typeof v === "number")
    .map(Math.abs);
  for (const token of s.match(/\d+(?:[.,]\d+)*/g) ?? []) {
    const n = readNumber(token);
    if (!known.some((k) => Math.abs(k - n) <= 0.05 + 1e-9)) return { rejectedBy: "number" };
  }
  return { note: s };
}

/** The AI note when every guard in judgeNote passes, else null. */
export function acceptNote(text: string, facts: NoteFacts): string | null {
  const r = judgeNote(text, facts);
  return "note" in r ? r.note : null;
}
