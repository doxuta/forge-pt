import { MUSCLE_VI, SITE_SHORT_VI } from "@forge/content";
import type {
  BodyAction,
  BodyAnalysis,
  BodyFinding,
  EvidenceRef,
  FindingArea,
  FocusView,
  GainReading,
  LagSignal,
  Muscle,
  ProgressView,
  Reason,
} from "@forge/engine";
import { addDays, FOCUS, weekStartLocal } from "@forge/engine";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { FocusSheet, muscleName } from "../components/FocusSheet.tsx";
import {
  CheckIcon,
  ChevronRightIcon,
  EyeIcon,
  EyeOffIcon,
  QuestionIcon,
  RulerIcon,
  XIcon,
} from "../components/icons.tsx";
import { HowButton, Reading, type ReadingDetail, ReadingSheet } from "../components/Reading.tsx";
import { SleepSheet } from "../components/SleepSheet.tsx";
import { TabPage } from "../components/TabPage.tsx";
import {
  ActionRow,
  EmptyState,
  GlassButton,
  LinkRow,
  MoreRow,
  Panel,
  Section,
} from "../components/ui.tsx";
import { WhySheet } from "../components/WhySheet.tsx";
import { analysisQueryOptions, type BodyAnalysisView, saveFocus } from "../data/analysis.ts";
import { ApiError, failureText } from "../lib/api.ts";
import { shown, useHiddenNumbers, whyReasons, withoutNumbers } from "../lib/hideNumbers.ts";
import { inLang, locale, t } from "../lib/i18n.ts";
import { formatSigned, numberVi } from "../lib/numbers.ts";
import { profileQueryOptions } from "../lib/onboarding.ts";
import { useOnline } from "../lib/online.ts";
import { dayShort } from "../lib/today.ts";

export const Route = createFileRoute("/_app/phan-tich")({ component: AnalysisPage });

/** A card of a section, as on Tiến độ: the card colour, 24px corners, 16px padding. */
const CARD = "mx-[var(--margin)] rounded-3xl bg-card p-4";

const CONFIDENCE: Record<BodyFinding["confidence"], string> = {
  high: "chắc",
  medium: "khá chắc",
  low: "có thể",
};

/** The server's Vietnamese/English pair in the current language, its figures dropped under Ẩn số. */
const say = (text: { vi: string; en: string }, hidden: boolean) => {
  const line = inLang(text.vi, text.en);
  return hidden ? withoutNumbers(line) : line;
};

/** The cards behind some findings, one per rule, for a section's learn-more row. */
const reasonsOf = (findings: BodyFinding[]): Reason[] => [
  ...new Map(findings.map((f) => [f.reason.ruleId, f.reason])).values(),
];

/**
 * Phân tích cơ thể (addendum §12): every body source read together: the summary, the priority
 * muscles, the frame and ceilings, muscle and fat, balance, the change between scans, why muscle is
 * not coming yet and what to measure next.
 */
function AnalysisPage() {
  const online = useOnline();
  const [hidden, toggleHidden] = useHiddenNumbers();
  const { data, isError, error } = useQuery(analysisQueryOptions);
  return (
    <TabPage
      title={t("Phân tích cơ thể")}
      back
      actions={
        <GlassButton aria-label={hidden ? t("Hiện số") : t("Ẩn số")} onClick={toggleHidden}>
          {hidden ? <EyeIcon /> : <EyeOffIcon />}
        </GlassButton>
      }
    >
      {data ? (
        <Analysis view={data} hidden={hidden} />
      ) : !online || (isError && !(error instanceof ApiError)) ? (
        <Panel>{t("Cần mạng để xem phân tích cơ thể.")}</Panel>
      ) : isError ? (
        <Panel>{failureText(error, t("Không tải được phân tích cơ thể."))}</Panel>
      ) : (
        <Panel role="status">{t("Đang tải…")}</Panel>
      )}
    </TabPage>
  );
}

