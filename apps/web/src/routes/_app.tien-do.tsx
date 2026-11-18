import {
  dueText,
  exerciseById,
  girthChange,
  girthDetail,
  imagesFor,
  type Say,
  SITE_HOW_VI,
  SITE_SHORT_VI,
  SITE_VI,
} from "@forge/content";
import {
  addDays,
  type BmiBand,
  bmi,
  type CheckMark,
  daysBetween,
  E1RM_GAIN_PCT_4W,
  type FoodDay,
  type GirthReading,
  INTAKE_MIN_DAYS,
  intakeMark,
  localDate,
  PROTEIN_OK,
  type ProgressLift,
  type ProgressView,
  type Reason,
  SLEEP_MIN_NIGHTS,
  STEPS_DROP,
  type WeekCheck,
} from "@forge/engine";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  DumbbellIcon,
  EyeIcon,
  EyeOffIcon,
  FlameIcon,
  InfoIcon,
  MealIcon,
  MoonIcon,
  RulerIcon,
  ScaleIcon,
  ShoeIcon,
} from "../components/icons.tsx";
import { axisTicks, dayTicks, LineChart, PLOT_WIDTH, TwoPoints } from "../components/LineChart.tsx";
import { ModalSheet, SheetTitle } from "../components/ModalSheet.tsx";
import { savedLine } from "../components/NextSessionCard.tsx";
import { hoursVi } from "../components/SleepSheet.tsx";
import { TabPage } from "../components/TabPage.tsx";
import { NO_KCAL_TARGET_SHORT } from "../components/TargetCard.tsx";
import {
  ActionRow,
  EmptyState,
  GlassButton,
  LinkRow,
  MoreRow,
  Panel,
  Section,
} from "../components/ui.tsx";
import { WeekSummary } from "../components/WeekSummary.tsx";
import { averageNote, rateWords } from "../components/WeightCard.tsx";
import { WhySheet } from "../components/WhySheet.tsx";
import { YearGrid } from "../components/YearGrid.tsx";
import { analysisQueryOptions } from "../data/analysis.ts";
import { type BodyView, bodyQueryOptions } from "../data/body.ts";
import { inbodyQueryOptions } from "../data/inbody.ts";
import { flushOutbox } from "../data/outbox.ts";
import { ApiError, api, failureText } from "../lib/api.ts";
import { shown, useHiddenNumbers } from "../lib/hideNumbers.ts";
import { exName, inLang, locale, t } from "../lib/i18n.ts";
import { numberVi } from "../lib/numbers.ts";
import { useOnline } from "../lib/online.ts";
import { readCopy, saveCopy } from "../lib/savedCopy.ts";
import { dayShort } from "../lib/today.ts";

/** Tiến độ as shown: `savedAt` (ms) is set on the copy saved on this device, never on a fresh one. */
type SavedView = ProgressView & { savedAt?: number };
const SAVED = "progress";

/**
 * GET /api/progress, kept on this device: offline, on a timeout or a 5xx the last good answer
 * stands in (with its savedAt); a 4xx is final. networkMode, retry and refetchOnReconnect as in
 * foodTodayQueryOptions, so the copy shows while the browser reports offline.
 */
export const progressQueryOptions = queryOptions({
  queryKey: ["progress"],
  queryFn: async (): Promise<SavedView> => {
    // Push a just-finished session first, so its strength estimate and the next target count it.
    await flushOutbox().catch(() => {});
    try {
      const view = await api<ProgressView>("/api/progress");
      saveCopy(SAVED, { ...view, savedAt: Date.now() });
      return view;
    } catch (err) {
      const saved = err instanceof ApiError && err.status < 500 ? null : readCopy<SavedView>(SAVED);
      if (saved) return saved;
      throw err;
    }
  },
  networkMode: "always",
  retry: false,
  refetchOnReconnect: true,
});

export const Route = createFileRoute("/_app/tien-do")({ component: Progress });

/** How the girth lines from @forge/content speak: this app's language and number format. */
const SAY: Say = { t, num: numberVi, day: dayShort };

const BMI_BAND_VI: Record<BmiBand, string> = {
  under: "thiếu cân",
  low: "thấp", // 18,5–19,9: inside MoH "normal", never called underweight
  normal: "bình thường",
  over: "thừa cân",
  obese: "béo phì",
};
/**
 * The BMI zones, lowest first, each up to its `top`: the Asian cut-offs Forge's bands use (WHO 2004:
 * 18,5 / 23 / 25) plus Forge's own "BMI thấp" stretch 18,5–20 where a cut is held at maintenance.
 * The gauge and the chart under it read this one list. Literal class names, so Tailwind finds them.
 */
const BMI_ZONES = [
  { top: 18.5, band: "under", bg: "bg-zone-low", fill: "fill-zone-low" },
  { top: 20, band: "low", bg: "bg-zone-lowish", fill: "fill-zone-lowish" },
  { top: 23, band: "normal", bg: "bg-zone-ok", fill: "fill-zone-ok" },
  { top: 25, band: "over", bg: "bg-zone-watch", fill: "fill-zone-watch" },
  { top: Number.POSITIVE_INFINITY, band: "obese", bg: "bg-zone-high", fill: "fill-zone-high" },
] as const satisfies ReadonlyArray<{ top: number; band: BmiBand; bg: string; fill: string }>;
const BMI_CUTS: number[] = BMI_ZONES.slice(0, -1).map((z) => z.top);
const WEIGHT_WHY = ["weight.trend", "progress.weight_band"];
const BODY_WHY = ["body.measures", "body.waist"];
const STRENGTH_WHY = [
  "progress.strength_range",
  "progress.lean_gain_range",
  "progress.cut_expectation",
];
const NO_PROJECTION = "Cân đều khoảng 3 tuần để Forge đoán được cân nặng 8 tuần tới.";
const HELD: Record<NonNullable<ProgressView["projectionHeld"]>, string> = {
  screening:
    "Chưa đoán được cân nặng 8 tuần tới: khi bạn mang thai hoặc cho con bú, Forge không đặt chỉ tiêu calo.",
  recheck:
    "Chưa đoán được cân nặng 8 tuần tới: Forge chờ bạn xem lại cách ăn và cách cân ở tab Tuần.",
  intake:
    "Chưa đoán được cân nặng 8 tuần tới: những tuần bạn báo ăn lệch chỉ tiêu không được dùng để tính.",
};
/** kg to one decimal, in the reader's style ("78,7" / "78.7"). */
const kg = numberVi;
/** Up to two decimals, for the waist-to-height ratio ("0,49") next to BMI on the same gauge. */
const decimal = (n: number) =>
  new Intl.NumberFormat(locale(), { maximumFractionDigits: 2 }).format(n);
const pick = (reasons: Reason[], ids: string[]) => reasons.filter((r) => ids.includes(r.ruleId));
/** An exercise's name in the current language; the server's Vietnamese name when it is not in the catalog. */
const liftName = (lift: ProgressLift) => {
  const ex = exerciseById(lift.exerciseId);
  return exName(ex && { nameVi: lift.nameVi, nameEn: ex.nameEn }, lift.nameVi);
};
/** What a learn-more row opens: rule cards with the owner's numbers, and library topics. */
type Why = { reasons: Reason[]; topics?: string[] };

