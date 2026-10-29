import { CARDS, TOPIC_CARDS } from "@forge/content";
import { ALL_RULE_IDS } from "@forge/engine";
import { createFileRoute } from "@tanstack/react-router";
import { Block } from "konsta/react";
import { type ComponentProps, useState } from "react";
import { TabPage } from "../components/TabPage.tsx";
import { WhySheet } from "../components/WhySheet.tsx";

export const Route = createFileRoute("/_app/thu-vien")({ component: Library });

/** Topic groups (the middle segment of a topic id), in reading order. */
const GROUP_VI: Record<string, string> = {
  technique: "Kỹ thuật",
  safety: "An toàn",
  training: "Chương trình tập",
  volume: "Khối lượng",
  rir: "RIR",
  deload: "Giảm tải",
  gain: "Tăng cân",
  energy: "Năng lượng",
  protein: "Đạm",
  supplement: "Thực phẩm bổ sung",
  nutrition: "Ăn uống",
  weigh: "Cân",
  body: "Cơ thể",
  sleep: "Giấc ngủ",
  habit: "Thói quen",
  reminder: "Nhắc nhở",
  ai: "AI",
};

const ROW = "block min-h-11 w-full py-2 text-left text-accent underline";
const RULES = ALL_RULE_IDS.flatMap((id) => CARDS.find((c) => c.ruleId === id) ?? []);
const GROUPS = Object.entries(GROUP_VI)
  .map(([group, label]) => ({
    label,
    topics: TOPIC_CARDS.filter((t) => t.topicId.split(".")[1] === group),
  }))
  .filter((g) => g.topics.length > 0);

type Why = Pick<ComponentProps<typeof WhySheet>, "reasons" | "topics">;

/** Every "Vì sao?" card the app ships, readable offline. */
function Library() {
  const [why, setWhy] = useState<Why | null>(null);
  return (
    <TabPage title="Thư viện “Vì sao?”">
      <Block>
        <section aria-label="Quy tắc Forge đang dùng" className="space-y-2">
          <h2 className="text-lg font-semibold">Quy tắc Forge đang dùng</h2>
          <ul>
            {RULES.map((c) => (
              <li key={c.ruleId}>
                <button
                  type="button"
                  className={ROW}
                  onClick={() => setWhy({ reasons: [{ ruleId: c.ruleId }] })}
                >
                  {c.titleVi}
                </button>
              </li>
            ))}
          </ul>
        </section>
      </Block>
      <Block>
        <section aria-label="Đọc thêm" className="space-y-4">
          <h2 className="text-lg font-semibold">Đọc thêm</h2>
          {GROUPS.map((g) => (
            <div key={g.label}>
              <h3 className="font-semibold">{g.label}</h3>
              <ul>
                {g.topics.map((t) => (
                  <li key={t.topicId}>
                    <button
                      type="button"
                      className={ROW}
                      onClick={() => setWhy({ reasons: [], topics: [t.topicId] })}
                    >
                      {t.titleVi}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      </Block>
      {why && <WhySheet reasons={why.reasons} topics={why.topics} onClose={() => setWhy(null)} />}
    </TabPage>
  );
}
