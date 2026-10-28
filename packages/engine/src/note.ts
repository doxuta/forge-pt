import type { CheckinStatus, IntakeAnswer, TodayTargets } from "./checkin.ts";
import type { Goal } from "./domain.ts";

/** The only data the weekly AI note sees (spec §9 "engine computes, AI explains"). Key order is hashed. */
export interface NoteFacts {
  goal: Goal;
  status: CheckinStatus;
  targetKcal: number;
  maintenanceKcal: number;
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
export const NOTE_FALLBACK =
  "Chưa có nhận xét tuần. Thay đổi của tuần vẫn được áp dụng; bấm “Vì sao calo tuần này?” để xem lý do.";
export const NOTE_HIDDEN = "Nhận xét có số liệu nên đang ẩn.";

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
  const c = t.weekChange;
  return {
    goal: x.goal,
    status: t.status,
    targetKcal: t.targetKcal,
    maintenanceKcal: t.maintenanceKcal,
    fromKcal: c ? c.fromKcal : null,
    toKcal: c ? c.toKcal : null,
    changeKcal: c ? Math.abs(c.toKcal - c.fromKcal) : null,
    undone: c ? c.undone : false,
    weekKg: x.weekKg,
    slopeKgPerWeek: x.slopeKgPerWeek,
    intake: t.intake?.answer ?? null,
    sessionsDone: x.sessionsDone,
    sessionsTarget: x.sessionsTarget,
  };
}

// No \b: "ỡ" is not a \w character. A false block only shows the fallback, which is safe.
// ponytail: small numbers in words ("hai buổi") still pass; the prompt asks for digits.
const BLOCKED = /trăm|nghìn|ngàn|triệu|chục|mươi|mười|rưỡi|gấp đôi|gấp ba|lỡ|bỏ buổi/i;
const THOUSANDS = /^\d{1,3}(\.\d{3})+$/; // "3.230" = 3230

/** "3.230" → 3230, "0,18" → 0.18; NaN for anything else odd ("1,2,3"). */
const readNumber = (token: string) =>
  Number(THOUSANDS.test(token) ? token.replaceAll(".", "") : token.replace(",", "."));

/** The AI note when every digit in it is one of the engine's numbers (±0.05), else null. */
export function acceptNote(text: string, facts: NoteFacts): string | null {
  // NFC so a decomposed "lỡ" cannot slip past the word filter.
  const s = text.trim().normalize("NFC");
  if (!s || s.length > NOTE.maxChars || /http/i.test(s) || BLOCKED.test(s)) return null;
  const known = Object.values(facts)
    .filter((v): v is number => typeof v === "number")
    .map(Math.abs);
  for (const token of s.match(/\d+(?:[.,]\d+)*/g) ?? []) {
    const n = readNumber(token);
    if (!known.some((k) => Math.abs(k - n) <= 0.05 + 1e-9)) return null;
  }
  return s;
}
