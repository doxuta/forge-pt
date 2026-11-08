import { expect, it } from "vitest";
import {
  acceptNote,
  JARGON,
  JARGON_PATTERN,
  judgeNote,
  NOTE_FALLBACK,
  NOTE_HIDDEN,
  type NoteFacts,
  noteFacts,
  type TodayTargets,
} from "../src/index.ts";

const F: NoteFacts = {
  goal: "gain",
  status: "adjusted",
  targetKcal: 3230,
  maintenanceKcal: 2950,
  fromKcal: 3080,
  toKcal: 3230,
  changeKcal: 150,
  undone: false,
  weekKg: 70.4,
  slopeKgPerWeek: 0.18,
  intake: "about",
  sessionsDone: 4,
  sessionsTarget: 3,
};

it("accepts a note that only uses the engine's numbers", () => {
  const s = "Chỉ tiêu tăng từ 3080 lên 3230 kcal vì cân tăng chậm, khoảng 0,18 kg mỗi tuần.";
  expect(acceptNote(`  ${s} `, F)).toBe(s); // N1
  expect(acceptNote("Mức mới là 3.230 kcal.", F)).toBe("Mức mới là 3.230 kcal."); // N5
  expect(acceptNote("Bạn tập 4 buổi, cân nặng trung bình 70,4 kg.", F)).not.toBeNull();
  expect(acceptNote("Chỉ tiêu tăng 150 kcal.", F)).toBe("Chỉ tiêu tăng 150 kcal."); // changeKcal
});

it("rejects invented numbers, empty, long and linked notes", () => {
  expect(acceptNote("Chỉ tiêu lên 3500 kcal.", F)).toBeNull(); // N2
  expect(acceptNote("", F)).toBeNull();
  expect(acceptNote("   ", F)).toBeNull(); // N3
  expect(acceptNote("a".repeat(601), F)).toBeNull(); // N4
  expect(acceptNote("Xem https://x.y", F)).toBeNull(); // N6
  expect(acceptNote("Giảm 2 kg mỗi tuần.", { ...F, slopeKgPerWeek: -0.3 })).toBeNull();
  expect(acceptNote("Chỉ tiêu thêm một trăm năm mươi kcal.", F)).toBeNull(); // N8: number in words
  expect(acceptNote("Bạn đã lỡ một buổi.", F)).toBeNull(); // N9: talks about a miss
});

it("drops a note that uses a word the owner could not read (spec addendum D.3)", () => {
  for (const s of [
    "Cân xu hướng 70,4 kg.",
    "Forge đang hiệu chỉnh chỉ tiêu.",
    "Mức duy trì là 2950 kcal.",
    "Tuần sau là tuần deload.",
    "e1RM của bạn tăng.",
    "Giữ RIR 2 ở mỗi hiệp.",
    "XU HƯỚNG cân đang lên.",
  ])
    expect(acceptNote(s, F), s).toBeNull();
  // Whole words only for the short English ones: "Rirang" or "pride" are not RIR or e1RM.
  expect(JARGON_PATTERN.test("Prideful Rirang")).toBe(false);
  expect(JARGON).toContain("sàng lọc");
});

it("drops a reply that is not Vietnamese prose", () => {
  for (const s of [
    '{"items":[]}',
    '[{"note":"Tốt lắm"}]',
    "```\nChỉ tiêu tăng 150 kcal.\n```",
    "<p>Chỉ tiêu tăng 150 kcal.</p>",
    "Your target went up by 150 kcal.",
    "OK.",
    // Review RR-2: English with one Vietnamese word, a lead-in, a "json" tag, Markdown. The
    // numbers are F's, so only the prose guard can turn these away.
    "Your target stays at 3230 kcal. Cố lên!",
    "Great week, Tài! Keep going and eat to plan.",
    'json\n{"note": "Tuần này tốt."}',
    "json Tuần này bạn tập 4 buổi.",
    "**Nhận xét:** Tuần này bạn tập 4 buổi.",
    "# Nhận xét\nTuần này bạn tập 4 buổi.",
    "- Tuần này bạn tập 4 buổi.\n- Chỉ tiêu tăng 150 kcal.",
    "Here is the note: Tuần này bạn tập 4 buổi.",
    "Weekly note: Tuần này bạn tập 4 buổi, cố lên nhé.",
  ])
    expect(judgeNote(s, F), s).toEqual({ rejectedBy: "not_prose" });
  expect(acceptNote("Lên 3230 kcal.", F)).toBe("Lên 3230 kcal.");
  expect(acceptNote("Tuần này bạn tập 4 buổi. Cố lên nhé!", F)).not.toBeNull();
  // Unaccented Vietnamese words and the app's name are not English; a minus is not a list.
  expect(
    acceptNote("Forge giữ chỉ tiêu 3230 kcal cho tuần sau, khi cân tăng đều.", F),
  ).not.toBeNull();
  expect(acceptNote("Cân giảm -0,18 kg mỗi tuần.", F)).not.toBeNull();
});

