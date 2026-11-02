import type { RuleId } from "@forge/engine";
import { FROM_PROGRESS_TOPICS } from "./from-progress.ts";
import { FROM_SESSION_TOPICS } from "./from-session.ts";
import { FROM_SETTINGS_TOPICS } from "./from-settings.ts";
import { FROM_SHEETS_TOPICS } from "./from-sheets.ts";
import { FROM_TODAY_TOPICS } from "./from-today.ts";
import { FROM_WEEK_TOPICS } from "./from-week.ts";
import { HABIT_TOPICS } from "./habits.ts";
import { NUTRITION_TOPICS } from "./nutrition.ts";
import { TECHNIQUE_TOPICS } from "./technique.ts";
import { TRAINING_TOPICS } from "./training.ts";
import type { TopicCard } from "./types.ts";

export * from "./habits.ts";
export * from "./nutrition.ts";
export * from "./technique.ts";
export * from "./training.ts";
export * from "./types.ts";

export const TOPIC_CARDS: TopicCard[] = [
  ...HABIT_TOPICS,
  ...TECHNIQUE_TOPICS,
  ...TRAINING_TOPICS,
  ...NUTRITION_TOPICS,
  ...FROM_TODAY_TOPICS,
  ...FROM_WEEK_TOPICS,
  ...FROM_PROGRESS_TOPICS,
  ...FROM_SESSION_TOPICS,
  ...FROM_SHEETS_TOPICS,
  ...FROM_SETTINGS_TOPICS,
];

const BY_ID = new Map(TOPIC_CARDS.map((t) => [t.topicId, t]));

export function explainTopic(id: string): TopicCard | undefined {
  return BY_ID.get(id);
}

/** Topic ids listed under "Đọc thêm" on each rule card, in TOPIC_CARDS order. */
export const READ_MORE: ReadonlyMap<RuleId, string[]> = (() => {
  const m = new Map<RuleId, string[]>();
  for (const t of TOPIC_CARDS)
    for (const r of t.readFrom ?? []) m.set(r, [...(m.get(r) ?? []), t.topicId]);
  return m;
})();