function Analysis({ view, hidden }: { view: BodyAnalysisView; hidden: boolean }) {
  const { analysis: a } = view;
  const [why, setWhy] = useState<Reason[] | null>(null);
  // The full text behind a short reading ("Xem cách tính"): one sheet for the whole screen, outside
  // every card.
  const [detail, setDetail] = useState<{ label: string; details: ReadingDetail[] } | null>(null);
  const more = (d: ReadingDetail) => setDetail({ label: d.title, details: [d] });
  const of = (...areas: FindingArea[]) => a.findings.filter((f) => areas.includes(f.area));
  const potentialSites = new Set(a.potential.map((p) => `potential.${p.site}`));
  const frame = of("frame");
  const ceiling = of("potential");
  const mass = of("mass");
  const balance = of("balance");
  const change = of("change");
  const gain = of("gain");
  // The way to the rules behind a card, as that card's quiet last row.
  const learn = (findings: BodyFinding[], label: string) =>
    findings.length > 0 && (
      <MoreRow padded onClick={() => setWhy(reasonsOf(findings))}>
        {t(label)}
      </MoreRow>
    );
  return (
    <>
      <Summary a={a} focus={view.focus} />
      <Priorities focus={view.focus} hidden={hidden} onWhy={setWhy} />
      {(frame.length > 0 || ceiling.length > 0) && (
        <Section id="phan-tich-khung" title={t("Khung xương và mức tối đa")}>
          <div className={CARD}>
            <div className="space-y-4">
              <Findings findings={frame} hidden={hidden} onMore={more} />
              <Ceilings
                potential={a.potential}
                findings={ceiling.filter((f) => potentialSites.has(f.id))}
                hidden={hidden}
                onMore={(details) =>
                  setDetail({ label: t("Mức tối đa theo khung xương"), details })
                }
              />
              <Findings
                findings={ceiling.filter((f) => !potentialSites.has(f.id))}
                hidden={hidden}
                onMore={more}
              />
            </div>
            {learn([...frame, ...ceiling], "Tìm hiểu thêm về khung xương và mức tối đa")}
          </div>
        </Section>
      )}
      {a.mass && (
        <Section id="phan-tich-co-mo" title={t("Lượng cơ và mỡ")}>
          <div className={CARD}>
            <div className="space-y-4">
              <FfmiBand pctile={a.mass.ffmiPctile} hidden={hidden} />
              <Findings findings={mass} hidden={hidden} onMore={more} />
            </div>
            {learn(mass, "Tìm hiểu thêm về lượng cơ")}
          </div>
        </Section>
      )}
      {balance.length > 0 && (
        <Section id="phan-tich-can-doi" title={t("Cân đối")}>
          <div className={CARD}>
            <Findings findings={balance} hidden={hidden} onMore={more} />
            {learn(balance, "Cách Forge tìm nhóm cơ đang kém")}
          </div>
        </Section>
      )}
      {a.change && (
        <Section id="phan-tich-thay-doi" title={t("Thay đổi giữa hai lần InBody")}>
          <div className={CARD}>
            <div className="space-y-4">
              <Findings findings={change} hidden={hidden} onMore={more} />
              <ChangeTable change={a.change} hidden={hidden} />
            </div>
            {learn(change, "Cách Forge so hai lần đo InBody")}
          </div>
        </Section>
      )}
      <Gain a={a} findings={gain} hidden={hidden} onWhy={setWhy} onMore={more} />
      <Missing items={a.missing} />
      {why && (
        <WhySheet reasons={whyReasons(why, hidden)} topics={[]} onClose={() => setWhy(null)} />
      )}
      {detail && (
        <ReadingSheet
          label={detail.label}
          details={detail.details}
          onClose={() => setDetail(null)}
        />
      )}
    </>
  );
}

/** Block 1: the headline (never a digit), the priorities applied, and Forge's suggestions. */
function Summary({ a, focus }: { a: BodyAnalysis; focus: FocusView }) {
  const list = (ms: Muscle[]) => {
    const s = ms.map((m) => t(MUSCLE_VI[m])).join(", ");
    return s.charAt(0).toLocaleUpperCase() + s.slice(1);
  };
  const applied = focus.muscles.map((m) => m.muscle);
  const suggested = focus.candidates.map((c) => c.muscle);
  const waiting = focus.pending
    .filter((p) => p.needs.includes("ankle") && !applied.includes(p.muscle))
    .map((p) => p.muscle);
  const [run, sheet] = useBodyAction();
  const first = a.missing[0];
  // The whole line as the sentence (its reason speaks of "it"), its first part as the action.
  const line = first ? inLang(first.text.vi, first.text.en) : "";
  const [what] = whatAndWhy(line);
  return (
    <Section id="phan-tich-tom-tat" title={t("Tóm tắt")}>
      <div className={CARD}>
        <p className="t-title3">{inLang(a.headline.vi, a.headline.en)}</p>
        <ul className="mt-3 flex flex-wrap gap-2" aria-label={t("Nhóm ưu tiên")}>
          {applied.length > 0 ? (
            applied.map((m) => (
              <li key={m} className="rounded-full bg-fill-2 px-3 py-1 t-sub font-semibold">
                {muscleName(m)}
              </li>
            ))
          ) : (
            <li className="rounded-full bg-fill-2 px-3 py-1 t-sub text-text-2">
              {t("Chưa có nhóm ưu tiên")}
            </li>
          )}
        </ul>
        {suggested.length > 0 && (
          <p className="mt-3 t-sub text-text-2">
            {t("Forge gợi ý: {muscles}.", { muscles: list(suggested) })}
          </p>
        )}
        {waiting.length > 0 && (
          <p className="mt-1 t-sub text-text-2">
            {t("Chờ đo cổ chân: {muscles}.", { muscles: list(waiting) })}
          </p>
        )}
        {/* Too little to read anything (no frame, no scan): the first thing to measure, as the
            card's one action, instead of a headline that only says what is missing. */}
        {first && !a.frame && !a.mass && (
          <div className="mt-4 border-t border-separator pt-4">
            <EmptyState
              Icon={RulerIcon}
              tone="weight"
              action={{ label: what, onClick: () => run(first.action) }}
            >
              {line}
            </EmptyState>
          </div>
        )}
      </div>
      {sheet}
    </Section>
  );
}

