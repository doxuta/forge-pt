import type { RuleId } from "@forge/engine";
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
