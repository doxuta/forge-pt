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
import { IconDisc, Panel, type Tone } from "../components/ui.tsx";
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
  tone: Tone;
  Icon: Icon;
  rules: string[];
  reading: string[];
}> = [
  {
    key: "tap-luyen",
    label: "Tập luyện",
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
      "progress.strength_range",
      "progress.e1rm_trend",
    ],
    reading: ["training", "volume", "rir", "deload"],
  },
  {
    key: "dinh-duong",
    label: "Dinh dưỡng",
    tone: "kcal",
    Icon: MealIcon,
    rules: ["energy", "protein", "macros", "safety", "checkin"],
    reading: ["energy", "protein", "supplement", "nutrition"],
  },
  {
    key: "thoi-quen",
    label: "Thói quen",
    tone: "streak",
    Icon: FlameIcon,
    rules: ["habit"],
    reading: ["habit", "sleep", "reminder", "ai"],
  },
  {
    key: "ky-thuat",
    label: "Kỹ thuật và an toàn",
    tone: "protein",
    Icon: TargetIcon,
    rules: ["pain", "swap", "equipment", "screening"],
    reading: ["technique", "safety"],
  },
  {
    key: "can-nang",
    label: "Cân nặng và cơ thể",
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

// iOS list rows: a title and a chevron, 44 px tall, a hairline between rows.
const ROW = "flex min-h-11 w-full items-center gap-2 py-2.5 text-left text-[17px] leading-[22px]";

type Why = Pick<ComponentProps<typeof WhySheet>, "reasons" | "topics">;

/** Every "Vì sao?" card the app ships, by topic, readable offline. */
function Library() {
  const { chuDe } = Route.useSearch();
  const topic = TOPICS.find((t) => t.key === chuDe);
  const [why, setWhy] = useState<Why | null>(null);
  return (
    <TabPage
      title={topic ? topic.label : "Thư viện “Vì sao?”"}
      lead={topic ? undefined : "Vì sao Forge chọn bài, chỉnh tạ và đặt chỉ tiêu ăn uống."}
    >
      {topic ? (
        <TopicCards topic={topic} onOpen={setWhy} />
      ) : (
        <ul aria-label="Chủ đề" className="card-in mx-safe-4 my-3 grid grid-cols-2 gap-3">
          {TOPICS.map((t, i) => {
            const count =
              RULE_CARDS.filter((c) => topicOfRule(c.ruleId) === t).length +
              TOPIC_CARDS.filter((c) => topicOfReading(c.topicId) === t).length;
            return (
              // The odd last tile takes the whole row.
              <li key={t.key} className={i === TOPICS.length - 1 ? "col-span-2" : undefined}>
                <Link
                  to="/thu-vien"
                  search={{ chuDe: t.key }}
                  className="flex h-full min-h-28 flex-col justify-between gap-3 rounded-[20px] bg-card p-4 active:scale-[0.98] motion-safe:transition-transform"
                >
                  <IconDisc Icon={t.Icon} tone={t.tone} size="lg" />
                  <span>
                    <span className="block text-[17px] leading-[22px] font-semibold">
                      {t.label}
                    </span>
                    <span className="block text-[13px] leading-[18px] text-text-2">{`${count} thẻ`}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {why && <WhySheet reasons={why.reasons} topics={why.topics} onClose={() => setWhy(null)} />}
    </TabPage>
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
      <Panel aria-labelledby={id}>
        <div className="flex items-center gap-2.5">
          <IconDisc Icon={topic.Icon} tone={topic.tone} size="sm" />
          <h2 id={id} className="text-[17px] leading-[22px] font-semibold">
            {title}
          </h2>
        </div>
        <ul className="mt-1 divide-y divide-separator">
          {rows.map((r) => (
            <li key={r.key}>
              <button type="button" className={ROW} onClick={() => onOpen(r.why)}>
                <span className="min-w-0 flex-1">{r.title}</span>
                <ChevronRightIcon className="size-4 shrink-0 text-text-2/60" />
              </button>
            </li>
          ))}
        </ul>
      </Panel>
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