/**
 * Runs a to-do's action, the way straight to what it asks for; the sleep sheet opens in place
 * (render `sheet` outside the card).
 */
function useBodyAction(): [run: (action: BodyAction) => void, sheet: ReactNode] {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [sleeping, setSleeping] = useState(false);
  const run = (action: BodyAction) => {
    if (action.kind === "measure")
      void navigate({ to: "/so-do", search: { vong: action.sites[0] } });
    else if (action.kind === "rescan") void navigate({ to: "/inbody", search: { them: 1 } });
    else if (action.kind === "weighIn") void navigate({ to: "/", search: { ghi: "can-nang" } });
    else if (action.kind === "logSleep") setSleeping(true);
    // The meal sheet belongs to Hôm nay.
    else void navigate({ to: "/", search: { ghi: "an" } });
  };
  // The last logged night from Tiến độ's cached data, as LogMenu starts its picker.
  const last = queryClient.getQueryData<ProgressView>(["progress"])?.sleep[0] ?? null;
  return [run, sleeping && <SleepSheet last={last} onClose={() => setSleeping(false)} />];
}

const SOURCE_WORD: Record<LagSignal["source"], string> = { tape: "Thước dây", inbody: "InBody" };

/**
 * Block 2: the muscles that get extra sets this week, where they come from, their sets, the
 * evidence for each and what the time left out; the sheet to choose them.
 */
function Priorities({
  focus,
  hidden,
  onWhy,
}: {
  focus: FocusView;
  hidden: boolean;
  onWhy: (r: Reason[]) => void;
}) {
  const queryClient = useQueryClient();
  const [choosing, setChoosing] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const owned = focus.muscles.map((m) => m.muscle);
  // Dropping the last pick hands the choice back to Forge, never turns priorities off.
  const drop = async (m: Muscle) => {
    const rest = owned.filter((x) => x !== m);
    setBusy(true);
    setError(null);
    try {
      await saveFocus(queryClient, rest.length > 0 ? rest : null);
      setSaved(
        rest.length > 0
          ? "Đã lưu. Áp dụng từ buổi tới."
          : "Đã lưu. Từ buổi tới, Forge tự chọn nhóm ưu tiên.",
      );
    } catch (err) {
      setError(failureText(err, t("Không lưu được.")));
    }
    setBusy(false);
  };
  // Muscles with enough evidence that Forge's next Monday takes them in (their data is this week's).
  const coming = focus.candidates
    .filter((c) => c.points >= FOCUS.enterPoints && !focus.excluded.includes(c.muscle))
    .map((c) => t(MUSCLE_VI[c.muscle]));
  const nextMonday = dayShort(addDays(weekStartLocal(new Date()), 7));
  const [title, body] =
    focus.muscles.length > 0
      ? [
          "Đang ưu tiên",
          t(
            "Các nhóm này được thêm hiệp vào phần thời gian còn trống của buổi; các nhóm khác giữ nguyên.",
          ),
        ]
      : focus.mode === "off"
        ? [
            "Đã tắt ưu tiên",
            t("Forge không thêm hiệp cho nhóm nào. Bạn có thể chọn lại bất cứ lúc nào."),
          ]
        : focus.mode === "auto" && coming.length > 0
          ? [
              "Forge sắp thêm nhóm ưu tiên",
              t(
                "Số đo mới cho thấy {muscles} đang kém. Forge ưu tiên từ thứ Hai {day}; bạn cũng có thể tự chọn ngay.",
                { muscles: coming.join(", "), day: nextMonday },
              ),
            ]
          : focus.mode === "auto"
            ? [
                "Forge chưa tự chọn nhóm ưu tiên",
                t(
                  "Chưa có nhóm cơ nào được hai nguồn số đo cùng cho thấy là kém, nên Forge chưa tự thêm hiệp. Gợi ý theo số đo hiện có ở bên dưới; bạn có thể tự chọn ngay.",
                ),
              ]
            : ["Chưa xếp được nhóm ưu tiên", t("Nhóm ưu tiên được xếp khi bạn đã có giáo án.")];
  const reasons: Reason[] = [
    { ruleId: "focus.choose" },
    { ruleId: "focus.extra" },
    ...(focus.muscles.some((m) => m.unmet > 0 && !focus.excluded.includes(m.muscle))
      ? [{ ruleId: "focus.no_time" } as Reason]
      : []),
    ...(focus.muscles.some((m) => focus.excluded.includes(m.muscle))
      ? [{ ruleId: "equipment.missing" } as Reason]
      : []),
  ];
  return (
    <Section id="phan-tich-uu-tien" title={t("Ưu tiên")}>
      <div className={CARD}>
        <div className="space-y-4">
          <div>
            <p className="t-body font-semibold">{t(title)}</p>
            <p className="mt-1 t-sub text-text-2">{body}</p>
          </div>
          {focus.muscles.length > 0 && (
            <ul className="space-y-4 border-t border-separator pt-3">
              {focus.muscles.map((m) => (
                <PriorityRow
                  key={m.muscle}
                  m={m}
                  hidden={hidden}
                  noExercise={focus.excluded.includes(m.muscle)}
                  busy={busy}
                  onDrop={() => void drop(m.muscle)}
                />
              ))}
            </ul>
          )}
        </div>
        <MoreRow padded onClick={() => onWhy(reasons)}>
          {t("Cách Forge chọn nhóm ưu tiên")}
        </MoreRow>
      </div>
      <ActionRow className="mt-3" onClick={() => setChoosing(true)}>
        {t("Chọn nhóm ưu tiên")}
      </ActionRow>
      {saved && (
        <p role="status" className="mt-2 px-[calc(var(--margin)+16px)] t-sub text-text-2">
          {t(saved)}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 px-[calc(var(--margin)+16px)] t-sub">
          {error}
        </p>
      )}
      {choosing && (
        <FocusSheet
          focus={focus}
          onClose={() => setChoosing(false)}
          onSaved={() => {
            setChoosing(false);
            setSaved("Đã lưu. Áp dụng từ buổi tới.");
          }}
        />
      )}
    </Section>
  );
}

