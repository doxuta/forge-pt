import { CARDS, TOPIC_CARDS } from "@forge/content";
import { ALL_RULE_IDS } from "@forge/engine";
import { createFileRoute, Link } from "@tanstack/react-router";
import { type ComponentProps, type ComponentType, useState } from "react";
import {
  ChevronRightIcon,
  DumbbellIcon,
  FlameIcon,
  MealIcon,
  ScaleIcon,
  TargetIcon,
} from "../components/icons.tsx";
import { TabPage } from "../components/TabPage.tsx";
import { Section, type Tone } from "../components/ui.tsx";
import { WhySheet } from "../components/WhySheet.tsx";

type Icon = ComponentType<{ className?: string }>;

/**
 * The library's five topics (spec addendum B.4), each with its colour and icon: the rule cards
 * Forge uses by the first part of their id (a whole id where one part is split), and the reading
 * cards by the middle part of theirs.
 */
const TOPICS: Array<{
  key: string;
  label: string;
  /** One line under the label: what the topic answers. */
  teaser: string;
  tone: Tone;
  Icon: Icon;
  rules: string[];
  reading: string[];
}> = [
  {
    key: "tap-luyen",
    label: "Tập luyện",
    teaser: "Chọn bài, tăng tạ, nghỉ bao lâu.",
    tone: "workout",
    Icon: DumbbellIcon,
    rules: [
      "calibration",
      "progression",
      "autoreg",
      "rir",
      "volume",
      "time",
      "plyo",
      "sport",
      "deload",
      "stall",
      "break",
      "readiness",
      "illness",
      "progress.strength_range",
      "progress.e1rm_trend",
    ],
    reading: ["training", "volume", "rir", "deload"],
  },
  {
    key: "dinh-duong",
    label: "Dinh dưỡng",
    teaser: "Calo, đạm và chỉ tiêu mỗi ngày.",
    tone: "kcal",
    Icon: MealIcon,
    rules: ["energy", "protein", "macros", "safety", "checkin"],
    reading: ["energy", "protein", "supplement", "nutrition"],
  },
  {
    key: "thoi-quen",
    label: "Thói quen",
    teaser: "Giữ nhịp tập, ngủ đủ, nhắc nhở.",
    tone: "streak",
    Icon: FlameIcon,
    rules: ["habit"],
    reading: ["habit", "sleep", "reminder", "ai"],
  },
  {
    key: "ky-thuat",
    label: "Kỹ thuật và an toàn",
    teaser: "Tập đúng tư thế, đổi bài khi đau.",
    tone: "protein",
    Icon: TargetIcon,
    rules: ["pain", "swap", "equipment", "screening"],
    reading: ["technique", "safety"],
  },
  {
    key: "can-nang",
    label: "Cân nặng và cơ thể",
    teaser: "Cân lúc nào, đọc số thế nào.",
    tone: "weight",
    Icon: ScaleIcon,
    rules: [
      "weight",
      "body",
      "progress.weight_band",
      "progress.lean_gain_range",
      "progress.cut_expectation",
    ],
    reading: ["weigh", "body", "gain"],
  },
];

const RULE_CARDS = ALL_RULE_IDS.flatMap((id) => CARDS.find((c) => c.ruleId === id) ?? []);
/** A rule's topic: its whole id when a topic names it, else its first part. */
const topicOfRule = (ruleId: string) =>
  TOPICS.find((t) => t.rules.includes(ruleId)) ??
  TOPICS.find((t) => t.rules.includes(ruleId.split(".")[0] ?? ""));
const topicOfReading = (topicId: string) =>
  TOPICS.find((t) => t.reading.includes(topicId.split(".")[1] ?? ""));

export const Route = createFileRoute("/_app/thu-vien")({
  validateSearch: (search: Record<string, unknown>): { chuDe?: string } =>
    typeof search.chuDe === "string" ? { chuDe: search.chuDe } : {},
  component: Library,
});

/** A reading card for today: the same one all day, the next one tomorrow. */
function cardOfTheDay() {
  const day = Math.floor(Date.now() / 86_400_000);
  return TOPIC_CARDS[day % TOPIC_CARDS.length];
}

const CHEVRON = <ChevronRightIcon className="size-4 shrink-0 text-text-3" />;

