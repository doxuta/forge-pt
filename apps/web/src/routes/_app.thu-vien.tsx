import { CARDS, TOPIC_CARDS } from "@forge/content";
import { ALL_RULE_IDS } from "@forge/engine";
import { createFileRoute, Link } from "@tanstack/react-router";
import { type ComponentProps, type ComponentType, useState } from "react";
import {
  ChevronRightIcon,
  DumbbellIcon,
  MealIcon,
  MoonIcon,
  ScaleIcon,
  TargetIcon,
} from "../components/icons.tsx";
import { TabPage } from "../components/TabPage.tsx";
import { ChevronCircle, Section } from "../components/ui.tsx";
import { WhySheet } from "../components/WhySheet.tsx";
import { inLang, t } from "../lib/i18n.ts";

type Icon = ComponentType<{ className?: string }>;

/**
 * The colour standard's hues a topic can take (styles.css): the mark colour for its glyph, and a
 * soft tile of the same hue behind the glyph on the featured card. Literal, so Tailwind finds them.
 */
const HUE = {
  training: { glyph: "text-training", tile: "bg-training/15" },
  nutrition: { glyph: "text-nutrition", tile: "bg-nutrition/15" },
  sleep: { glyph: "text-sleep", tile: "bg-sleep/15" },
  body: { glyph: "text-body", tile: "bg-body/15" },
} as const;

/**
 * The library's five topics (spec addendum B.4), each with its hue and glyph: the rule cards
 * Forge uses by the first part of their id (a whole id where one part is split), and the reading
 * cards by the middle part of theirs. Label and teaser are Vietnamese catalog keys, read through
 * t() at render (a module constant is built before the language is known in tests).
 */
