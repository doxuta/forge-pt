import { CARDS, TOPIC_CARDS } from "@forge/content";
import { ALL_RULE_IDS } from "@forge/engine";
import { createFileRoute } from "@tanstack/react-router";
import { Card } from "konsta/react";
import { type ComponentProps, useState } from "react";
import { ChevronRightIcon } from "../components/icons.tsx";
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

// iOS list rows: a title and a chevron, 44 px tall, a hairline between rows.
const ROW = "flex min-h-11 w-full items-center gap-2 py-2.5 text-left text-[15px]";
const LIST = "divide-y divide-separator";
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
      <Card raised>
        <section aria-label="Quy tắc Forge đang dùng" className="space-y-2">
          <h2 className="text-lg font-semibold">Quy tắc Forge đang dùng</h2>
          <ul className={LIST}>
            {RULES.map((c) => (
              <li key={c.ruleId}>
                <button
                  type="button"
                  className={ROW}
                  onClick={() => setWhy({ reasons: [{ ruleId: c.ruleId }] })}
                >
                  <span className="min-w-0 flex-1">{c.titleVi}</span>
                  <ChevronRightIcon className="size-4 shrink-0 text-text-2/60" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      </Card>
      <Card raised>
        <section aria-label="Đọc thêm" className="space-y-4">
          <h2 className="text-lg font-semibold">Đọc thêm</h2>
          {GROUPS.map((g) => (
            <div key={g.label}>
              <h3 className="text-[13px] font-semibold tracking-wide text-text-2 uppercase">
                {g.label}
              </h3>
              <ul className={LIST}>
                {g.topics.map((t) => (
                  <li key={t.topicId}>
                    <button
                      type="button"
                      className={ROW}
                      onClick={() => setWhy({ reasons: [], topics: [t.topicId] })}
                    >
                      <span className="min-w-0 flex-1">{t.titleVi}</span>
                      <ChevronRightIcon className="size-4 shrink-0 text-text-2/60" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      </Card>
      {why && <WhySheet reasons={why.reasons} topics={why.topics} onClose={() => setWhy(null)} />}
    </TabPage>
  );
}
