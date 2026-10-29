import { CARDS, TOPIC_CARDS } from "@forge/content";
import { ALL_RULE_IDS } from "@forge/engine";
import { createFileRoute, Link } from "@tanstack/react-router";
import { type ComponentProps, type ComponentType, useState } from "react";
import {
  BookIcon,
  ChevronRightIcon,
  DumbbellIcon,
  FlameIcon,
  MealIcon,
  ScaleIcon,
  TargetIcon,
} from "../components/icons.tsx";
import { TabPage } from "../components/TabPage.tsx";
import {
  IconDisc,
  IconTile,
  Panel,
  TONE_DEEP_TEXT,
  TONE_HERO,
  TONE_TEXT,
  type Tone,
} from "../components/ui.tsx";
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

// Literal class names, so Tailwind finds them: each topic's tile is tinted in its colour.
const TILE_TINT: Record<Tone, string> = {
  kcal: "bg-kcal/12 dark:bg-kcal/20",
  protein: "bg-protein/12 dark:bg-protein/20",
  workout: "bg-workout/12 dark:bg-workout/20",
  weight: "bg-weight/12 dark:bg-weight/20",
  streak: "bg-streak/12 dark:bg-streak/20",
};

/** A reading card for today: the same one all day, the next one tomorrow. */
function cardOfTheDay() {
  const day = Math.floor(Date.now() / 86_400_000);
  return TOPIC_CARDS[day % TOPIC_CARDS.length];
}

// iOS list rows: a title and a chevron, 44 px tall, a hairline between rows.
const ROW = "flex min-h-11 w-full items-center gap-2 py-2.5 text-left text-[17px] leading-[22px]";

type Why = Pick<ComponentProps<typeof WhySheet>, "reasons" | "topics">;

/** Every explanation card the app ships, by topic, readable offline. */
function Library() {
  const { chuDe } = Route.useSearch();
  const topic = TOPICS.find((t) => t.key === chuDe);
  const [why, setWhy] = useState<Why | null>(null);
  return (
    <TabPage
      title={topic ? topic.label : "Thư viện kiến thức"}
      lead={
        topic
          ? undefined
          : "Forge chọn bài, chỉnh tạ và đặt chỉ tiêu ăn uống thế nào, giải thích ngắn gọn."
      }
    >
      {topic ? (
        <TopicCards topic={topic} onOpen={setWhy} />
      ) : (
        <>
          <Featured onOpen={setWhy} />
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
                    // Top-aligned: a label that wraps grows the tile down, never pushes its title up.
                    className={`flex h-full min-h-28 flex-col justify-start gap-3 rounded-[20px] p-4 active:scale-[0.98] motion-safe:transition-transform ${TILE_TINT[t.tone]}`}
                  >
                    <IconTile Icon={t.Icon} tone={t.tone} size="lg" />
                    <span>
                      <span className="block text-[17px] leading-[22px] font-semibold">
                        {t.label}
                      </span>
                      {/* Text colour, not text-2: grey on the light tint falls under 4.5:1. */}
                      <span className="mt-0.5 block text-[13px] leading-[18px]">{t.teaser}</span>
                      <span className="mt-1 block text-[13px] leading-[18px] font-semibold">{`${count} thẻ`}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {why && <WhySheet reasons={why.reasons} topics={why.topics} onClose={() => setWhy(null)} />}
    </TabPage>
  );
}

/** Today's reading card as a hero in its topic's colour, with "Đọc tiếp". */
function Featured({ onOpen }: { onOpen: (why: Why) => void }) {
  const card = cardOfTheDay();
  if (!card) return null;
  const t = topicOfReading(card.topicId) ?? TOPICS[0];
  if (!t) return null;
  return (
    <section
      aria-labelledby="thu-vien-hom-nay"
      className={`card-in mx-safe-4 my-3 rounded-[20px] bg-gradient-to-br p-4 text-white ${TONE_HERO[t.tone]}`}
    >
      <p className="flex items-center gap-2 text-[13px] leading-[18px] font-semibold uppercase">
        <t.Icon className="size-4" />
        {`Bài đọc hôm nay · ${t.label}`}
      </p>
      <h2 id="thu-vien-hom-nay" className="mt-2 text-[22px] leading-7 font-bold">
        {card.titleVi}
      </h2>
      <button
        type="button"
        className={`mt-4 min-h-11 rounded-full bg-white px-5 text-[17px] font-semibold ${TONE_DEEP_TEXT[t.tone]}`}
        onClick={() => onOpen({ reasons: [], topics: [card.topicId] })}
      >
        Đọc tiếp
      </button>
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
  const list = (
    id: string,
    title: string,
    RowIcon: Icon,
    rows: Array<{ key: string; title: string; why: Why }>,
  ) =>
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
                <span
                  aria-hidden="true"
                  className={`flex size-7 shrink-0 items-center justify-center rounded-full ${TILE_TINT[topic.tone]} ${TONE_TEXT[topic.tone]}`}
                >
                  <RowIcon className="size-4" />
                </span>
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
        topic.Icon,
        rules.map((c) => ({
          key: c.ruleId,
          title: c.titleVi,
          why: { reasons: [{ ruleId: c.ruleId }] },
        })),
      )}
      {list(
        "thu-vien-doc-them",
        "Đọc thêm",
        BookIcon,
        reading.map((t) => ({
          key: t.topicId,
          title: t.titleVi,
          why: { reasons: [], topics: [t.topicId] },
        })),
      )}
    </>
  );
}