type Why = Pick<ComponentProps<typeof WhySheet>, "reasons" | "topics">;

/** Every explanation card the app ships, by topic, readable offline. */
function Library() {
  const { chuDe } = Route.useSearch();
  const topic = TOPICS.find((t) => t.key === chuDe);
  const [why, setWhy] = useState<Why | null>(null);
  return (
    <TabPage
      title={topic ? topic.label : "Thư viện kiến thức"}
      subtitle={topic ? undefined : "Vì sao Forge chọn bài, chỉnh tạ và đặt chỉ tiêu ăn như vậy"}
      back={Boolean(topic)}
    >
      {topic ? (
        <TopicCards topic={topic} onOpen={setWhy} />
      ) : (
        <>
          <Featured onOpen={setWhy} />
          <Section id="thu-vien-chu-de" title="Chủ đề">
            <ul aria-label="Chủ đề" className="rows">
              {TOPICS.map((t) => {
                const count =
                  RULE_CARDS.filter((c) => topicOfRule(c.ruleId) === t).length +
                  TOPIC_CARDS.filter((c) => topicOfReading(c.topicId) === t).length;
                return (
                  <li key={t.key}>
                    <Link to="/thu-vien" search={{ chuDe: t.key }} className="row">
                      <span className="min-w-0 flex-1">
                        <span className="block">{t.label}</span>
                        <span className="block t-sub text-text-2">{t.teaser}</span>
                      </span>
                      <span className="shrink-0 t-body text-text-2 num">{`${count} thẻ`}</span>
                      {CHEVRON}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Section>
        </>
      )}
      {why && <WhySheet reasons={why.reasons} topics={why.topics} onClose={() => setWhy(null)} />}
    </TabPage>
  );
}

/** Today's reading card: one row under its own header, opening the card. */
function Featured({ onOpen }: { onOpen: (why: Why) => void }) {
  const card = cardOfTheDay();
  if (!card) return null;
  const t = topicOfReading(card.topicId) ?? TOPICS[0];
  if (!t) return null;
  return (
    <section aria-labelledby="thu-vien-hom-nay" className="mt-6">
      <h2 className="mb-2 px-[calc(var(--margin)+16px)] t-title2">Bài đọc hôm nay</h2>
      <div className="rows">
        <div>
          <button
            type="button"
            aria-label="Đọc tiếp"
            className="row"
            onClick={() => onOpen({ reasons: [], topics: [card.topicId] })}
          >
            <span className="min-w-0 flex-1">
              <span id="thu-vien-hom-nay" className="block">
                {card.titleVi}
              </span>
              <span className="block t-sub text-text-2">{t.label}</span>
            </span>
            {CHEVRON}
          </button>
        </div>
      </div>
    </section>
  );
}

/** One topic: Forge's own rules, then the reading cards, as iOS lists with chevrons. */
function TopicCards({
  topic,
  onOpen,
}: {
  topic: (typeof TOPICS)[number];
  onOpen: (why: Why) => void;
}) {
  const rules = RULE_CARDS.filter((c) => topicOfRule(c.ruleId) === topic);
  const reading = TOPIC_CARDS.filter((c) => topicOfReading(c.topicId) === topic);
  const list = (id: string, title: string, rows: Array<{ key: string; title: string; why: Why }>) =>
    rows.length > 0 && (
      <Section id={id} title={title} list>
        <ul className="rows">
          {rows.map((r) => (
            <li key={r.key}>
              <button type="button" className="row min-h-11" onClick={() => onOpen(r.why)}>
                <span className="min-w-0 flex-1">{r.title}</span>
                {CHEVRON}
              </button>
            </li>
          ))}
        </ul>
      </Section>
    );
  return (
    <>
      {list(
        "thu-vien-quy-tac",
        "Forge làm thế nào",
        rules.map((c) => ({
          key: c.ruleId,
          title: c.titleVi,
          why: { reasons: [{ ruleId: c.ruleId }] },
        })),
      )}
      {list(
        "thu-vien-doc-them",
        "Đọc thêm",
        reading.map((t) => ({
          key: t.topicId,
          title: t.titleVi,
          why: { reasons: [], topics: [t.topicId] },
        })),
      )}
    </>
  );
}
