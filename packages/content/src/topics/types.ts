import type { RuleId } from "@forge/engine";
import type { Source } from "../evidence.ts";

export interface TopicCard {
  topicId: string; // "edu.<group>.<name>", snake_case
  titleVi: string;
  bodyVi: string; // no {param}: a topic card is the same for everyone
  sources: Source[]; // 1–2
  readFrom?: RuleId[]; // rule cards whose explanation sheet lists this card under "Đọc thêm"
}