function Progress() {
  const { data, isError, error } = useQuery(progressQueryOptions);
  const [hidden, toggleHidden] = useHiddenNumbers();
  const navigate = useNavigate();
  const [why, setWhy] = useState<Why | null>(null);
  // A copy saved on an earlier day ends on a day that was still being logged. FoodCalendar judges
  // every day but today, so that day is left out of it.
  const savedDay = data?.savedAt === undefined ? null : localDate(new Date(data.savedAt));
  const unfinished = savedDay !== null && savedDay < localDate(new Date()) ? savedDay : null;

  return (
    <TabPage
      title={t("Tiến độ")}
      subtitle={data?.savedAt !== undefined && savedLine(data.savedAt)}
      actions={
        <GlassButton aria-label={hidden ? t("Hiện số") : t("Ẩn số")} onClick={toggleHidden}>
          {hidden ? <EyeIcon /> : <EyeOffIcon />}
        </GlassButton>
      }
    >
      {/* Unreachable with no copy saved; with one, the queryFn answers with it (savedAt). */}
      {isError && !(error instanceof ApiError) ? (
        <Panel>{t("Cần mạng để xem tiến độ.")}</Panel>
      ) : isError ? (
        <Panel>{failureText(error, t("Không tải được tiến độ."))}</Panel>
      ) : data ? (
        <>
          <WeekSummary
            verdict={data.verdict}
            check={data.weekCheck}
            rate={data.ratePctPerWeek}
            hidden={hidden}
          />
          <AnalysisRow />
          <Section id="tien-do-can-nang" title={t("Cân nặng")}>
            <div className={CARD}>
              {hidden ? (
                <p className="t-sub text-text-2">{t("Đã ẩn số cân nặng.")}</p>
              ) : (
                <>
                  <WeightBody data={data} />
                  <MoreRow
                    padded
                    onClick={() => setWhy({ reasons: pick(data.reasons, WEIGHT_WHY) })}
                  >
                    {t("Tìm hiểu thêm về cân nặng trung bình")}
                  </MoreRow>
                </>
              )}
            </div>
          </Section>
          <Section id="tien-do-tuan-qua" title={t("Tuần qua")}>
            <div className={CARD}>
              <WeekCheckBody check={data.weekCheck} />
              <MoreRow
                padded
                onClick={() => setWhy({ reasons: [], topics: ["edu.habit.week_check"] })}
              >
                {t("Cách Forge chấm tuần qua")}
              </MoreRow>
            </div>
          </Section>
          <YearGrid />
          {/* "Ẩn số" covers every food-log number (spec 10-29 A.6): the calendar hides them too. */}
          <Section id="tien-do-an-uong" title={t("Ăn uống từng ngày")}>
            <div className={CARD}>
              <FoodCalendar
                fallback={data.foodDays.filter((d) => d.day !== unfinished)}
                limits={{
                  // ponytail: the progress response's limits now, for every day shown. Upgrade
                  // path: the status on each FoodDay.
                  noKcal:
                    data.weekCheck.checkinStatus === "paused_screening" ||
                    data.projectionHeld === "screening",
                  ceiling: data.weekCheck.protein.ceiling === true,
                }}
              />
              <MoreRow
                padded
                onClick={() => setWhy({ reasons: [], topics: ["edu.nutrition.food_rings"] })}
              >
                {t("Tìm hiểu thêm về vòng calo và đạm")}
              </MoreRow>
            </div>
          </Section>
          <Section id="tien-do-co-the" title={t("Chỉ số cơ thể")}>
            <div className={CARD}>
              {hidden ? (
                <p className="t-sub text-text-2">{t("Đã ẩn chỉ số cơ thể.")}</p>
              ) : (
                <>
                  <BodyGauges data={data} />
                  <BmiChart data={data} />
                  <WaistBody data={data} />
                  <MoreRow padded onClick={() => setWhy({ reasons: pick(data.reasons, BODY_WHY) })}>
                    {t("Tìm hiểu thêm về BMI và vòng eo")}
                  </MoreRow>
                </>
              )}
            </div>
          </Section>
          <Girths />
          {/* Strength numbers are not body numbers, so "Ẩn số" leaves them shown. */}
          <Section id="tien-do-suc-manh" title={t("Sức mạnh")}>
            <div className={CARD}>
              {data.lifts.length === 0 && (
                <EmptyState
                  Icon={DumbbellIcon}
                  tone="workout"
                  action={{
                    label: t("Xem buổi tiếp theo"),
                    onClick: () => void navigate({ to: "/" }),
                  }}
                >
                  {t("Tập vài buổi có bài chính để thấy sức mạnh tăng thế nào.")}
                </EmptyState>
              )}
              <div className="divide-y divide-separator">
                {data.lifts.map((lift) => (
                  <Lift
                    key={lift.exerciseId}
                    lift={lift}
                    onWhy={() => setWhy({ reasons: [...(lift.next?.reasons ?? []), lift.reason] })}
                  />
                ))}
              </div>
              {/* One line; the why (estimated max, ranges by level, a cut) is in the library. */}
              <p className="mt-3 t-foot text-text-2">
                {data.goal === "lose"
                  ? t("Đang giảm cân: giữ được mức tạ cũ đã là tốt.")
                  : t("Ở trình độ của bạn, sức nâng thường tăng {range}% mỗi 4 tuần.", {
                      range: E1RM_GAIN_PCT_4W[data.level].map(numberVi).join("–"),
                    })}
              </p>
              <MoreRow
                padded
                onClick={() =>
                  setWhy({
                    reasons: pick(data.reasons, STRENGTH_WHY),
                    topics: ["edu.training.reading_strength"],
                  })
                }
              >
                {t("Tìm hiểu thêm về sức mạnh")}
              </MoreRow>
            </div>
          </Section>
        </>
      ) : (
        <Panel role="status">{t("Đang tải…")}</Panel>
      )}
      {why && (
        <WhySheet reasons={why.reasons} topics={why.topics ?? []} onClose={() => setWhy(null)} />
      )}
    </TabPage>
  );
}

/** A card of a section: the card colour, 24px corners, 16px padding. */
const CARD = "mx-[var(--margin)] rounded-3xl bg-card p-4";

/**
 * The way into Phân tích cơ thể, under "Lên cơ hay lên mỡ", with its headline (never a digit, so
 * Ẩn số leaves it). Its own request: Tiến độ never waits on it, and without it the row stays bare.
 */
function AnalysisRow() {
  const navigate = useNavigate();
  const { data } = useQuery(analysisQueryOptions);
  const headline = data?.analysis.headline;
  return (
    <LinkRow className="mt-3" onClick={() => void navigate({ to: "/phan-tich" })}>
      <span className="block">{t("Phân tích cơ thể")}</span>
      {headline && (
        <span className="block t-foot text-text-2">{inLang(headline.vi, headline.en)}</span>
      )}
    </LinkRow>
  );
}

/**
 * The newest InBody weight beside the scale's, when it is not that weigh-in already: another
 * scale and another time of day, so it is shown, never averaged in (a scan from today becomes
 * the day's weigh-in on the server when nothing was weighed yet).
 */