/**
 * One priority: its source and date, its weekly sets, the evidence and how sure it is, what the
 * time or the equipment left out. Under Ẩn số the sentences with set counts go (addendum §12).
 */
function PriorityRow({
  m,
  hidden,
  noExercise,
  busy,
  onDrop,
}: {
  m: FocusView["muscles"][number];
  hidden: boolean;
  noExercise: boolean;
  busy: boolean;
  onDrop: () => void;
}) {
  const name = muscleName(m.muscle);
  const counts = (line: string) => (hidden ? withoutNumbers(line) : line);
  const evidence = m.signals
    .map((s) => `${t(SOURCE_WORD[s.source])}: ${t(CONFIDENCE[s.confidence])}`)
    .join(" · ");
  const sets = counts(
    t("Hiệp mỗi tuần: {base}, mục tiêu {target}, tuần này {planned}.", {
      base: numberVi(m.base),
      target: numberVi(m.target),
      planned: numberVi(m.planned),
    }),
  );
  const ramp = m.dose === 2 && counts(t("Tuần này chỉ thêm khoảng 2 hiệp để cơ quen dần."));
  return (
    <li>
      <p className="flex items-baseline justify-between gap-3">
        <span className="t-body font-semibold">{name}</span>
        <span className="t-foot text-text-2">
          {t(m.source === "owner" ? "Bạn chọn, từ {day}" : "Forge chọn, từ {day}", {
            day: dayShort(m.since),
          })}
        </span>
      </p>
      {sets && <p className="num mt-1 t-sub">{sets}</p>}
      {ramp && <p className="t-foot text-text-2">{ramp}</p>}
      <p className="t-foot text-text-2">
        {evidence
          ? t("Bằng chứng: {evidence}.", { evidence })
          : t("Chưa có số đo nào cho thấy nhóm này kém.")}
      </p>
      {noExercise ? (
        <p className="t-sub">
          {t("Không có bài cho nhóm này với dụng cụ của bạn, nên Forge chưa thêm được hiệp.")}
        </p>
      ) : (
        m.unmet > 0 && (
          <p className="t-sub">
            {hidden
              ? t("Chưa đủ hiệp vì không đủ thời gian.")
              : t("Thiếu {n} hiệp vì không đủ thời gian.", { n: m.unmet })}
          </p>
        )
      )}
      {m.caughtUp && (
        <div className="mt-2 rounded-lg bg-fill-2 p-3">
          <p className="t-sub font-semibold">{t("Số đo mới không còn thấy nhóm này kém")}</p>
          <p className="mt-1 t-sub text-text-2">
            {t(
              "Bạn đã chọn ưu tiên {muscle}, nhưng số đo mới cho thấy nhóm này đã bắt kịp. Bạn có muốn bỏ khỏi ưu tiên không?",
              { muscle: t(MUSCLE_VI[m.muscle]) },
            )}
          </p>
          <button
            type="button"
            className="press-dim mt-1 min-h-11 t-sub font-semibold text-ink"
            disabled={busy}
            onClick={onDrop}
          >
            {t("Bỏ {muscle} khỏi ưu tiên", { muscle: t(MUSCLE_VI[m.muscle]) })}
          </button>
        </div>
      )}
    </li>
  );
}

