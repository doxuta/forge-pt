import type { TopicCard } from "./types.ts";

/**
 * Explanations moved off the "today" screens into the library (Thư viện), so the screen keeps one
 * short line. Same rules as every topic card: a topicId whose middle part names a library group
 * (training, volume, rir, deload, energy, protein, supplement, nutrition, habit, sleep, reminder,
 * ai, technique, safety, weigh, body, gain), plain Vietnamese, 1–2 sources. Empty for now: the
 * flagged-day footnote of "Chỉ tiêu hôm nay" opens edu.weigh.day_flag (topics/from-sheets.ts).
 */
export const FROM_TODAY_TOPICS: TopicCard[] = [];