it("names the guard that turned a reply away", () => {
  expect(judgeNote("Chỉ tiêu lên 3500 kcal.", F)).toEqual({ rejectedBy: "number" });
  expect(judgeNote("Cân xu hướng 70,4 kg.", F)).toEqual({ rejectedBy: "jargon" });
  expect(judgeNote("Xem https://x.y", F)).toEqual({ rejectedBy: "link" });
  expect(judgeNote("Bạn đã lỡ một buổi.", F)).toEqual({ rejectedBy: "blocked_word" });
  expect(judgeNote("", F)).toEqual({ rejectedBy: "empty_or_long" });
  expect(judgeNote("Lên 3230 kcal.", F)).toEqual({ note: "Lên 3230 kcal." });
});

it("reads digits from other scripts before checking them", () => {
  expect(acceptNote("Lên ３５００ kcal.", F)).toBeNull(); // full-width, folded to 3500
  expect(acceptNote("Lên ３２３０ kcal.", F)).toBe("Lên 3230 kcal.");
  expect(acceptNote("Lên ٣٢٣٠ kcal.", F)).toBeNull(); // Arabic-Indic
  expect(acceptNote("Lên ३२३० kcal.", F)).toBeNull(); // Devanagari
  expect(acceptNote("Tăng ⁵ kg.", F)).toBeNull(); // superscript 5
  expect(acceptNote("Bạn đã lỡ một buổi.".normalize("NFD"), F)).toBeNull();
});

it("allows ±0.05 around an engine number and reads dots and commas", () => {
  expect(acceptNote("Khoảng 0,2 kg mỗi tuần.", F)).not.toBeNull(); // 0.18 + 0.02
  expect(acceptNote("Khoảng 0,23 kg mỗi tuần.", F)).not.toBeNull(); // 0.18 + 0.05
  expect(acceptNote("Khoảng 0,25 kg mỗi tuần.", F)).toBeNull(); // 0.18 + 0.07
  expect(acceptNote("Khoảng 0.180 kg mỗi tuần.", F)).not.toBeNull(); // a decimal, not 180
  expect(acceptNote("Cân 70.4 kg.", F)).not.toBeNull();
  expect(acceptNote("Mức 2.950 kcal.", F)).not.toBeNull(); // thousands
  expect(acceptNote("Mức 2.951 kcal.", F)).toBeNull();
  expect(acceptNote("Số 1,2,3.", F)).toBeNull(); // malformed
});

const VIEW: TodayTargets = {
  sportKcal: 0,
  dayFlag: null,
  recentDayFlags: [],
  sleepMinutes: null,
  targetKcal: 2240,
  maintenanceKcal: 2600,
  status: "adjusted",
  macros: {
    proteinG: 160,
    proteinGPerKg: 2,
    proteinPerMealG: 40,
    fatG: 70,
    carbG: 230,
    fiberG: 30,
    fiberMinG: 25,
  },
  weekChange: { fromKcal: 2360, toKcal: 2240, undone: false },
  undoable: true,
  hasEstimate: true,
  warnings: [],
  reasons: [],
  day: "2026-11-02",
  weighIn: null,
  lastWeighIn: null,
  recentWeighIns: [],
  trendKg: 79.1,
  rateKgPerWeek: -0.4,
  intake: { week: "2026-10-26", answer: null, fromLogs: null },
};
const X = {
  goal: "lose" as const,
  weekKg: 79.4,
  slopeKgPerWeek: -0.25,
  sessionsDone: 3,
  sessionsTarget: 3,
};
const KEYS = [
  "goal",
  "status",
  "targetKcal",
  "maintenanceKcal",
  "fromKcal",
  "toKcal",
  "changeKcal",
  "undone",
  "weekKg",
  "slopeKgPerWeek",
  "intake",
  "sessionsDone",
  "sessionsTarget",
];

it("builds facts from today's targets and keeps the fallbacks free of digits", () => {
  const f = noteFacts(VIEW, X);
  expect(f).toEqual({
    goal: "lose",
    status: "adjusted",
    targetKcal: 2240,
    maintenanceKcal: 2600,
    fromKcal: 2360,
    toKcal: 2240,
    changeKcal: 120,
    undone: false,
    weekKg: 79.4,
    slopeKgPerWeek: -0.25,
    intake: null,
    sessionsDone: 3,
    sessionsTarget: 3,
  });
  expect(Object.keys(f)).toEqual(KEYS);
  expect(
    noteFacts({ ...VIEW, intake: { week: "2026-10-26", answer: "more", fromLogs: null } }, X)
      .intake,
  ).toBe("more");
  expect(noteFacts({ ...VIEW, intake: null }, X).intake).toBeNull();
  // Pregnant or breastfeeding: no kcal figure reaches the note, so none is written as a target.
  expect(noteFacts({ ...VIEW, status: "paused_screening" }, X)).toMatchObject({
    status: "paused_screening",
    targetKcal: null,
    maintenanceKcal: null,
    fromKcal: null,
    toKcal: null,
    changeKcal: null,
  });

  const none = noteFacts({ ...VIEW, weekChange: null }, X);
  expect(none).toMatchObject({ fromKcal: null, toKcal: null, changeKcal: null, undone: false });
  expect(Object.keys(none)).toEqual(KEYS);

  expect(NOTE_FALLBACK).not.toMatch(/\d/); // N7
  // Shown in held weeks too (weekChange null), so it must not claim a new or changed target.
  expect(NOTE_FALLBACK).not.toMatch(/mới|thay đổi|đổi/iu);
  expect(NOTE_HIDDEN).not.toMatch(/\d/);
});