/**
 * Findings, short: a glyph per tone, the title, how sure, and the first sentence; the rest of each
 * (its figures, how they were worked out) opens from its "Xem cách tính".
 */
function Findings({
  findings,
  hidden,
  onMore,
}: {
  findings: BodyFinding[];
  hidden: boolean;
  onMore: (d: ReadingDetail) => void;
}) {
  if (findings.length === 0) return null;
  return (
    <ul className="space-y-3">
      {findings.map((f) => (
        <FindingRow key={f.id} f={f} hidden={hidden} onMore={onMore} />
      ))}
    </ul>
  );
}

function FindingRow({
  f,
  hidden,
  onMore,
  children,
}: {
  f: BodyFinding;
  hidden: boolean;
  onMore: (d: ReadingDetail) => void;
  children?: ReactNode;
}) {
  return (
    <Reading
      tone={f.tone}
      title={inLang(f.title.vi, f.title.en)}
      note={t(CONFIDENCE[f.confidence])}
      body={say(f.body, hidden)}
      onMore={onMore}
    >
      {children}
    </Reading>
  );
}

type Potential = BodyAnalysis["potential"][number];
const pctText = (pct: number | [number, number]) =>
  typeof pct === "number" ? `${numberVi(pct)}%` : `${numberVi(pct[0])}–${numberVi(pct[1])}%`;

/**
 * Every site against its ceiling as one table: the site and its girth, the share reached, and a
 * bar with the 90 and 95 % marks, said once under the rows. The sentences behind each row (five
 * times the same template for a full set of girths) open together from "Xem cách tính".
 */
function Ceilings({
  potential,
  findings,
  hidden,
  onMore,
}: {
  potential: Potential[];
  findings: BodyFinding[];
  hidden: boolean;
  onMore: (details: ReadingDetail[]) => void;
}) {
  if (potential.length === 0) return null;
  const details = findings.map((f) => ({
    title: inLang(f.title.vi, f.title.en),
    note: t(CONFIDENCE[f.confidence]),
    body: say(f.body, hidden),
  }));
  return (
    <div>
      <ul className="space-y-3">
        {potential.map((p) => (
          <Ceiling key={p.site} p={p} hidden={hidden} />
        ))}
      </ul>
      {potential.some((p) => p.pct !== null) && (
        <p className="mt-2 t-foot text-text-2">{t("Vạch: 90% và 95% mức tối đa.")}</p>
      )}
      {details.length > 0 && (
        <HowButton name={t("Mức tối đa theo khung xương")} onClick={() => onMore(details)} />
      )}
    </div>
  );
}

/**
 * One site against its ceiling: a bar from 0 to 100 % with ticks at 90 and 95 % (the model and
 * lifetime marks), the range faded when the ankle is estimated. Ẩn số keeps the ticks only.
 */
function Ceiling({ p, hidden }: { p: Potential; hidden: boolean }) {
  const name = t(SITE_SHORT_VI[p.site]);
  if (p.pct === null)
    return (
      <li className="t-sub text-text-2">
        {t("{site}: chưa đo", { site: name })}
        {p.estimated && ` · ${t("cần cổ chân để tính mức tối đa")}`}
      </li>
    );
  const [low, high] = typeof p.pct === "number" ? [p.pct, p.pct] : p.pct;
  const clamp = (x: number) => Math.min(Math.max(x, 0), 100);
  const text = pctText(p.pct);
  const flags = [
    p.estimated && t("ước tính: chưa đo cổ chân"),
    p.fatInflated === "high" && t("đang tính cả mỡ"),
    p.fatInflated === "unknown" && t("có thể tính cả mỡ"),
  ].filter(Boolean);
  return (
    <li>
      <p className="flex items-baseline justify-between gap-3 t-sub">
        <span>
          <span className="font-semibold">{name}</span>
          {p.nowCm !== null && (
            <span className="num text-text-2">{` · ${shown(numberVi(p.nowCm), hidden)} cm`}</span>
          )}
        </span>
        <span className="num shrink-0 font-semibold text-body-text">{shown(text, hidden)}</span>
      </p>
      {/* biome-ignore lint/a11y/useSemanticElements: a native <meter> cannot draw the 90 and 95 % marks or the faded range inside it. */}
      <div
        role="meter"
        aria-label={t("{site} so với mức tối đa", { site: name })}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={hidden ? undefined : Math.round((low + high) / 2)}
        aria-valuetext={hidden ? t("Đã ẩn số") : text}
        className="relative mt-2 h-2 rounded-full bg-fill"
      >
        {!hidden && (
          <>
            <div
              data-fill
              className="absolute inset-y-0 left-0 rounded-full bg-body"
              style={{ width: `${clamp(low)}%` }}
            />
            {high > low && (
              <div
                data-range
                className="absolute inset-y-0 rounded-full bg-body/35"
                style={{ left: `${clamp(low)}%`, width: `${clamp(high) - clamp(low)}%` }}
              />
            )}
          </>
        )}
        {[90, 95].map((x) => (
          <div
            key={x}
            data-tick={x}
            className="absolute -inset-y-1 w-0.5 rounded-full bg-text-2"
            style={{ left: `${x}%` }}
          />
        ))}
      </div>
      {flags.length > 0 && <p className="mt-1 t-foot text-text-2">{flags.join(" · ")}</p>}
    </li>
  );
}