const TOPICS: Array<{
  key: string;
  label: string;
  /** One line under the label: what the topic answers. */
  teaser: string;
  hue: (typeof HUE)[keyof typeof HUE];
  Icon: Icon;
  rules: string[];
  reading: string[];
}> = [
  {
    key: "tap-luyen",
    label: "Tập luyện",
    teaser: "Chọn bài, tăng tạ, nghỉ bao lâu.",
    hue: HUE.training,
    Icon: DumbbellIcon,
    rules: [
      "calibration",
      "progression",
      "autoreg",
      "rir",
      "volume",
      "programme",
      "focus",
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
    hue: HUE.nutrition,
    Icon: MealIcon,
    rules: ["energy", "protein", "macros", "safety", "checkin"],
    reading: ["energy", "protein", "supplement", "nutrition"],
  },
  {
    key: "thoi-quen",
    label: "Thói quen",
    teaser: "Giữ nhịp tập, ngủ đủ, nhắc nhở.",
    hue: HUE.sleep,
    Icon: MoonIcon,
    rules: ["habit"],
    reading: ["habit", "sleep", "reminder", "ai"],
  },
  {
    key: "ky-thuat",
    label: "Kỹ thuật và an toàn",
    teaser: "Tập đúng tư thế, đổi bài khi đau.",
    hue: HUE.training,
    Icon: TargetIcon,
    rules: ["pain", "swap", "equipment", "screening"],
    reading: ["technique", "safety"],
  },
  {
    key: "can-nang",
    label: "Cân nặng và cơ thể",
    teaser: "Cân lúc nào, đọc số thế nào.",
    hue: HUE.body,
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

/**
 * A list row led by its topic's 24px glyph, as Health lists its categories. The hairline above it
 * starts at the text (16 + 24 + 12px gap), as iOS insets it; important, since that hairline comes
 * from unlayered CSS in styles.css that a plain utility cannot beat.
 */
const GLYPH_ROW = "row bg-size-[calc(100%-52px)_1px]!";

/** A topic's glyph at the head of a row, in the topic's hue. Decorative: the label names the row. */
function Glyph({ topic }: { topic: (typeof TOPICS)[number] }) {
  return <topic.Icon className={`size-6 shrink-0 ${topic.hue.glyph}`} />;
}

type Why = Pick<ComponentProps<typeof WhySheet>, "reasons" | "topics">;

/** Every explanation card the app ships, by topic, readable offline. */
function Library() {
  const { chuDe } = Route.useSearch();
  const topic = TOPICS.find((t) => t.key === chuDe);
  const [why, setWhy] = useState<Why | null>(null);
  return (
    <TabPage
      title={topic ? t(topic.label) : t("Thư viện kiến thức")}
      subtitle={topic ? undefined : t("Cách Forge chọn bài, chỉnh tạ và đặt chỉ tiêu ăn")}
      back
    >
      {topic ? (
        <TopicCards topic={topic} onOpen={setWhy} />
      ) : (
        <>
          <Featured onOpen={setWhy} />
          <Section id="thu-vien-chu-de" title={t("Chủ đề")}>
            <ul aria-label={t("Chủ đề")} className="rows">
              {TOPICS.map((topic) => {
                const count =
                  RULE_CARDS.filter((c) => topicOfRule(c.ruleId) === topic).length +
                  TOPIC_CARDS.filter((c) => topicOfReading(c.topicId) === topic).length;
                return (
                  <li key={topic.key}>
                    <Link to="/thu-vien" search={{ chuDe: topic.key }} className={GLYPH_ROW}>
                      <Glyph topic={topic} />
                      <span className="min-w-0 flex-1">
                        <span className="block">{t(topic.label)}</span>
                        <span className="block t-sub text-text-2">{t(topic.teaser)}</span>
                      </span>
                      <span className="shrink-0 t-body text-text-2 num">
                        {t("{n} thẻ", { n: count })}
                      </span>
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

/**
 * Today's reading card, as Fitness features one: a card under its own header, its topic's glyph on
 * a soft tile of the topic's hue beside the topic's name, the title larger, the card's first
 * sentence, and a chevron disc. One button opening the card; its title is the button's description.
 */
function Featured({ onOpen }: { onOpen: (why: Why) => void }) {
  const card = cardOfTheDay();
  if (!card) return null;
  const topic = topicOfReading(card.topicId) ?? TOPICS[0];
  if (!topic) return null;
  const body = inLang(card.bodyVi, card.bodyEn);
  // The first sentence; the whole text when it has only one. Clamped to two lines below.
  const lead = body.slice(0, body.indexOf(". ") + 1) || body;
  return (
    <Section id="thu-vien-hom-nay" title={t("Bài đọc hôm nay")}>
      <div className="mx-[var(--margin)]">
        <button
          type="button"
          aria-label={t("Đọc tiếp")}
          aria-describedby="thu-vien-bai-doc"
          className="press-dim block w-full rounded-3xl bg-card p-4 text-left"
          onClick={() => onOpen({ reasons: [], topics: [card.topicId] })}
        >
          <span className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${topic.hue.tile} ${topic.hue.glyph}`}
            >
              <topic.Icon className="size-7" />
            </span>
            <span className="min-w-0 flex-1 t-sub text-text-2">{t(topic.label)}</span>
            <ChevronCircle />
          </span>
          <span id="thu-vien-bai-doc" className="mt-3 block t-title3 text-text">
            {inLang(card.titleVi, card.titleEn)}
          </span>
          <span className="mt-1 line-clamp-2 t-sub text-text-2">{lead}</span>
        </button>
      </div>
    </Section>
  );
}

/** One topic: Forge's own rules, then the reading cards, as iOS lists led by the topic's glyph. */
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
              <button
                type="button"
                className={`${GLYPH_ROW} min-h-11`}
                onClick={() => onOpen(r.why)}
              >
                <Glyph topic={topic} />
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
        t("Cách Forge làm"),
        rules.map((c) => ({
          key: c.ruleId,
          title: inLang(c.titleVi, c.titleEn),
          why: { reasons: [{ ruleId: c.ruleId }] },
        })),
      )}
      {list(
        "thu-vien-doc-them",
        t("Đọc thêm"),
        reading.map((c) => ({
          key: c.topicId,
          title: inLang(c.titleVi, c.titleEn),
          why: { reasons: [], topics: [c.topicId] },
        })),
      )}
    </>
  );
}