function InBodyWeight({ last }: { last: { day: string; kg: number } }) {
  const { data } = useQuery(inbodyQueryOptions);
  const scan = data?.scans[0];
  if (!scan) return null;
  const day = localDate(new Date(scan.measuredAt));
  if (day < last.day || (day === last.day && scan.weightKg === last.kg)) return null;
  const time = new Intl.DateTimeFormat(locale(), {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(scan.measuredAt));
  return (
    <p className="mt-1 t-sub text-text-2">
      {t(LINE, { day: dayShort(day), time, kg: kg(scan.weightKg) })}
    </p>
  );
}
const LINE = "InBody {day} lúc {time}: {kg} kg, máy và giờ đo khác nên không tính vào trung bình.";

function WeightBody({ data }: { data: ProgressView }) {
  const navigate = useNavigate();
  const { rateKgPerWeek, projection, projectionHeld } = data;
  // A confirmed jump restarts the average; what came before it (an old scale, a typo) is another
  // regime, and plotting it would stretch the axis from 56 to 70 kg. The chart starts there.
  const from = data.trend.findLast((t) => t.restart)?.day;
  const weighIns = from ? data.weighIns.filter((w) => w.day >= from) : data.weighIns;
  const trend = from ? data.trend.filter((t) => t.day >= from) : data.trend;
  const lastWeighIn = weighIns.at(-1);
  const last = trend.at(-1);
  const today = localDate(new Date());
  const head = lastWeighIn && (
    <div>
      <p className="t-foot font-semibold text-text-2">
        {lastWeighIn.day === today
          ? t("Hôm nay")
          : t("Lần cân gần nhất · {day}", { day: dayShort(lastWeighIn.day) })}
      </p>
      <p>
        <span className="t-metric-xl text-body-text">{kg(lastWeighIn.kg)}</span>
        <span className="t-head text-body-text"> kg</span>
      </p>
      {lastWeighIn.status === "excluded" && (
        <p className="t-sub text-text-2">{t("Chưa tính vào trung bình.")}</p>
      )}
      <InBodyWeight last={lastWeighIn} />
    </div>
  );
  if (!lastWeighIn)
    return (
      <EmptyState
        Icon={ScaleIcon}
        tone="weight"
        action={{
          label: t("Ghi cân nặng"),
          onClick: () => void navigate({ to: "/", search: { ghi: "can-nang" } }),
        }}
      >
        {t("Cần 3 lần cân để có cân nặng trung bình.")}
      </EmptyState>
    );
  // x = days since the first point on the chart (weigh-ins start before the average does).
  const days = [...trend.slice(0, 1).map((t) => t.day), ...weighIns.map((w) => w.day)].sort();
  // At least the last week up to today, as Health's W view, growing with the data (the owner found
  // two weigh-ins lost at the edge of an empty month): a real time axis, never an empty one.
  // A few days of data sit in the middle of their own short axis (the owner saw two weigh-ins
  // pinned to the right edge of a week ending today); a longer record runs to today.
  const first = days[0] ?? today;
  const latest = days.at(-1) ?? today;
  const short = daysBetween(first, latest) < 6;
  const pad = short ? Math.ceil((6 - daysBetween(first, latest)) / 2) : 0;
  const end = short ? addDays(latest, pad) : ([today, latest].sort().at(-1) ?? today);
  const origin = short ? addDays(first, -pad) : ([first, addDays(end, -6)].sort()[0] ?? end);
  const x = (day: string) => daysBetween(origin, day);
  // The band's dates are on the axis too: it runs that far, and the step fits the whole width.
  const lastWeeks = last && projection?.at(-1)?.weeks;
  const bandEnd = last && lastWeeks ? addDays(last.day, 7 * lastWeeks) : undefined;
  const xTicks = axisTicks({ origin, end, today, bandEnd });
  // Each weigh-in is drawn from the first one on; the average joins once there are enough.
  const dots = weighIns.map((w) => ({ x: x(w.day), y: w.kg, muted: w.status === "excluded" }));
  // Touch a day for its number, as in Health.
  const readouts = weighIns.map((w) => ({
    x: x(w.day),
    y: w.kg,
    text: `${dayShort(w.day)} · ${kg(w.kg)} kg${w.status === "excluded" ? ` · ${t("chưa tính")}` : ""}`,
  }));
  // Under three weigh-ins a chart is an empty grid around a dot or two: the first and the last
  // as two plain numbers instead (one weigh-in is the figure above, alone).
  const firstWeighIn = weighIns[0];
  const few = weighIns.length < 3;
  const pair = few && weighIns.length === 2 && firstWeighIn && (
    <div className="mt-3">
      <TwoPoints
        label={t("{name}: từ {from} tới {to} {unit}", {
          name: t("Cân nặng"),
          from: kg(firstWeighIn.kg),
          to: kg(lastWeighIn.kg),
          unit: "kg",
        })}
        from={{ when: dayShort(firstWeighIn.day), value: firstWeighIn.kg }}
        to={{ when: dayShort(lastWeighIn.day), value: lastWeighIn.kg }}
        unit="kg"
        format={kg}
      />
    </div>
  );
  if (!last)
    return (
      <>
        {head}
        <p className="mt-2 t-sub">{t("Cần 3 lần cân để có cân nặng trung bình.")}</p>
        {few ? (
          pair
        ) : (
          <>
            <div className="mt-3">
              <LineChart
                label={t("Biểu đồ cân nặng 12 tuần")}
                tone="weight"
                line={[]}
                dots={dots}
                xDomain={[0, x(end)]}
                yAxis={{ minSpan: 2, format: (v) => kg(v) }}
                xTicks={xTicks}
                readouts={readouts}
              />
            </div>
            <p className="mt-1 t-foot text-text-2">{t("Chấm: từng lần cân")}</p>
          </>
        )}
      </>
    );
  // The band opens at the last point of the average so it continues the line instead of floating
  // a week out.
  const band = projection?.length
    ? [
        { x: x(last.day), low: last.kg, high: last.kg },
        ...projection.map((p) => ({ x: x(last.day) + 7 * p.weeks, low: p.low, high: p.high })),
      ]
    : [];
  const eight = projection?.find((p) => p.weeks === 8);
  const restart = trend.findLast((t) => t.restart);
  const rate = rateWords(rateKgPerWeek, false);
  return (
    <>
      {head}
      <p className="mt-2 t-sub">
        {/* In the label colour: the card's one coloured figure is the last weigh-in above. */}
        <span className="font-semibold">
          {`${t("Cân nặng trung bình")} `}
          <span className="num">{`${kg(last.kg)} kg`}</span>
        </span>
        {rate && (
          <>
            <span aria-hidden="true" className="text-text-2">
              {" · "}
            </span>
            <span className="text-text-2">{rate}</span>
          </>
        )}
      </p>
      <p className="mt-1 t-foot text-text-2">{averageNote(weighIns, today, false)}</p>
      {few ? (
        pair
      ) : (
        <>
          <div className="mt-3">
            <LineChart
              label={t("Biểu đồ cân nặng 12 tuần")}
              tone="weight"
              line={trend.map((t) => ({ x: x(t.day), y: t.kg, restart: t.restart, gap: t.gap }))}
              restartLabel={restart && t("Tính lại từ {kg} kg", { kg: kg(restart.kg) })}
              endLabel={`${kg(last.kg)} kg`}
              dots={dots}
              band={band}
              xDomain={[0, Math.max(x(end), band.at(-1)?.x ?? 0)]}
              yAxis={{ minSpan: 2, format: (v) => kg(v) }}
              xTicks={xTicks}
              readouts={readouts}
            />
          </div>
          <p className="mt-1 t-foot text-text-2">
            {band.length > 0
              ? t(
                  "Chấm: từng lần cân · Đường: cân nặng trung bình · Vùng mờ: khoảng có thể tới sau 8 tuần",
                )
              : t("Chấm: từng lần cân · Đường: cân nặng trung bình")}
          </p>
        </>
      )}
      <p className="mt-2 t-sub">
        {eight
          ? t("Bám chỉ tiêu thì sau 8 tuần, cân nặng trung bình có thể ở khoảng {low}–{high} kg.", {
              low: kg(eight.low),
              high: kg(eight.high),
            })
          : t(projectionHeld ? HELD[projectionHeld] : NO_PROJECTION)}
      </p>
    </>
  );
}

/** A value on a coloured scale, with its level in words: the colour never says it alone. */
function Gauge({
  label,
  value,
  level,
  min,
  max,
  stops,
}: {
  label: string;
  value: number;
  level: string;
  min: number;
  max: number;
  /** Upper edges of the scale's parts, each with its colour class. */
  stops: Array<[edge: number, colour: string]>;
}) {
  const at = (v: number) =>
    `${Math.round(((Math.min(Math.max(v, min), max) - min) / (max - min)) * 1000) / 10}%`;
  let from = min;
  const parts = stops.map(([edge, colour]) => {
    const width = ((Math.min(edge, max) - from) / (max - min)) * 100;
    from = Math.min(edge, max);
    return [edge, colour, width] as const;
  });
  // The colour of the zone the value falls in, beside its level in words.
  const zone = (parts.find(([edge]) => value < edge) ?? parts.at(-1))?.[1] ?? "";
  return (
    <div>
      <p className="t-foot font-semibold text-text-2">{label}</p>
      <p className="t-metric text-body-text">{decimal(value)}</p>
      <p className="flex items-center gap-1.5 t-sub">
        <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${zone}`} />
        {level}
      </p>
      <div aria-hidden="true" className="relative mt-3 h-2">
        <div className="flex h-full gap-0.5 overflow-hidden rounded-full">
          {parts.map(([edge, colour, width]) => (
            <span key={edge} className={`h-full ${colour}`} style={{ width: `${width}%` }} />
          ))}
        </div>
        <span
          className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-card bg-text"
          style={{ left: at(value) }}
        />
      </div>
      {/* The cut-offs under the bar where the colours change, so the zones read without a key. */}
      <div aria-hidden="true" className="relative mt-1 h-4 t-cap2 text-text-2">
        {parts.slice(0, -1).map(([edge], i, cuts) => {
          // Two cut-offs close together (18,5 and 20) would print on top of each other: the
          // first sits left of its line, the second right of its own.
          const near = (j: number) => {
            const other = cuts[j]?.[0];
            return other !== undefined && Math.abs(other - edge) / (max - min) < 0.12;
          };
          const shift = near(i + 1)
            ? "-translate-x-full pr-0.5"
            : near(i - 1)
              ? "pl-0.5"
              : "-translate-x-1/2";
          return (
            <span key={edge} className={`absolute ${shift}`} style={{ left: at(edge) }}>
              {decimal(edge)}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** The BMI chart's box: the plot, a gutter on its left for the cut-offs, one on its right for the names. */
// The plot's width kept clear of the zone names, in chart units, so they never sit on the line.
const BMI_NAMES = 66;

/**
 * The BMI range the chart shows: the data and 1 point either side, widened to the nearest cut-off
 * when none falls inside, and at least half a point past each cut-off inside, so no zone is a sliver.
 */
function bmiRange(values: number[]): [number, number] {
  let lo = Math.min(...values) - 1;
  let hi = Math.max(...values) + 1;
  if (!BMI_CUTS.some((c) => c > lo && c < hi)) {
    const gap = (c: number) => (c < lo ? lo - c : c - hi);
    const near = BMI_CUTS.reduce((a, c) => (gap(c) < gap(a) ? c : a));
    [lo, hi] = [Math.min(lo, near), Math.max(hi, near)];
  }
  // Cut-offs are 1,5 apart or more, so half a point past one never reaches the next.
  for (const c of BMI_CUTS)
    if (c >= lo && c <= hi) [lo, hi] = [Math.min(lo, c - 0.5), Math.max(hi, c + 0.5)];
  return [lo, hi];
}

/**
 * What BMI did over a stretch, in words: "Giữ quanh 18,6 trong 2 tuần", "Tăng 0,4 trong 10 ngày".
 * `shown` is the reading as the gauge prints it, so a held BMI names the same figure.
 */
function bmiChange(
  first: { day: string; bmi: number },
  last: { day: string; bmi: number },
  shown: number,
): string {
  const days = daysBetween(first.day, last.day);
  const inDays = days < 14;
  const vars = { n: inDays ? days : Math.round(days / 7), v: numberVi(shown) };
  const delta = Math.round((last.bmi - first.bmi) * 10) / 10;
  const d = { ...vars, v: numberVi(Math.abs(delta)) };
  if (Math.abs(delta) <= 0.1)
    return inDays
      ? t("Giữ quanh {v} trong {n} ngày", vars)
      : t("Giữ quanh {v} trong {n} tuần", vars);
  if (delta > 0) return inDays ? t("Tăng {v} trong {n} ngày", d) : t("Tăng {v} trong {n} tuần", d);
  return inDays ? t("Giảm {v} trong {n} ngày", d) : t("Giảm {v} trong {n} tuần", d);
}

/**
 * BMI along the average weight, under the gauges: the reading and what changed in words first,
 * then the line since the last confirmed jump over faint stripes in the gauge's zone colours, each
 * zone named inside its stripe and the cut-offs as the only numbers on the side.
 */
function BmiChart({ data }: { data: ProgressView }) {
  const { trend, body } = data;
  if (trend.length === 0) return null;
  // As the weight chart: a confirmed jump restarts the average, and what came before is not drawn.
  const from = trend.findLast((t) => t.restart)?.day;
  const stretch = (from ? trend.filter((t) => t.day >= from) : trend).map((t) => ({
    day: t.day,
    bmi: bmi(t.kg, body.heightCm),
    gap: t.gap,
  }));
  const first = stretch[0];
  const last = stretch.at(-1);
  if (!first || !last || stretch.length < 2)
    return (
      <p className="mt-4 border-t border-separator pt-4 t-sub text-text-2">
        {t("Cân thêm vài ngày để thấy BMI thay đổi ra sao.")}
      </p>
    );
  const reading = `BMI ${numberVi(body.bmi)}`;
  const level = t("mức {band}", { band: t(BMI_BAND_VI[body.bmiBand]) });
  const change = bmiChange(first, last, body.bmi);
  // The weight chart's time axis: at least the last four weeks up to today.
  const today = localDate(new Date());
  const end = [today, last.day].sort().at(-1) ?? today;
  const origin = [first.day, addDays(end, -27)].sort()[0] ?? end;
  const span = daysBetween(origin, end);
  // Days past today's end hold the zone names: plain room, with no date under it.
  const plotDays = (span * PLOT_WIDTH) / (PLOT_WIDTH - BMI_NAMES);
  const [lo, hi] = bmiRange(stretch.map((p) => p.bmi));
  const points = stretch.map((p) => ({ x: daysBetween(origin, p.day), y: p.bmi, gap: p.gap }));
  return (
    <div className="mt-4 border-t border-separator pt-4">
      {/* In the label colour: the gauge above already carries the BMI in the body hue. */}
      <p className="t-head text-text">{`${reading} · ${level}`}</p>
      <p className="t-sub text-text-2">{change}</p>
      <div className="mt-3">
        {stretch.length < 3 ? (
          // Two days of the average: two numbers, not a band chart around one segment.
          <TwoPoints
            label={`${reading}, ${level}. ${change}.`}
            from={{ when: dayShort(first.day), value: first.bmi }}
            to={{ when: dayShort(last.day), value: body.bmi }}
            unit=""
            format={numberVi}
          />
        ) : (
          <BmiLine
            label={`${reading}, ${level}. ${change}.`}
            stretch={stretch}
            points={points}
            body={body}
            axis={{ origin, end, today, plotDays, lo, hi }}
          />
        )}
      </div>
    </div>
  );
}

/** The BMI line of three points or more, over the zones' stripes (see BmiChart). */
function BmiLine({
  label,
  stretch,
  points,
  body,
  axis: { origin, end, today, plotDays, lo, hi },
}: {
  label: string;
  stretch: Array<{ day: string; bmi: number }>;
  points: Array<{ x: number; y: number; gap?: boolean | undefined }>;
  body: ProgressView["body"];
  axis: { origin: string; end: string; today: string; plotDays: number; lo: number; hi: number };
}) {
  const last = stretch.at(-1);
  return (
    <LineChart
      label={label}
      tone="weight"
      line={points}
      endLabel={numberVi(body.bmi)}
      dots={points.slice(-1).map((p) => ({ ...p, solid: true }))}
      xDomain={[0, plotDays]}
      yAxis={{
        minSpan: 0,
        format: numberVi,
        lines: BMI_CUTS.filter((c) => c > lo && c < hi),
        range: [lo, hi],
      }}
      xTicks={axisTicks({ origin, end, today, plotDays })}
      readouts={stretch.map((p, i) => ({
        ...(points[i] as { x: number; y: number }),
        // The last point is the reading the gauge shows.
        text: `${dayShort(p.day)} · BMI ${numberVi(p === last ? body.bmi : p.bmi)}`,
      }))}
      behind={({ y, left, right }) =>
        BMI_ZONES.map((z, i) => {
          const top = y(Math.min(z.top, hi));
          const height = y(Math.max(BMI_ZONES[i - 1]?.top ?? lo, lo)) - top;
          if (height <= 0) return null;
          return (
            <g key={z.band}>
              {/* Fainter in the dark, where the zone colours at 18% turn muddy on the grey card. */}
              <rect
                x={left}
                y={top}
                width={right - left}
                height={height}
                className={`${z.fill} opacity-18 dark:opacity-12`}
              />
              {/* A zone cut thinner than its name keeps only its colour. */}
              {height >= 13 && (
                // No halo: on a stripe this faint the secondary colour reads by itself, and
                // the halo drew a card-coloured blot on the band.
                <text
                  x={right - 6}
                  y={top + height / 2 + 4}
                  fontSize={11}
                  textAnchor="end"
                  className="fill-text-2"
                >
                  {t(BMI_BAND_VI[z.band])}
                </text>
              )}
            </g>
          );
        })
      }
    />
  );
}

function BodyGauges({ data }: { data: ProgressView }) {
  const { bmi, bmiBand, whtr } = data.body;
  return (
    <div className="mt-1 grid grid-cols-2 gap-3">
      <Gauge
        label="BMI"
        value={bmi}
        level={t(BMI_BAND_VI[bmiBand])}
        min={15}
        max={30}
        stops={BMI_ZONES.map((z): [number, string] => [Math.min(z.top, 30), z.bg])}
      />
      {whtr === null ? (
        <div className="t-sub">
          <p className="t-foot font-semibold text-text-2">{t("Eo/chiều cao")}</p>
          <p className="mt-1">{t("Đo vòng eo để xem tỉ lệ eo/chiều cao.")}</p>
        </div>
      ) : (
        <Gauge
          label={t("Eo/chiều cao")}
          value={whtr}
          level={
            whtr < 0.5
              ? t("dưới {cut}: tốt", { cut: decimal(0.5) })
              : t("nên dưới {cut}", { cut: decimal(0.5) })
          }
          min={0.35}
          max={0.7}
          stops={[
            [0.5, "bg-zone-ok"],
            [0.6, "bg-zone-watch"],
            [0.7, "bg-zone-high"],
          ]}
        />
      )}
    </div>
  );
}

function WaistBody({ data }: { data: ProgressView }) {
  const { waistCm, waistDay } = data.body;
  if (waistCm === null) return null;
  return (
    <p className="mt-3 t-sub">
      {waistDay === null
        ? t("Vòng eo {cm} cm (lúc bắt đầu)", { cm: numberVi(waistCm) })
        : t("Vòng eo {cm} cm (đo ngày {day})", { cm: numberVi(waistCm), day: dayShort(waistDay) })}
    </p>
  );
}

/**
 * "Số đo": each measured site's latest value and its change over 4 weeks in words; a tap opens its
 * history. The sites never measured are named in one last row, so the list still says what is left
 * to measure; with none measured the card is one sentence and the way to the measuring page.
 */
function Girths() {
  const online = useOnline();
  const { data, isError } = useQuery(bodyQueryOptions);
  const [hidden] = useHiddenNumbers();
  const navigate = useNavigate();
  const [open, setOpen] = useState<GirthReading | null>(null);
  const measured = data?.readings.filter((r) => r.last) ?? [];
  const unmeasured = data?.readings.filter((r) => !r.last) ?? [];
  return (
    <Section id="tien-do-so-do" title={t("Số đo")}>
      {data?.due && (
        <p className="mb-2 px-[calc(var(--margin)+16px)] t-sub">{dueText(data.cadenceDays, SAY)}</p>
      )}
      {data && measured.length === 0 ? (
        // Nothing measured yet: not eleven "Chưa đo" rows, one card that says why and where.
        <div className={CARD}>
          <EmptyState
            Icon={RulerIcon}
            tone="weight"
            action={{ label: t("Nhập số đo"), onClick: () => void navigate({ to: "/so-do" }) }}
          >
            {t("Chưa có số đo nào. Thước dây cho thấy lên cơ hay lên mỡ rõ hơn cái cân.")}
          </EmptyState>
        </div>
      ) : data ? (
        <div className="rows">
          {measured.map((r) => (
            <div key={r.site}>
              <button type="button" className="row" onClick={() => setOpen(r)}>
                <span className="min-w-0 flex-1">
                  <span className="block">{t(SITE_VI[r.site])}</span>
                  <span className="block t-foot text-text-2">{girthChange(r, hidden, SAY)}</span>
                </span>
                {r.last && (
                  // A list of values, none the main one: the label colour, in a column.
                  <span className="num shrink-0 font-semibold text-text">{`${shown(numberVi(r.last.cm), hidden)} cm`}</span>
                )}
                <ChevronRightIcon className="size-4 shrink-0 text-text-3" />
              </button>
            </div>
          ))}
          {/* The sites never measured, named in one row: what is left to measure, not a row each. */}
          {unmeasured.length > 0 && (
            <div>
              <p className="px-4 py-3 t-sub text-text-2">
                {t("Chưa đo: {sites}.", {
                  sites: unmeasured.map((r) => t(SITE_SHORT_VI[r.site]).toLowerCase()).join(", "),
                })}
              </p>
            </div>
          )}
        </div>
      ) : (
        <p className="px-[calc(var(--margin)+16px)] t-sub text-text-2" role="status">
          {/* Offline the request waits for the network: say so instead of loading forever. */}
          {isError || !online ? t("Không tải được số đo.") : t("Đang tải…")}
        </p>
      )}
      {(!data || measured.length > 0) && (
        <ActionRow className="mt-3" onClick={() => void navigate({ to: "/so-do" })}>
          {t("Nhập số đo")}
        </ActionRow>
      )}
      {open && data && (
        <GirthSheet reading={open} body={data} hidden={hidden} onClose={() => setOpen(null)} />
      )}
    </Section>
  );
}

/** One site: the change in full, every session as a chart, and how to measure it. */
function GirthSheet({
  reading,
  body,
  hidden,
  onClose,
}: {
  reading: GirthReading;
  body: BodyView;
  hidden: boolean;
  onClose: () => void;
}) {
  const name = t(SITE_VI[reading.site]);
  const logs = body.series[reading.site];
  const first = logs[0];
  const lastLog = logs.at(-1);
  const x = (day: string) => (first ? daysBetween(first.day, day) : 0);
  const points = logs.map((l) => ({ x: x(l.day), y: l.cm }));
  return (
    <ModalSheet label={name} onClose={onClose}>
      <div className="max-h-[min(85vh,calc(var(--vvh,100vh)-1rem))] overflow-y-auto pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
        <SheetTitle onClose={onClose}>{name}</SheetTitle>
        <p className="px-4 pt-4 t-body">{girthDetail(reading, hidden, SAY)}</p>
        {!hidden && first && lastLog && logs.length === 2 && (
          // Two sessions: two numbers, not a chart around one segment.
          <div className="mx-4 mt-4 rounded-3xl bg-sheet-card p-4">
            <TwoPoints
              label={t("{name}: từ {from} tới {to} {unit}", {
                name,
                from: numberVi(first.cm),
                to: numberVi(lastLog.cm),
                unit: "cm",
              })}
              from={{ when: dayShort(first.day), value: first.cm }}
              to={{ when: dayShort(lastLog.day), value: lastLog.cm }}
              unit="cm"
              format={numberVi}
            />
          </div>
        )}
        {!hidden && first && lastLog && logs.length >= 3 && (
          <div className="mx-4 mt-4 rounded-3xl bg-sheet-card p-4">
            <LineChart
              label={t("Biểu đồ {name}", { name })}
              tone="weight"
              line={points}
              endLabel={`${numberVi(lastLog.cm)} cm`}
              dots={points.map((p) => ({ ...p, solid: true }))}
              yAxis={{ minSpan: 2, format: numberVi }}
              xTicks={dayTicks(
                logs.map((l) => l.day),
                first.day,
                localDate(new Date()),
              )}
              readouts={logs.map((l) => ({
                x: x(l.day),
                y: l.cm,
                text: `${dayShort(l.day)} · ${numberVi(l.cm)} cm`,
              }))}
            />
            <p className="mt-1 t-foot text-text-2">{t("{n} lần đo", { n: logs.length })}</p>
          </div>
        )}
        <p className="px-4 pt-4 t-foot text-text-2">{t(SITE_HOW_VI[reading.site])}</p>
      </div>
    </ModalSheet>
  );
}

/**
 * Sessions of a lift before its chart is drawn: one is a dot and how many more it needs, two are
 * two plain numbers, three make a line worth a chart.
 */
const CHART_SESSIONS = 3;

function Lift({ lift, onWhy }: { lift: ProgressLift; onWhy: () => void }) {
  const first = lift.points[0];
  const last = lift.points.at(-1);
  const { next } = lift;
  const [photoFailed, setPhotoFailed] = useState(false);
  const photo = imagesFor(lift.exerciseId)[0];
  const missing = CHART_SESSIONS - lift.points.length;
  const name = liftName(lift);
  return (
    <div className="py-3">
      <div className="flex items-start justify-between gap-3">
        {photo && !photoFailed && (
          <img
            src={photo}
            alt=""
            loading="lazy"
            crossOrigin="anonymous"
            width={54}
            height={36}
            className="h-9 w-[54px] shrink-0 rounded-lg object-cover"
            onError={() => setPhotoFailed(true)}
          />
        )}
        <h3 className="min-w-0 flex-1 t-head">{name}</h3>
        {/* An explanation, not an action: a quiet 44pt info button, named for what it opens. */}
        <button
          type="button"
          className="press-dim -my-2.5 -mr-2.5 flex size-11 shrink-0 items-center justify-center text-text-2"
          aria-label={t("Cách Forge tính tạ bài {name}", { name })}
          onClick={onWhy}
        >
          <InfoIcon className="size-5" />
        </button>
      </div>
      {first && last && (
        <>
          <p>
            <span className="t-metric text-training-text">{kg(last.e1rm)}</span>
            <span className="t-sub font-semibold text-training-text"> kg</span>
          </p>
          <p className="t-foot text-text-2">{t("Sức nâng tối đa (ước tính)")}</p>
          {lift.points.length === 2 ? (
            <div className="mt-2">
              <TwoPoints
                label={t("Sức nâng tối đa (ước tính) của {name}", { name })}
                from={{ when: dayShort(first.day), value: first.e1rm }}
                to={{ when: dayShort(last.day), value: last.e1rm }}
                unit="kg"
                format={kg}
              />
            </div>
          ) : lift.points.length >= CHART_SESSIONS ? (
            <LineChart
              label={t("Sức nâng tối đa (ước tính) của {name}", { name })}
              tone="workout"
              endLabel={`${kg(last.e1rm)} kg`}
              line={lift.points.map((p) => ({ x: daysBetween(first.day, p.day), y: p.e1rm }))}
              dots={lift.points.map((p) => ({
                x: daysBetween(first.day, p.day),
                y: p.e1rm,
                solid: true,
              }))}
              yAxis={{ minSpan: 5, format: kg }}
              xTicks={dayTicks(
                lift.points.map((p) => p.day),
                first.day,
                localDate(new Date()),
              )}
              readouts={lift.points.map((p) => ({
                x: daysBetween(first.day, p.day),
                y: p.e1rm,
                text: `${dayShort(p.day)} · ${kg(p.e1rm)} kg`,
              }))}
            />
          ) : (
            // Before the chart: the sessions so far as dots, and how many more it needs.
            <div className="mt-2 flex items-center gap-3">
              <span
                role="img"
                aria-label={t("Đã có {n} buổi, cần {total} buổi để vẽ biểu đồ", {
                  n: lift.points.length,
                  total: CHART_SESSIONS,
                })}
                className="flex gap-1.5"
              >
                {Array.from({ length: CHART_SESSIONS }, (_, i) => (
                  <span
                    // biome-ignore lint/suspicious/noArrayIndexKey: fixed slots.
                    key={i}
                    className={`size-3 rounded-full ${i < lift.points.length ? "bg-training" : "border-2 border-training/40"}`}
                  />
                ))}
              </span>
              <span className="t-foot text-text-2">
                {t("Cần thêm {n} buổi để vẽ biểu đồ", { n: missing })}
              </span>
            </div>
          )}
        </>
      )}
      {next && (
        <p className="mt-1 t-sub">
          {next.loadKg === null
            ? t("Buổi tới: thử tạ để tìm mức hợp")
            : t("Buổi tới: {kg} kg × {low}–{high} lần", {
                kg: kg(next.loadKg),
                low: next.reps[0],
                high: next.reps[1],
              })}
        </p>
      )}
    </div>
  );
}

type Mark = { dot: string; word: string };
const MARK = {
  low: { dot: "bg-zone-low", word: "thiếu" },
  ok: { dot: "bg-zone-ok", word: "đủ" },
  high: { dot: "bg-zone-watch", word: "dư" },
  within: { dot: "bg-zone-ok", word: "trong mức" },
} satisfies Record<string, Mark>;

export const kcalMark = (kcal: number, target: number): Mark =>
  ({ less: MARK.low, about: MARK.ok, more: MARK.high })[intakeMark(kcal, target)];
/** Under a ceiling (kidney disease) the target is a limit not to pass: only over it is marked. */
export const proteinMark = (g: number, target: number, ceiling: boolean): Mark =>
  ceiling ? (g > target ? MARK.high : MARK.within) : g < target * PROTEIN_OK ? MARK.low : MARK.ok;

const WEEKDAY = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const dayLabel = (day: string, today: string) =>
  day === today
    ? t("Hôm nay")
    : `${t(WEEKDAY[new Date(`${day}T00:00:00Z`).getUTCDay()] ?? "")} ${dayShort(day)}`;

/** One figure of a row: "2.390 / 2.580", with the mark after a finished day. */
function Cell({
  value,
  target,
  unit,
  mark,
  tone,
  hidden,
}: {
  value: number;
  /** null: no target to read against (pregnant or breastfeeding, NO_KCAL_TARGET). */
  target: number | null;
  unit: string;
  mark: Mark | null;
  hidden: boolean;
  /** The figure's colour: its metric's AA shade. */
  tone: "text-nutrition-text" | "text-protein-text";
}) {
  return (
    <span className="flex flex-col items-end">
      <span className="t-sub text-text tabular-nums">
        <span className={`font-semibold ${tone}`}>{shown(numberVi(value), hidden)}</span>
        <span className="text-text-2">
          {target === null ? ` ${unit}` : ` / ${shown(numberVi(target), hidden)} ${unit}`}
        </span>
      </span>
      {mark && (
        <span className="flex items-center gap-1.5 t-foot text-text-2">
          <span aria-hidden className={`size-2 rounded-full ${mark.dot}`} />
          {t(mark.word)}
        </span>
      )}
    </span>
  );
}

const WEEK_HEAD = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
/** "Tháng 11 năm 2026" / "November 2026". */
const monthTitle = (month: string) => {
  const name = new Intl.DateTimeFormat(locale(), {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${month}-01T00:00:00Z`));
  return name.charAt(0).toUpperCase() + name.slice(1);
};
/** "2026-11" moved by `by` months. */
const shiftMonth = (month: string, by: number) => {
  const [y = 0, m = 1] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
};