/** Where the lean-mass index sits among people of the same sex and age (P5 to P95). */
function FfmiBand({
  pctile,
  hidden,
}: {
  pctile: NonNullable<BodyAnalysis["mass"]>["ffmiPctile"];
  hidden: boolean;
}) {
  if (pctile === null) return null;
  const at = pctile === "<5" ? 5 : pctile === ">95" ? 95 : pctile;
  // P5..P95 spread over the whole bar.
  const left = ((Math.min(Math.max(at, 5), 95) - 5) / 90) * 100;
  const text =
    pctile === "<5"
      ? t("thấp hơn 95% người cùng tuổi")
      : pctile === ">95"
        ? t("nhóm 5% cao nhất")
        : t("cao hơn khoảng {pct}% người cùng tuổi", { pct: numberVi(Math.round(pctile)) });
  return (
    <div>
      <p className="t-sub font-semibold">{t("Chỉ số khối nạc (FFMI)")}</p>
      {/* biome-ignore lint/a11y/useSemanticElements: a native <meter> cannot draw the quartile marks and the dot inside it. */}
      <div
        role="meter"
        aria-label={t("Chỉ số khối nạc so với người cùng tuổi")}
        aria-valuemin={5}
        aria-valuemax={95}
        aria-valuenow={hidden ? undefined : Math.round(at)}
        aria-valuetext={hidden ? t("Đã ẩn số") : text}
        className="relative mt-2 h-2 rounded-full bg-fill"
      >
        {[25, 50, 75].map((x) => (
          <div
            key={x}
            className="absolute -inset-y-1 w-0.5 rounded-full bg-text-3"
            style={{ left: `${((x - 5) / 90) * 100}%` }}
          />
        ))}
        {!hidden && (
          <div
            data-marker
            className="absolute -top-1 size-4 -translate-x-1/2 rounded-full border-2 border-card bg-body"
            style={{ left: `${left}%` }}
          />
        )}
      </div>
      <p className="mt-2 flex justify-between t-foot text-text-2">
        <span>{t("Thấp")}</span>
        <span>{t("Giữa")}</span>
        <span>{t("Cao")}</span>
      </p>
    </div>
  );
}

const METRIC: Record<
  NonNullable<BodyAnalysis["change"]>["metrics"][number]["key"],
  [string, string]
> = {
  smm: ["Cơ xương", "kg"],
  ffm: ["Khối nạc", "kg"],
  fm: ["Mỡ cơ thể", "kg"],
  pbf: ["Tỉ lệ mỡ", "điểm"],
  weight: ["Cân nặng", "kg"],
};
const LEVEL = {
  beyond: "vượt sai số máy",
  possible: "có thể",
  none: "trong sai số máy",
} as const;