/**
 * A day's two small rings against that day's targets: calories outside, protein inside, full at
 * the target and never past it; empty tracks on a day with nothing logged, and under Ẩn số. A day
 * he marked "ăn đủ" is drawn full, with a tick in the middle so it never passes for a logged one;
 * no ring is filled where there is no target (no kcal target, protein as a ceiling).
 */
function DayRings({ d, hidden, limits }: { d: FoodDay; hidden: boolean; limits: Limits }) {
  const S = 30;
  const W = 3.5;
  const c = S / 2;
  const marked = d.marked === true && d.kcal === null;
  const arcs = [
    {
      r: c - W / 2,
      share: limits.noKcal ? 0 : marked ? 1 : d.kcal === null || hidden ? 0 : d.kcal / d.targetKcal,
      tone: "text-nutrition",
    },
    {
      r: c - W / 2 - W - 1,
      share:
        marked && !limits.ceiling
          ? 1
          : d.proteinG === null || hidden
            ? 0
            : d.proteinG / d.targetProteinG,
      tone: "text-protein",
    },
  ];
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${S} ${S}`} className="size-[30px]">
      <g transform={`rotate(-90 ${c} ${c})`}>
        {arcs.map(({ r, share, tone }) => (
          <g key={r} className={tone}>
            <circle
              cx={c}
              cy={c}
              r={r}
              fill="none"
              stroke="currentColor"
              // As Hôm nay's rings: an empty track must still read as a ring.
              strokeOpacity={0.28}
              strokeWidth={W}
            />
            {share > 0 && (
              <circle
                cx={c}
                cy={c}
                r={r}
                fill="none"
                stroke="currentColor"
                strokeWidth={W}
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray="100 100"
                strokeDashoffset={Math.round((1 - Math.min(share, 1)) * 1000) / 10}
              />
            )}
          </g>
        ))}
      </g>
      {marked && (
        <path
          d={`M${c - 2.6} ${c + 0.2} l1.8 1.8 l3.4 -3.6`}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.4}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-text-2"
        />
      )}
    </svg>
  );
}

/**
 * What the food calendar reads its marks against: no kcal target (pregnant or breastfeeding,
 * NO_KCAL_TARGET), and protein as a ceiling (kidney disease).
 */
type Limits = { noKcal: boolean; ceiling: boolean };

/** A day in words for the calendar's button: what was eaten against the targets, and the marks. */
function dayWords(d: FoodDay, today: string, hidden: boolean, { noKcal, ceiling }: Limits): string {
  const day = dayLabel(d.day, today);
  if (d.marked && d.kcal === null) return t("{day}: đã đánh dấu ăn đủ", { day });
  if (d.kcal === null || d.proteinG === null) return t("{day}: chưa ghi", { day });
  const vars = {
    day,
    kcal: shown(numberVi(d.kcal), hidden),
    kcalTarget: shown(numberVi(d.targetKcal), hidden),
    protein: shown(numberVi(Math.round(d.proteinG)), hidden),
    proteinTarget: shown(numberVi(d.targetProteinG), hidden),
  };
  // Pregnant or breastfeeding: the calories eaten, with no target and no mark (NO_KCAL_TARGET).
  if (noKcal)
    return d.day === today
      ? t("{day}: {kcal} kcal, {protein} / {proteinTarget} g đạm", vars)
      : t("{day}: {kcal} kcal, {protein} / {proteinTarget} g đạm {proteinMark}", {
          ...vars,
          proteinMark: t(proteinMark(d.proteinG, d.targetProteinG, ceiling).word),
        });
  // Today is not over, so it is never judged.
  if (d.day === today)
    return t("{day}: {kcal} / {kcalTarget} kcal, {protein} / {proteinTarget} g đạm", vars);
  return t(
    "{day}: {kcal} / {kcalTarget} kcal {kcalMark}, {protein} / {proteinTarget} g đạm {proteinMark}",
    {
      ...vars,
      kcalMark: t(kcalMark(d.kcal, d.targetKcal).word),
      proteinMark: t(proteinMark(d.proteinG, d.targetProteinG, ceiling).word),
    },
  );
}

/**
 * "Ăn uống từng ngày" as a month calendar, as Fitness keeps its history: each day a pair of small
 * rings, today circled in the tint, the picked day's numbers under the grid (today and an unlogged
 * day never judged), ‹ › to step through the months. It grows by months, never as a longer list.
 * A month shows the part of Tiến độ's own last 14 days in it until its own days arrive (or offline).
 */
export function FoodCalendar({ fallback, limits }: { fallback: FoodDay[]; limits: Limits }) {
  const [hidden] = useHiddenNumbers();
  const navigate = useNavigate();
  const { noKcal, ceiling } = limits;
  const today = localDate(new Date());
  const thisMonth = today.slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [picked, setPicked] = useState<string | null>(null);
  const { data } = useQuery({
    queryKey: ["progress", "food-month", month],
    queryFn: () => api<{ days: FoodDay[] }>(`/api/progress/food-month?month=${month}`),
    retry: false,
  });
  // Until the month's own days arrive (or offline): the part of the last 14 days in that month.
  const days = data?.days ?? fallback.filter((d) => d.day.startsWith(month));
  const byDay = new Map(days.map((d) => [d.day, d]));
  const [y = 0, m = 1] = month.split("-").map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const all = Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  // Monday first, as the weekday row.
  const lead = (new Date(`${month}-01T00:00:00Z`).getUTCDay() + 6) % 7;
  const logged = days.filter((d) => d.day !== today && d.kcal !== null);
  const avg = (pick: (d: FoodDay) => number) =>
    Math.round(logged.reduce((sum, d) => sum + pick(d), 0) / logged.length);
  const shownDay =
    (picked && byDay.get(picked)) ||
    byDay.get(today) ||
    [...days].sort((a, b) => (a.day < b.day ? 1 : -1))[0];
  const go = (by: number) => {
    setMonth(shiftMonth(month, by));
    setPicked(null);
  };

  return (
    <>
      <div className="mb-1 flex items-center justify-between">
        <button
          type="button"
          aria-label={t("Tháng trước")}
          className="press-dim -ml-2 flex size-11 items-center justify-center text-ink"
          onClick={() => go(-1)}
        >
          <ChevronLeftIcon className="size-5" />
        </button>
        <p className="t-head">{monthTitle(month)}</p>
        <button
          type="button"
          aria-label={t("Tháng sau")}
          disabled={month >= thisMonth}
          className="press-dim -mr-2 flex size-11 items-center justify-center text-ink disabled:text-text-3"
          onClick={() => go(1)}
        >
          <ChevronRightIcon className="size-5" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {WEEK_HEAD.map((w) => (
          <span key={w} aria-hidden="true" className="t-foot text-text-2">
            {t(w)}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: blank cells before the 1st never move.
          <span key={`blank-${i}`} />
        ))}
        {all.map((day) => {
          const d = byDay.get(day);
          const on = d !== undefined && d.day === shownDay?.day;
          const number = Number(day.slice(8));
          return d ? (
            <button
              key={day}
              type="button"
              aria-pressed={on}
              aria-label={dayWords(d, today, hidden, limits)}
              className={`press-dim flex min-h-14 flex-col items-center gap-0.5 rounded-xl py-1 ${on ? "bg-fill-3" : ""}`}
              onClick={() => setPicked(day)}
            >
              <span
                className={
                  day === today
                    ? "flex size-6 items-center justify-center rounded-full bg-tint t-foot font-semibold text-white num"
                    : "flex size-6 items-center justify-center t-foot text-text num"
                }
              >
                {number}
              </span>
              <DayRings d={d} hidden={hidden} limits={limits} />
            </button>
          ) : (
            // A day with no target (before Forge, or still to come).
            <span
              key={day}
              aria-hidden="true"
              className="flex min-h-14 flex-col items-center gap-0.5 py-1"
            >
              <span className="flex size-6 items-center justify-center t-foot text-text-3 num">
                {number}
              </span>
            </span>
          );
        })}
      </div>
      {shownDay && (
        <div className="mt-3 rounded-2xl bg-fill-4 px-3 py-2.5">
          <p className="t-sub font-semibold">{dayLabel(shownDay.day, today)}</p>
          {shownDay.marked && shownDay.kcal === null ? (
            <p className="t-sub text-text-2">
              {t("Bạn đã đánh dấu ăn đủ chỉ tiêu. Không có món nào được ghi.")}
            </p>
          ) : shownDay.kcal === null || shownDay.proteinG === null ? (
            <p className="t-sub text-text-2">{t("Chưa ghi")}</p>
          ) : (
            <div className="mt-1 flex justify-between gap-3">
              <Cell
                value={shownDay.kcal}
                target={noKcal ? null : shownDay.targetKcal}
                unit="kcal"
                tone="text-nutrition-text"
                hidden={hidden}
                mark={
                  shownDay.day === today || noKcal
                    ? null
                    : kcalMark(shownDay.kcal, shownDay.targetKcal)
                }
              />
              <Cell
                value={Math.round(shownDay.proteinG)}
                target={shownDay.targetProteinG}
                unit={t("g đạm")}
                tone="text-protein-text"
                hidden={hidden}
                mark={
                  shownDay.day === today
                    ? null
                    : proteinMark(shownDay.proteinG, shownDay.targetProteinG, ceiling)
                }
              />
            </div>
          )}
        </div>
      )}
      {days.every((d) => d.kcal === null) && month === thisMonth ? (
        <div className="mt-3">
          <EmptyState
            Icon={MealIcon}
            tone="kcal"
            action={{
              label: t("Ghi bữa ăn"),
              onClick: () => void navigate({ to: "/", search: { ghi: "an" } }),
            }}
          >
            {t("Ghi món ăn ở Hôm nay để thấy mỗi ngày bạn ăn bao nhiêu.")}
          </EmptyState>
        </div>
      ) : (
        logged.length > 0 && (
          <p className="mt-3 t-sub">
            {t(
              "Trung bình {n} ngày đã ghi (trừ hôm nay): {kcal} kcal và {protein} g đạm mỗi ngày.",
              {
                n: logged.length,
                kcal: shown(numberVi(avg((d) => d.kcal ?? 0)), hidden),
                protein: shown(numberVi(avg((d) => d.proteinG ?? 0)), hidden),
              },
            )}
          </p>
        )
      )}
      {/* One line; what the rings and the marks mean is in the library (edu.nutrition.food_rings). */}
      <p className="mt-2 t-foot text-text-2">
        {days.some((d) => d.approx)
          ? t("Vòng ngoài là calo, vòng trong là đạm. Có món chỉ là số ước lượng.")
          : t("Vòng ngoài là calo, vòng trong là đạm.")}
        {/* A full ring with a tick is his word, not a logged day: the average leaves it out. */}
        {days.some((d) => d.marked && d.kcal === null) &&
          ` ${t("Vòng đầy có dấu tích là ngày bạn đánh dấu ăn đủ, không tính vào trung bình.")}`}
      </p>
    </>
  );
}

const CHECK_DOT: Record<CheckMark, string> = {
  ok: "bg-zone-ok",
  low: "bg-zone-low",
  high: "bg-zone-watch",
  unknown: "bg-separator",
};

// Literal class names, so Tailwind finds them: each row led by its metric's glyph in its colour,
// the same glyphs as Hôm nay's list (the colour standard in styles.css); steps go with training.
// The row's name is in the label colour: five coloured names and a zone dot each read as a
// spreadsheet, and coloured words read as links.
const CHECK_GLYPH = {
  kcal: [FlameIcon, "text-nutrition"],
  protein: [MealIcon, "text-protein"],
  training: [DumbbellIcon, "text-training"],
  sleep: [MoonIcon, "text-sleep"],
  steps: [ShoeIcon, "text-training"],
} as const;

function CheckRow({
  show = true,
  label,
  tone,
  mark,
  text,
}: {
  /** False while there is too little logged to read this row: it is named in one line instead. */
  show?: boolean;
  label: string;
  tone: keyof typeof CHECK_GLYPH;
  mark: CheckMark;
  text: string;
}) {
  if (!show) return null;
  const [Glyph, colour] = CHECK_GLYPH[tone];
  return (
    <li className="flex min-h-11 items-start gap-3 py-2">
      <Glyph className={`mt-px size-[17px] shrink-0 ${colour}`} />
      <span className="min-w-0 flex-1 t-sub">
        <span className="flex items-center gap-2">
          <span className="font-semibold text-text">{label}</span>
          {/* The mark's dot beside the name; the sentence under it says the mark in words. */}
          <span aria-hidden className={`size-2 shrink-0 rounded-full ${CHECK_DOT[mark]}`} />
        </span>
        <span className="block text-text-2">{text}</span>
      </span>
    </li>
  );
}

/**
 * "Tuần qua": the 7 days before today, one row per thing that moves weight and strength, then
 * the ones off target named as the likely reasons. Too few logs say so instead of guessing.
 */
export function WeekCheckBody({ check }: { check: WeekCheck }) {
  // Ẩn số hides what was eaten here as on Hôm nay; sleep, steps and sessions are no food numbers.
  const [hidden] = useHiddenNumbers();
  const { kcal, protein, sessions, sleep, steps } = check;
  const stepsDrop =
    steps.avg !== null && steps.prevAvg !== null && steps.prevAvg - steps.avg >= STEPS_DROP;
  const word = (m: CheckMark) => t(m === "ok" ? "đủ" : m === "low" ? "thiếu" : "dư");
  const list = (items: Array<string | false>) =>
    new Intl.ListFormat(locale()).format(items.filter((x): x is string => x !== false));
  const reasons = [
    kcal.mark === "low" && t("ăn thiếu calo (hoặc ghi thiếu món)"),
    kcal.mark === "high" && t("ăn dư calo"),
    protein.mark === "low" && t("thiếu đạm"),
    sessions.mark === "low" && t("tập ít buổi hơn kế hoạch"),
    sleep.mark === "low" && t("ngủ dưới 7 tiếng"),
    stepsDrop &&
      t("đi lại ít hơn tuần trước (khoảng {kcal} kcal mỗi ngày)", {
        kcal: numberVi(Math.abs(steps.diffKcal ?? 0)),
      }),
  ];
  const unknown = [
    kcal.mark === "unknown" && t("món ăn"),
    sleep.mark === "unknown" && t("giấc ngủ"),
  ];
  const stepsVars = { steps: numberVi(steps.avg ?? 0), prev: numberVi(steps.prevAvg ?? 0) };
  const stepsKcal = numberVi(Math.abs(steps.diffKcal ?? 0));
  // What last week cannot be read on yet. Four rows each saying "not enough to know" were most of
  // this card for a new or lapsed user: they are one line now, with what would fill them.
  const waiting = {
    kcal:
      (kcal.avg === null || kcal.target === null) &&
      !(kcal.avg !== null && check.checkinStatus === "paused_screening"),
    protein: protein.avg === null || protein.target === null,
    sleep: sleep.avgMinutes === null,
    steps: steps.avg === null,
  };
  const missing = list([
    waiting.kcal && t("calo"),
    waiting.protein && t("đạm"),
    waiting.sleep && t("giấc ngủ"),
    waiting.steps && t("bước chân"),
  ]);
  const foodNeed = INTAKE_MIN_DAYS - check.foodDaysLogged;
  const sleepNeed = SLEEP_MIN_NIGHTS - sleep.nights;
  return (
    <>
      <p className="t-foot text-text-2">{t("7 ngày qua, không tính hôm nay.")}</p>
      <ul className="mt-1 divide-y divide-separator">
        {/* A row only for what last week can be read on; the rest is one line under the list. */}
        <CheckRow
          show={!waiting.kcal}
          label={t("Calo")}
          tone="kcal"
          mark={kcal.mark}
          text={
            kcal.avg !== null && check.checkinStatus === "paused_screening"
              ? `${t("Trung bình {avg} kcal mỗi ngày ({n}/7 ngày có ghi).", {
                  avg: shown(numberVi(kcal.avg), hidden),
                  n: check.foodDaysLogged,
                })} ${t(NO_KCAL_TARGET_SHORT)}`
              : kcal.avg === null || kcal.target === null
                ? t("Mới ghi món {n}/7 ngày, cần ít nhất {min} ngày để biết.", {
                    n: check.foodDaysLogged,
                    min: INTAKE_MIN_DAYS,
                  })
                : t("Trung bình {avg} / {target} kcal mỗi ngày ({n}/7 ngày có ghi): {mark}.", {
                    avg: shown(numberVi(kcal.avg), hidden),
                    target: shown(numberVi(kcal.target), hidden),
                    n: check.foodDaysLogged,
                    mark: word(kcal.mark),
                  })
          }
        />
        <CheckRow
          show={!waiting.protein}
          label={t("Đạm")}
          tone="protein"
          mark={protein.mark}
          text={
            protein.avg === null || protein.target === null
              ? t("Chưa đủ ngày ghi món để biết.")
              : protein.ceiling
                ? t(
                    protein.mark === "high"
                      ? "Trung bình {avg} g mỗi ngày, tối đa {target} g: vượt mức."
                      : "Trung bình {avg} g mỗi ngày, tối đa {target} g: trong mức.",
                    {
                      avg: shown(numberVi(protein.avg), hidden),
                      target: shown(numberVi(protein.target), hidden),
                    },
                  )
                : t("Trung bình {avg} / {target} g mỗi ngày: {mark}.", {
                    avg: shown(numberVi(protein.avg), hidden),
                    target: shown(numberVi(protein.target), hidden),
                    mark: word(protein.mark === "ok" ? "ok" : "low"),
                  })
          }
        />
        <CheckRow
          label={t("Buổi tập")}
          tone="training"
          mark={sessions.mark}
          text={
            sessions.mark === "unknown" &&
            (sessions.newProgram || sessions.daysInPlan !== undefined)
              ? t("Đã tập {done} buổi. Giáo án mới bắt đầu nên chưa đủ ngày để chấm.", {
                  done: sessions.done,
                })
              : sessions.daysInPlan !== undefined
                ? t(
                    "Kế hoạch mới bắt đầu {days} ngày: đã tập {done} buổi, cần {planned} buổi: {mark}.",
                    {
                      days: sessions.daysInPlan,
                      done: sessions.done,
                      planned: sessions.planned,
                      mark: word(sessions.mark),
                    },
                  )
                : sessions.mark === "ok" &&
                    sessions.newProgram &&
                    sessions.done < Math.max(1, sessions.planned - 1)
                  ? t(
                      "Đã tập {done} buổi, kế hoạch {planned} buổi: đủ cho những ngày giáo án đã chạy.",
                      {
                        done: sessions.done,
                        planned: sessions.planned,
                      },
                    )
                  : sessions.mark === "low" ||
                      (sessions.mark === "ok" &&
                        (check.flaggedDays === 0 ||
                          sessions.done >= Math.max(1, sessions.planned - 1)))
                    ? sessions.done === 0 && sessions.mark === "low"
                      ? // Said as a person would: "Đã tập 0 buổi, kế hoạch 5 buổi: thiếu." read
                        // as log output. The dot beside the name carries the mark.
                        t("Chưa tập buổi nào, kế hoạch {planned} buổi.", {
                          planned: sessions.planned,
                        })
                      : t("Đã tập {done} buổi, kế hoạch {planned} buổi: {mark}.", {
                          done: sessions.done,
                          planned: sessions.planned,
                          mark: word(sessions.mark),
                        })
                    : t(
                        "Đã tập {done} buổi, kế hoạch {planned} buổi. Có {n} ngày khác thường nên không tính là thiếu.",
                        { done: sessions.done, planned: sessions.planned, n: check.flaggedDays },
                      )
          }
        />
        <CheckRow
          show={!waiting.sleep}
          label={t("Giấc ngủ")}
          tone="sleep"
          mark={sleep.mark}
          text={
            sleep.avgMinutes === null
              ? t("Mới ghi {n}/7 đêm, cần ít nhất {min} đêm để biết.", {
                  n: sleep.nights,
                  min: SLEEP_MIN_NIGHTS,
                })
              : t("Trung bình {hours} mỗi đêm ({n}/7 đêm có ghi): {mark}.", {
                  hours: hoursVi(sleep.avgMinutes),
                  n: sleep.nights,
                  mark: word(sleep.mark === "ok" ? "ok" : "low"),
                })
          }
        />
        <CheckRow
          show={!waiting.steps}
          label={t("Bước chân")}
          tone="steps"
          mark={steps.avg === null ? "unknown" : stepsDrop ? "low" : "ok"}
          text={
            steps.avg === null
              ? t(
                  "Chưa ghi tuần này. Xem số bước trung bình trong app Sức khỏe rồi ghi ở nút + trên Hôm nay.",
                )
              : steps.prevAvg === null
                ? t("Trung bình {steps} bước mỗi ngày.", stepsVars)
                : !steps.diffKcal
                  ? t("Trung bình {steps} bước mỗi ngày, tuần trước {prev}.", stepsVars)
                  : steps.diffKcal > 0
                    ? t(
                        "Trung bình {steps} bước mỗi ngày, tuần trước {prev} (đốt thêm khoảng {kcal} kcal mỗi ngày).",
                        { ...stepsVars, kcal: stepsKcal },
                      )
                    : t(
                        "Trung bình {steps} bước mỗi ngày, tuần trước {prev} (đốt ít hơn khoảng {kcal} kcal mỗi ngày).",
                        { ...stepsVars, kcal: stepsKcal },
                      )
          }
        />
      </ul>
      {missing && (
        <p className="mt-2 t-sub text-text-2">
          {[
            t("Chưa đủ dữ liệu để chấm: {items}.", { items: missing }),
            (waiting.kcal || waiting.protein) &&
              foodNeed > 0 &&
              t("Ghi món thêm {n} ngày nữa là Forge chấm được.", { n: foodNeed }),
            waiting.sleep && sleepNeed > 0 && t("Ghi giấc ngủ thêm {n} đêm nữa.", { n: sleepNeed }),
          ]
            .filter(Boolean)
            .join(" ")}
        </p>
      )}
      {check.flaggedDays > 0 && (
        <p className="mt-2 t-sub text-text-2">
          {t("Có {n} ngày khác thường: Forge không dùng số cân những ngày đó để chỉnh calo.", {
            n: check.flaggedDays,
          })}
        </p>
      )}
      {/* The marks' thresholds and sources are in the library (edu.habit.week_check). */}
      <p className="mt-3 t-sub">
        {reasons.some(Boolean)
          ? t("Nếu cân hay sức nâng chưa đi đúng hướng, có thể do: {reasons}.", {
              reasons: list(reasons),
            })
          : unknown.some(Boolean)
            ? t("Ghi thêm {items} để Forge tìm ra lý do khi chưa tiến bộ.", {
                items: list(unknown),
              })
            : sessions.mark === "unknown"
              ? t(
                  "Chưa đủ ngày để chấm buổi tập. Nếu cân vẫn đứng yên, thứ Hai tới Forge sẽ xem lại calo.",
                )
              : t(
                  "Tuần qua bạn làm đủ cả. Nếu cân vẫn đứng yên, thứ Hai tới Forge sẽ xem lại calo.",
                )}
      </p>
    </>
  );
}