/** Block 6: each metric's change with how far it stands from the scale's error, then the energy. */
function ChangeTable({
  change,
  hidden,
}: {
  change: NonNullable<BodyAnalysis["change"]>;
  hidden: boolean;
}) {
  return (
    <div>
      <table className="w-full">
        <thead className="t-foot text-text-2">
          <tr>
            <th scope="col" className="pb-1 text-left font-normal">
              {t("Chỉ số")}
            </th>
            <th scope="col" className="pb-1 text-right font-normal">
              {t("Thay đổi")}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-separator">
          {change.metrics.map((m) => {
            const [label, unit] = METRIC[m.key];
            return (
              <tr key={m.key}>
                <th scope="row" className="py-2 text-left align-top t-sub font-semibold">
                  {t(label)}
                </th>
                <td className="num py-2 text-right align-top">
                  <span className="block t-sub font-semibold text-body-text">
                    {`${shown(formatSigned(m.delta), hidden)} ${t(unit)}`}
                  </span>
                  {m.key !== "weight" && (
                    <span className="block t-foot text-text-2">{t(LEVEL[m.level])}</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {change.energyKcalPerDay !== null && (
        <p className="mt-3 t-sub text-text-2">
          {t("Năng lượng tích trữ: khoảng {kcal} kcal/ngày.", {
            kcal: shown(formatSigned(Math.round(change.energyKcalPerDay)), hidden),
          })}
        </p>
      )}
    </div>
  );
}

const FINE = new Intl.NumberFormat(locale(), { maximumFractionDigits: 2 });
const CHECKS: Array<[keyof GainReading["checklist"], string]> = [
  ["weight", "Cân tăng đúng nhịp"],
  ["protein", "Đạm đủ"],
  ["sleep", "Ngủ từ 7 giờ"],
  ["sessions", "Tập đủ buổi"],
];
const CHECK_STATE = {
  ok: { Icon: CheckIcon, word: "đạt" },
  no: { Icon: XIcon, word: "chưa đạt" },
  unknown: { Icon: QuestionIcon, word: "chưa đủ số liệu" },
} as const;

/** Where the data behind a finding is kept, and the words of the way there (§12 block 7). */
const SOURCE: Record<EvidenceRef["kind"], { to: string; label: string }> = {
  scan: { to: "/inbody", label: "Xem phiếu InBody" },
  girth: { to: "/so-do", label: "Xem số đo" },
  weighIns: { to: "/tien-do", label: "Xem cân nặng ở Tiến độ" },
  food: { to: "/tien-do", label: "Xem nhật ký ăn ở Tiến độ" },
  sleep: { to: "/tien-do", label: "Xem giấc ngủ ở Tiến độ" },
  steps: { to: "/tien-do", label: "Xem bước chân ở Tiến độ" },
  week: { to: "/tien-do", label: "Xem số buổi tập ở Tiến độ" },
  lift: { to: "/tien-do", label: "Xem sức nâng ở Tiến độ" },
};

/**
 * Block 7: why muscle is not coming yet. The causes (at most 2) and the other gain lines, each
 * with a way to the data behind it, then the four conditions as chips. The chips never go through
 * withoutNumbers: "Ngủ từ 7 giờ" would vanish under Ẩn số. A goal other than gain has no weight
 * condition. The 0.5 %/week rate is only offered: the user changes it in Cài đặt.
 */
function Gain({
  a,
  findings,
  hidden,
  onWhy,
  onMore,
}: {
  a: BodyAnalysis;
  findings: BodyFinding[];
  hidden: boolean;
  onWhy: (r: Reason[]) => void;
  onMore: (d: ReadingDetail) => void;
}) {
  const navigate = useNavigate();
  const goal = useQuery(profileQueryOptions).data?.profile?.goal;
  const gaining = goal === undefined || goal === "gain";
  const checks = CHECKS.filter(([k]) => k !== "weight" || gaining);
  const rate = a.targets.rateAction;
  const go = (e: EvidenceRef) =>
    e.kind === "girth"
      ? void navigate({ to: "/so-do", search: { vong: e.site } })
      : void navigate({ to: SOURCE[e.kind].to });
  return (
    <Section id="phan-tich-vi-sao" title={t("Vì sao chưa lên cơ")}>
      <div className={CARD}>
        <div className="space-y-4">
          {findings.length > 0 && (
            <ul className="space-y-3">
              {findings.map((f) => {
                // One way per place, in the order the finding cites them.
                const ways = [
                  ...new Map(f.evidence.map((e) => [SOURCE[e.kind].label, e])).entries(),
                ];
                return (
                  <FindingRow key={f.id} f={f} hidden={hidden} onMore={onMore}>
                    {ways.length > 0 &&
                      ways.map(([label, e]) => (
                        // A way to another screen, not an action: the label colour and a chevron.
                        <button
                          key={label}
                          type="button"
                          className="press-dim flex min-h-11 items-center gap-0.5 t-sub font-semibold text-text"
                          onClick={() => go(e)}
                        >
                          {t(label)}
                          <ChevronRightIcon className="size-3.5 shrink-0 text-text-3" />
                        </button>
                      ))}
                  </FindingRow>
                );
              })}
            </ul>
          )}
          <div>
            <p className="t-sub font-semibold">{t("Điều kiện để tăng cơ")}</p>
            <ul className="mt-2 flex flex-wrap gap-2" aria-label={t("Điều kiện để tăng cơ")}>
              {checks.map(([k, label]) => {
                const { Icon, word } = CHECK_STATE[a.gain.checklist[k]];
                return (
                  <li
                    key={k}
                    className="flex items-center gap-1.5 rounded-full bg-fill-2 px-3 py-1 t-sub"
                  >
                    <Icon className="size-4 shrink-0 text-text-2" />
                    <span>{t(label)}</span>
                    <span className="sr-only">{`: ${t(word)}`}</span>
                  </li>
                );
              })}
            </ul>
          </div>
          {gaining && <GainTargets targets={a.targets} hidden={hidden} />}
        </div>
        <MoreRow padded onClick={() => onWhy([{ ruleId: "body.gain_cause" }])}>
          {t("Cách Forge tìm lý do chưa lên cơ")}
        </MoreRow>
      </div>
      {rate?.kind === "setRate" && (
        <LinkRow
          className="mt-3"
          onClick={() => void navigate({ to: "/cai-dat", hash: "muc-tieu" })}
        >
          {t("Đổi nhịp tăng cân sang {rate}%/tuần trong Cài đặt", {
            rate: numberVi(rate.ratePctPerWeek),
          })}
        </LinkRow>
      )}
    </Section>
  );
}

/** §5.8, §15 item 7: what a gain aims for, and what the faster rate would mean, in the user's kg. */
function GainTargets({
  targets: g,
  hidden,
}: {
  targets: BodyAnalysis["targets"];
  hidden: boolean;
}) {
  const fine = (n: number) => shown(FINE.format(n), hidden);
  const faster = g.rateAction?.kind === "setRate" ? g.rateAction : null;
  return (
    <div>
      <p className="t-sub font-semibold">{t("Mục tiêu")}</p>
      <ul className="mt-2 space-y-1 t-sub text-text-2">
        <li>{t("Calo: {kcal} kcal mỗi ngày.", { kcal: shown(numberVi(g.kcal), hidden) })}</li>
        {g.proteinMinG !== null && g.proteinAimG !== null && (
          <li>
            {t("Đạm: tối thiểu {min} g, nên nhắm {aim} g mỗi ngày.", {
              min: shown(numberVi(g.proteinMinG), hidden),
              aim: shown(numberVi(g.proteinAimG), hidden),
            })}
          </li>
        )}
        <li>
          {t("Ngủ: từ {hours} giờ, nằm khoảng {bed} tiếng.", {
            hours: numberVi(g.sleepMinutes / 60),
            bed: numberVi(g.bedHours),
          })}
        </li>
        {g.kgPerWeek !== null && g.kgPerMonth !== null && (
          <li>
            {t("Nhịp tăng cân: {rate}%/tuần, khoảng {week} kg/tuần ({month} kg/tháng).", {
              rate: fine(g.ratePctPerWeek),
              week: fine(g.kgPerWeek),
              month: fine(g.kgPerMonth),
            })}
          </li>
        )}
        {faster && (
          <li>
            {t("Nếu đổi sang {rate}%/tuần: khoảng {week} kg/tuần.", {
              rate: fine(faster.ratePctPerWeek),
              week: fine(faster.kgPerWeek),
            })}
            {g.smmPerKgGain !== null &&
              ` ${t("Mỗi kg cân tăng có khoảng {kg} kg là cơ xương.", { kg: fine(g.smmPerKgGain) })}`}
          </li>
        )}
      </ul>
    </div>
  );
}

/**
 * A to-do line from the server as a row's two parts: what to do (up to the first colon, semicolon
 * or full stop) and why, its first letter raised. A line with no such break is all "what".
 */
export function whatAndWhy(line: string): [what: string, why: string] {
  const cut = /^(.+?)[:;.]\s+(.+)$/su.exec(line);
  if (!cut) return [line, ""];
  const [, what = line, why = ""] = cut;
  return [what, why.charAt(0).toLocaleUpperCase() + why.slice(1)];
}

/**
 * Block 8: what to measure or log next, each one a way straight to it: the thing to do in the
 * label colour, why under it in the secondary one (whole orange paragraphs read as nothing to do).
 */
function Missing({ items }: { items: BodyAnalysis["missing"] }) {
  const [run, sheet] = useBodyAction();
  if (items.length === 0) return null;
  return (
    <Section id="phan-tich-can-do" title={t("Cần đo, ghi thêm")}>
      {/* Not body numbers: what to do and when, so Ẩn số leaves these whole. */}
      <div className="rows">
        {items.map((m) => {
          const [what, why] = whatAndWhy(inLang(m.text.vi, m.text.en));
          return (
            <div key={m.id}>
              <button type="button" className="row min-h-11" onClick={() => run(m.action)}>
                <span className="min-w-0 flex-1">
                  <span className="block t-body text-text">{what}</span>
                  {why && <span className="block t-sub text-text-2">{why}</span>}
                </span>
                <ChevronRightIcon className="size-4 shrink-0 text-text-3" />
              </button>
            </div>
          );
        })}
      </div>
      {sheet}
    </Section>
  );
}
