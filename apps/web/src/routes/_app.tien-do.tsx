import { dueText, girthChange, girthDetail, imagesFor, SITE_HOW_VI, SITE_VI } from "@forge/content";
import {
  addDays,
  type BmiBand,
  type CheckMark,
  daysBetween,
  ddmm,
  E1RM_GAIN_PCT_4W,
  type FoodDay,
  formatNumberVi,
  type GirthReading,
  INTAKE_BAND,
  INTAKE_MIN_DAYS,
  intakeMark,
  localDate,
  PROTEIN_OK,
  type ProgressLift,
  type ProgressView,
  type Reason,
  SLEEP_MIN_NIGHTS,
  SLEEP_OK_MINUTES,
  STEPS_DROP,
  type WeekCheck,
} from "@forge/engine";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon, EyeIcon, EyeOffIcon } from "../components/icons.tsx";
import { LineChart } from "../components/LineChart.tsx";
import { ModalSheet, SheetTitle } from "../components/ModalSheet.tsx";
import { hoursVi } from "../components/SleepSheet.tsx";
import { TabPage } from "../components/TabPage.tsx";
import { ActionRow, GlassButton, LinkRow, Panel, Section } from "../components/ui.tsx";
import { WeekSummary } from "../components/WeekSummary.tsx";
import { averageNote, rateWords } from "../components/WeightCard.tsx";
import { WhySheet } from "../components/WhySheet.tsx";
import { type BodyView, bodyQueryOptions } from "../data/body.ts";
import { flushOutbox } from "../data/outbox.ts";
import { ApiError, api, failureText } from "../lib/api.ts";
import { shown, useHiddenNumbers } from "../lib/hideNumbers.ts";
import { numberVi } from "../lib/numbers.ts";
import { useOnline } from "../lib/online.ts";

export const progressQueryOptions = queryOptions({
  queryKey: ["progress"],
  queryFn: async () => {
    // Push a just-finished session first, so its strength estimate and the next target count it.
    await flushOutbox().catch(() => {});
    return api<ProgressView>("/api/progress");
  },
  retry: false,
});

export const Route = createFileRoute("/_app/tien-do")({ component: Progress });

const BMI_BAND_VI: Record<BmiBand, string> = {
  under: "thiếu cân",
  low: "thấp", // 18,5–19,9: inside MoH "normal", never called underweight
  normal: "bình thường",
  over: "thừa cân",
  obese: "béo phì",
};
const WEIGHT_WHY = ["weight.trend", "progress.weight_band"];
const BODY_WHY = ["body.measures", "body.waist"];
const STRENGTH_WHY = [
  "progress.strength_range",
  "progress.lean_gain_range",
  "progress.cut_expectation",
];
const NO_PROJECTION =
  "Chưa đoán được cân nặng 8 tuần tới. Forge cần bạn cân đều khoảng 3 tuần để biết mỗi ngày bạn đốt bao nhiêu calo.";
const HELD: Record<NonNullable<ProgressView["projectionHeld"]>, string> = {
  screening:
    "Chưa đoán được cân nặng 8 tuần tới. Theo câu hỏi sức khỏe lúc đầu, chỉ tiêu đang giữ ở mức ăn đủ để giữ cân.",
  recheck:
    "Chưa đoán được cân nặng 8 tuần tới. Forge đang chờ bạn xem lại cách ăn và cách cân ở tab Tuần.",
};
const kg = (x: number) => formatNumberVi(Math.round(x * 10) / 10);
const pick = (reasons: Reason[], ids: string[]) => reasons.filter((r) => ids.includes(r.ruleId));

function Progress() {
  const online = useOnline();
  const { data, isError, error } = useQuery(progressQueryOptions);
  const [hidden, toggleHidden] = useHiddenNumbers();
  const [why, setWhy] = useState<Reason[] | null>(null);

  return (
    <TabPage
      title="Tiến độ"
      actions={
        <GlassButton aria-label={hidden ? "Hiện số" : "Ẩn số"} onClick={toggleHidden}>
          {hidden ? <EyeIcon /> : <EyeOffIcon />}
        </GlassButton>
      }
    >
      {!online || (isError && !(error instanceof ApiError)) ? (
        <Panel>Cần mạng để xem tiến độ.</Panel>
      ) : isError ? (
        <Panel>{failureText(error, "Không tải được tiến độ.")}</Panel>
      ) : data ? (
        <>
          <WeekSummary
            verdict={data.verdict}
            check={data.weekCheck}
            rate={data.ratePctPerWeek}
            hidden={hidden}
          />
          <Section id="tien-do-can-nang" title="Cân nặng">
            <div className={CARD}>
              {hidden ? (
                <p className="t-sub text-text-2">Đã ẩn số cân nặng.</p>
              ) : (
                <WeightBody data={data} />
              )}
            </div>
            {!hidden && (
              <LinkRow className="mt-3" onClick={() => setWhy(pick(data.reasons, WEIGHT_WHY))}>
                Tìm hiểu thêm về cân nặng trung bình
              </LinkRow>
            )}
          </Section>
          <Section id="tien-do-tuan-qua" title="Tuần qua">
            <div className={CARD}>
              <WeekCheckBody check={data.weekCheck} />
            </div>
          </Section>
          {/* What was eaten is not a body number, so "Ẩn số" leaves it shown. */}
          <Section id="tien-do-an-uong" title="Ăn uống từng ngày">
            <div className={CARD}>
              <FoodCalendar fallback={data.foodDays} />
            </div>
          </Section>
          <Section id="tien-do-co-the" title="Chỉ số cơ thể">
            <div className={CARD}>
              {hidden ? (
                <p className="t-sub text-text-2">Đã ẩn chỉ số cơ thể.</p>
              ) : (
                <>
                  <BodyGauges data={data} />
                  <BmiChart data={data} />
                  <WaistBody data={data} />
                </>
              )}
            </div>
            {!hidden && (
              <LinkRow className="mt-3" onClick={() => setWhy(pick(data.reasons, BODY_WHY))}>
                Tìm hiểu thêm về BMI và vòng eo
              </LinkRow>
            )}
          </Section>
          <Girths />
          {/* Strength numbers are not body numbers, so "Ẩn số" leaves them shown. */}
          <Section id="tien-do-suc-manh" title="Sức mạnh">
            <div className={CARD}>
              {data.lifts.length === 0 ? (
                <p className="t-sub">Tập vài buổi có bài chính để thấy sức mạnh tăng thế nào.</p>
              ) : (
                <p className="t-foot text-text-2">
                  Sức nâng tối đa (ước tính) là mức tạ bạn có thể nâng đúng 1 lần. Forge tính từ các
                  hiệp bạn ghi, không cần thử tạ nặng.
                </p>
              )}
              <div className="divide-y divide-separator">
                {data.lifts.map((lift) => (
                  <Lift
                    key={lift.exerciseId}
                    lift={lift}
                    onWhy={() => setWhy([...(lift.next?.reasons ?? []), lift.reason])}
                  />
                ))}
              </div>
              <p className="mt-3 t-sub">
                {`Với trình độ của bạn, sức nâng thường tăng khoảng ${E1RM_GAIN_PCT_4W[data.level].map(formatNumberVi).join("–")}% mỗi 4 tuần nếu tập đều. Mỗi người một khác.`}
                {data.goal === "lose" && " Khi đang giảm cân, giữ được mức tạ đã là tốt."}
              </p>
            </div>
            <LinkRow className="mt-3" onClick={() => setWhy(pick(data.reasons, STRENGTH_WHY))}>
              Tìm hiểu thêm về sức mạnh
            </LinkRow>
          </Section>
        </>
      ) : (
        <Panel role="status">Đang tải…</Panel>
      )}
      {why && <WhySheet reasons={why} onClose={() => setWhy(null)} />}
    </TabPage>
  );
}

/** A card of a section: the card colour, 24px corners, 16px padding. */
const CARD = "mx-[var(--margin)] rounded-3xl bg-card p-4";

function WeightBody({ data }: { data: ProgressView }) {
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
        {lastWeighIn.day === today ? "Hôm nay" : `Lần cân gần nhất · ${ddmm(lastWeighIn.day)}`}
      </p>
      <p>
        <span className="t-metric-xl text-body-text">{kg(lastWeighIn.kg)}</span>
        <span className="ml-1 t-head text-body-text">kg</span>
      </p>
      {lastWeighIn.status === "excluded" && (
        <p className="t-sub text-text-2">Chưa tính vào trung bình.</p>
      )}
    </div>
  );
  if (!last)
    return (
      <>
        {head}
        <p className="mt-2 t-sub">Cần 3 lần cân để có cân nặng trung bình.</p>
      </>
    );
  // x = days since the first point on the chart (weigh-ins start before the average does).
  const days = [trend[0]?.day ?? last.day, ...weighIns.map((w) => w.day)].sort();
  // At least the last four weeks up to today, as Health draws a month: a lone weigh-in sits at
  // its date inside a real time axis instead of floating alone in an empty box.
  const end = [today, days.at(-1) ?? today].sort().at(-1) ?? today;
  const origin = [days[0] ?? end, addDays(end, -27)].sort()[0] ?? end;
  const x = (day: string) => daysBetween(origin, day);
  // A date every week back from the end, oldest first.
  const ticks: string[] = [];
  for (let d = end; d >= origin; d = addDays(d, -7)) ticks.unshift(d);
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
        <span className="font-semibold">
          {"Cân nặng trung bình "}
          <span className="text-body-text">{`${kg(last.kg)} kg`}</span>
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
      <div className="mt-3">
        <LineChart
          label="Biểu đồ cân nặng 12 tuần"
          tone="weight"
          line={trend.map((t) => ({ x: x(t.day), y: t.kg, restart: t.restart }))}
          restartLabel={restart && `Tính lại từ ${kg(restart.kg)} kg`}
          dots={weighIns.map((w) => ({ x: x(w.day), y: w.kg, muted: w.status === "excluded" }))}
          band={band}
          xDomain={[0, Math.max(x(end), band.at(-1)?.x ?? 0)]}
          yAxis={{ minSpan: 2, format: (v) => kg(v) }}
          xTicks={ticks.map((day) => ({ x: x(day), label: ddmm(day) }))}
        />
      </div>
      <p className="mt-1 t-foot text-text-2">
        {band.length > 0
          ? "Số bên phải: kg · Chấm: từng lần cân · Đường: cân nặng trung bình · Vùng mờ: nơi cân nặng có thể tới sau 8 tuần"
          : "Số bên phải: kg · Chấm: từng lần cân · Đường: cân nặng trung bình"}
      </p>
      <p className="mt-2 t-sub">
        {eight
          ? `Nếu bám chỉ tiêu, sau 8 tuần cân nặng trung bình có thể ở khoảng ${kg(eight.low)}–${kg(eight.high)} kg.`
          : projectionHeld
            ? HELD[projectionHeld]
            : NO_PROJECTION}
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
      <p className="t-metric text-body-text">{formatNumberVi(value)}</p>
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
              {formatNumberVi(edge)}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/**
 * BMI along the average weight, under the gauges: the line in the body colour over a shaded band
 * for the normal range Forge's bands use (18,5–22,9), on the weight chart's time axis.
 */
function BmiChart({ data }: { data: ProgressView }) {
  const { trend, body } = data;
  if (trend.length < 2) return null;
  const today = localDate(new Date());
  const m2 = (body.heightCm / 100) ** 2;
  const end = [today, trend.at(-1)?.day ?? today].sort().at(-1) ?? today;
  const origin = [trend[0]?.day ?? end, addDays(end, -27)].sort()[0] ?? end;
  const x = (day: string) => daysBetween(origin, day);
  const ticks: string[] = [];
  for (let d = end; d >= origin; d = addDays(d, -7)) ticks.unshift(d);
  const normal = { low: 18.5, high: 22.9 };
  return (
    <div className="mt-4">
      <p className="t-foot font-semibold text-text-2">BMI theo cân nặng trung bình</p>
      <LineChart
        label="Biểu đồ BMI theo cân nặng trung bình"
        tone="weight"
        line={trend.map((t) => ({
          x: x(t.day),
          y: Math.round((t.kg / m2) * 10) / 10,
          restart: t.restart,
        }))}
        band={[
          { x: 0, ...normal },
          { x: x(end), ...normal },
        ]}
        xDomain={[0, x(end)]}
        yAxis={{ minSpan: 2, format: (v) => formatNumberVi(v) }}
        xTicks={ticks.map((day) => ({ x: x(day), label: ddmm(day) }))}
      />
      <p className="mt-1 t-foot text-text-2">
        Vùng mờ: BMI bình thường cho người Việt (18,5–22,9).
      </p>
    </div>
  );
}

function BodyGauges({ data }: { data: ProgressView }) {
  const { bmi, bmiBand, whtr } = data.body;
  return (
    <div className="mt-1 grid grid-cols-2 gap-3">
      <Gauge
        label="BMI"
        value={bmi}
        level={BMI_BAND_VI[bmiBand]}
        min={15}
        max={30}
        // The Asian cut-offs Forge's bands use (WHO 2004): 18,5 / 23 / 25, plus Forge's own
        // "BMI thấp" stretch 18,5–20 where a cut is held at maintenance.
        stops={[
          [18.5, "bg-zone-low"],
          [20, "bg-zone-lowish"],
          [23, "bg-zone-ok"],
          [25, "bg-zone-watch"],
          [30, "bg-zone-high"],
        ]}
      />
      {whtr === null ? (
        <div className="t-sub">
          <p className="t-foot font-semibold text-text-2">Eo/chiều cao</p>
          <p className="mt-1">Đo vòng eo để xem tỉ lệ eo/chiều cao.</p>
        </div>
      ) : (
        <Gauge
          label="Eo/chiều cao"
          value={whtr}
          level={whtr < 0.5 ? "dưới 0,5: tốt" : "nên dưới 0,5"}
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
      {`Vòng eo ${formatNumberVi(waistCm)} cm (${waistDay === null ? "lúc bắt đầu" : `đo ngày ${ddmm(waistDay)}`})`}
    </p>
  );
}

/**
 * "Số đo": each site's latest value and its change over 4 weeks in words; a tap opens its history.
 * Sites never measured stay listed, so the list says what is left to measure.
 */
function Girths() {
  const { data, isError } = useQuery(bodyQueryOptions);
  const [hidden] = useHiddenNumbers();
  const navigate = useNavigate();
  const [open, setOpen] = useState<GirthReading | null>(null);
  return (
    <Section id="tien-do-so-do" title="Số đo">
      {data?.due && (
        <p className="mb-2 px-[calc(var(--margin)+16px)] t-sub">{dueText(data.cadenceDays)}</p>
      )}
      {data ? (
        <div className="rows">
          {data.readings.map((r) => {
            const inner = (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block">{SITE_VI[r.site]}</span>
                  <span className="block t-foot text-text-2">{girthChange(r, hidden)}</span>
                </span>
                {r.last && (
                  <span className="shrink-0 font-semibold text-body-text">{`${shown(formatNumberVi(r.last.cm), hidden)} cm`}</span>
                )}
              </>
            );
            return (
              <div key={r.site}>
                {r.last ? (
                  <button type="button" className="row" onClick={() => setOpen(r)}>
                    {inner}
                    <ChevronRightIcon className="size-4 shrink-0 text-text-3" />
                  </button>
                ) : (
                  <div className="row">{inner}</div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="px-[calc(var(--margin)+16px)] t-sub text-text-2" role="status">
          {isError ? "Không tải được số đo." : "Đang tải…"}
        </p>
      )}
      <ActionRow className="mt-3" onClick={() => void navigate({ to: "/so-do" })}>
        Nhập số đo
      </ActionRow>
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
  const name = SITE_VI[reading.site];
  const logs = body.series[reading.site];
  const first = logs[0];
  const lastLog = logs.at(-1);
  const x = (day: string) => (first ? daysBetween(first.day, day) : 0);
  const points = logs.map((l) => ({ x: x(l.day), y: l.cm }));
  const cms = logs.map((l) => l.cm);
  return (
    <ModalSheet label={name} onClose={onClose}>
      <div className="max-h-[min(85vh,calc(var(--vvh,100vh)-1rem))] overflow-y-auto pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
        <SheetTitle onClose={onClose}>{name}</SheetTitle>
        <p className="px-4 pt-4 t-body">{girthDetail(reading, hidden)}</p>
        {!hidden && first && lastLog && logs.length >= 2 && (
          <div className="mx-4 mt-4 rounded-3xl bg-sheet-card p-4">
            <LineChart
              label={`Biểu đồ ${name}`}
              tone="weight"
              line={points}
              dots={points}
              yLabels={[
                `${formatNumberVi(Math.min(...cms))} cm`,
                `${formatNumberVi(Math.max(...cms))} cm`,
              ]}
              xTicks={[...new Set([first.day, lastLog.day])].map((day) => ({
                x: x(day),
                label: ddmm(day),
              }))}
            />
            <p className="mt-1 t-foot text-text-2">{`${logs.length} lần đo`}</p>
          </div>
        )}
        <p className="px-4 pt-4 t-foot text-text-2">{SITE_HOW_VI[reading.site]}</p>
      </div>
    </ModalSheet>
  );
}

/** Sessions of a lift before its chart is drawn: one point is a dot, two make a line. */
const CHART_SESSIONS = 2;

function Lift({ lift, onWhy }: { lift: ProgressLift; onWhy: () => void }) {
  const first = lift.points[0];
  const last = lift.points.at(-1);
  const { next } = lift;
  const [photoFailed, setPhotoFailed] = useState(false);
  const photo = imagesFor(lift.exerciseId)[0];
  const missing = CHART_SESSIONS - lift.points.length;
  return (
    <div className="py-3">
      <div className="flex items-start justify-between gap-3">
        {photo && !photoFailed && (
          <img
            src={photo}
            alt=""
            loading="lazy"
            crossOrigin="anonymous"
            width={48}
            height={36}
            className="h-9 w-12 shrink-0 rounded-lg bg-white object-contain"
            onError={() => setPhotoFailed(true)}
          />
        )}
        <h3 className="min-w-0 flex-1 t-head">{lift.nameVi}</h3>
        <button
          type="button"
          className="press-dim -my-2 shrink-0 px-2 py-3 t-sub text-ink"
          aria-label={`Cách Forge tính tạ bài ${lift.nameVi}`}
          onClick={onWhy}
        >
          Cách Forge tính tạ
        </button>
      </div>
      {first && last && (
        <>
          <p>
            <span className="t-metric text-training-text">{kg(last.e1rm)}</span>
            <span className="ml-1 t-sub font-semibold text-training-text">kg</span>
          </p>
          <p className="t-foot text-text-2">Sức nâng tối đa (ước tính)</p>
          {lift.points.length >= 2 ? (
            <LineChart
              label={`Sức nâng tối đa (ước tính) của ${lift.nameVi}`}
              tone="workout"
              line={lift.points.map((p) => ({ x: daysBetween(first.day, p.day), y: p.e1rm }))}
              dots={lift.points.map((p) => ({ x: daysBetween(first.day, p.day), y: p.e1rm }))}
              yLabels={[
                `${kg(Math.min(...lift.points.map((p) => p.e1rm)))} kg`,
                `${kg(Math.max(...lift.points.map((p) => p.e1rm)))} kg`,
              ]}
            />
          ) : (
            // Before the chart: the sessions so far as dots, and how many more it needs.
            <div className="mt-2 flex items-center gap-3">
              <span
                role="img"
                aria-label={`Đã có ${lift.points.length} buổi, cần ${CHART_SESSIONS} buổi để vẽ biểu đồ`}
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
              <span className="t-foot text-text-2">{`Cần thêm ${missing} buổi để vẽ biểu đồ`}</span>
            </div>
          )}
        </>
      )}
      {next && (
        <p className="mt-1 t-sub">
          {next.loadKg === null
            ? "Buổi tới: thử tạ để tìm mức hợp"
            : `Buổi tới: ${kg(next.loadKg)} kg × ${next.reps[0]}–${next.reps[1]} lần`}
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
} satisfies Record<string, Mark>;

export const kcalMark = (kcal: number, target: number): Mark =>
  ({ less: MARK.low, about: MARK.ok, more: MARK.high })[intakeMark(kcal, target)];
export const proteinMark = (g: number, target: number): Mark =>
  g < target * PROTEIN_OK ? MARK.low : MARK.ok;

const WEEKDAY = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const dayLabel = (day: string, today: string) =>
  day === today ? "Hôm nay" : `${WEEKDAY[new Date(`${day}T00:00:00Z`).getUTCDay()]} ${ddmm(day)}`;

/** One figure of a row: "2.390 / 2.580", with the mark after a finished day. */
function Cell({
  value,
  target,
  unit,
  mark,
  tone,
}: {
  value: number;
  target: number;
  unit: string;
  mark: Mark | null;
  /** The figure's colour: its metric's AA shade. */
  tone: "text-nutrition-text" | "text-protein-text";
}) {
  return (
    <span className="flex flex-col items-end">
      <span className="t-sub text-text tabular-nums">
        <span className={`font-semibold ${tone}`}>{numberVi(value)}</span>
        <span className="text-text-2">{` / ${numberVi(target)}${unit}`}</span>
      </span>
      {mark && (
        <span className="flex items-center gap-1.5 t-foot text-text-2">
          <span aria-hidden className={`size-2 rounded-full ${mark.dot}`} />
          {mark.word}
        </span>
      )}
    </span>
  );
}

const WEEK_HEAD = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const monthTitle = (month: string) => `Tháng ${Number(month.slice(5))}, ${month.slice(0, 4)}`;
/** "2026-11" moved by `by` months. */
const shiftMonth = (month: string, by: number) => {
  const [y = 0, m = 1] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
};

/**
 * A day's two small rings against that day's targets: calories outside, protein inside, full at
 * the target and never past it; empty tracks on a day with nothing logged.
 */
function DayRings({ d }: { d: FoodDay }) {
  const S = 30;
  const W = 3.5;
  const c = S / 2;
  const arcs = [
    { r: c - W / 2, share: d.kcal === null ? 0 : d.kcal / d.targetKcal, tone: "text-nutrition" },
    {
      r: c - W / 2 - W - 1,
      share: d.proteinG === null ? 0 : d.proteinG / d.targetProteinG,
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
              strokeOpacity={0.2}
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
    </svg>
  );
}

/** A day in words for the calendar's button: what was eaten against the targets, and the marks. */
function dayWords(d: FoodDay, today: string): string {
  const head = dayLabel(d.day, today);
  if (d.kcal === null || d.proteinG === null) return `${head}: chưa ghi`;
  const judged = d.day !== today;
  const kcal = `${numberVi(d.kcal)} / ${numberVi(d.targetKcal)} kcal${judged ? ` ${kcalMark(d.kcal, d.targetKcal).word}` : ""}`;
  const protein = `${numberVi(Math.round(d.proteinG))} / ${numberVi(d.targetProteinG)} g đạm${judged ? ` ${proteinMark(d.proteinG, d.targetProteinG).word}` : ""}`;
  return `${head}: ${kcal}, ${protein}`;
}

/**
 * "Ăn uống từng ngày" as a month calendar, as Fitness keeps its history: each day a pair of small
 * rings, today circled in the tint, the picked day's numbers under the grid (today and an unlogged
 * day never judged), ‹ › to step through the months. It grows by months, never as a longer list.
 * A month shows the part of Tiến độ's own last 14 days in it until its own days arrive (or offline).
 */
export function FoodCalendar({ fallback }: { fallback: FoodDay[] }) {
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
          aria-label="Tháng trước"
          className="press-dim -ml-2 flex size-11 items-center justify-center text-ink"
          onClick={() => go(-1)}
        >
          <ChevronLeftIcon className="size-5" />
        </button>
        <p className="t-head">{monthTitle(month)}</p>
        <button
          type="button"
          aria-label="Tháng sau"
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
            {w}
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
              aria-label={dayWords(d, today)}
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
              <DayRings d={d} />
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
          {shownDay.kcal === null || shownDay.proteinG === null ? (
            <p className="t-sub text-text-2">Chưa ghi</p>
          ) : (
            <div className="mt-1 flex justify-between gap-3">
              <Cell
                value={shownDay.kcal}
                target={shownDay.targetKcal}
                unit=" kcal"
                tone="text-nutrition-text"
                mark={shownDay.day === today ? null : kcalMark(shownDay.kcal, shownDay.targetKcal)}
              />
              <Cell
                value={Math.round(shownDay.proteinG)}
                target={shownDay.targetProteinG}
                unit=" g đạm"
                tone="text-protein-text"
                mark={
                  shownDay.day === today
                    ? null
                    : proteinMark(shownDay.proteinG, shownDay.targetProteinG)
                }
              />
            </div>
          )}
        </div>
      )}
      {days.every((d) => d.kcal === null) && month === thisMonth ? (
        <p className="mt-3 t-sub">Ghi món ăn ở Hôm nay để thấy mỗi ngày bạn ăn bao nhiêu.</p>
      ) : (
        logged.length > 0 && (
          <p className="mt-3 t-sub">
            {`Trung bình ${logged.length} ngày đã ghi (không tính hôm nay): ${numberVi(avg((d) => d.kcal ?? 0))} kcal và ${numberVi(avg((d) => d.proteinG ?? 0))} g đạm mỗi ngày.`}
          </p>
        )
      )}
      <p className="mt-2 t-foot text-text-2">
        {`Vòng ngoài là calo, vòng trong là đạm, so với chỉ tiêu của ngày đó. Calo "đủ" khi lệch chỉ tiêu không quá ${INTAKE_BAND * 100}%; đạm "đủ" từ ${PROTEIN_OK * 100}% chỉ tiêu trở lên. Ngày "Chưa ghi" không tính là ăn 0 kcal.`}
        {days.some((d) => d.approx) && " Có món là số ước lượng."}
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

// Literal class names, so Tailwind finds them: each row's name in its metric's colour (the colour
// standard in styles.css); steps go with training.
const CHECK_NAME = {
  kcal: "text-nutrition-text",
  protein: "text-protein-text",
  training: "text-training-text",
  sleep: "text-sleep",
} as const;

function CheckRow({
  label,
  tone,
  mark,
  text,
}: {
  label: string;
  tone: keyof typeof CHECK_NAME;
  mark: CheckMark;
  text: string;
}) {
  return (
    <li className="flex min-h-11 items-start gap-3 py-2">
      <span aria-hidden className={`mt-1.5 size-2.5 shrink-0 rounded-full ${CHECK_DOT[mark]}`} />
      <span className="t-sub">
        <span className={`font-semibold ${CHECK_NAME[tone]}`}>{label}</span>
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
  const { kcal, protein, sessions, sleep, steps } = check;
  const stepsDrop =
    steps.avg !== null && steps.prevAvg !== null && steps.prevAvg - steps.avg >= STEPS_DROP;
  const reasons = [
    kcal.mark === "low" && "ăn thiếu calo (hoặc ghi thiếu món)",
    kcal.mark === "high" && "ăn dư calo",
    protein.mark === "low" && "thiếu đạm",
    sessions.mark === "low" && "tập ít buổi hơn kế hoạch",
    sleep.mark === "low" && "ngủ dưới 7 tiếng",
    stepsDrop &&
      `đi lại ít hơn tuần trước (khoảng ${numberVi(Math.abs(steps.diffKcal ?? 0))} kcal mỗi ngày)`,
  ].filter((x): x is string => x !== false);
  const unknown = [
    kcal.mark === "unknown" && "món ăn",
    sleep.mark === "unknown" && "giấc ngủ",
  ].filter((x): x is string => x !== false);
  return (
    <>
      <p className="t-foot text-text-2">7 ngày trước hôm nay.</p>
      <ul className="mt-1 divide-y divide-separator">
        <CheckRow
          label="Calo"
          tone="kcal"
          mark={kcal.mark}
          text={
            kcal.avg === null || kcal.target === null
              ? `Mới ghi món ${check.foodDaysLogged}/7 ngày. Cần ít nhất ${INTAKE_MIN_DAYS} ngày để biết.`
              : `Trung bình ${numberVi(kcal.avg)} / ${numberVi(kcal.target)} kcal mỗi ngày (${check.foodDaysLogged}/7 ngày có ghi): ${kcal.mark === "ok" ? "đủ" : kcal.mark === "low" ? "thiếu" : "dư"}.`
          }
        />
        <CheckRow
          label="Đạm"
          tone="protein"
          mark={protein.mark}
          text={
            protein.avg === null || protein.target === null
              ? "Chưa đủ ngày ghi món để biết."
              : `Trung bình ${numberVi(protein.avg)} / ${numberVi(protein.target)} g mỗi ngày: ${protein.mark === "ok" ? "đủ" : "thiếu"}.`
          }
        />
        <CheckRow
          label="Buổi tập"
          tone="training"
          mark={sessions.mark}
          text={`Đã tập ${sessions.done} ngày, kế hoạch ${sessions.planned} buổi mỗi tuần (2 buổi trong 1 ngày tính 1): ${sessions.mark === "ok" ? "đủ" : sessions.mark === "low" ? "thiếu" : `có ${check.flaggedDays} ngày ốm hoặc đi xa nên Forge không tính là thiếu`}.`}
        />
        <CheckRow
          label="Giấc ngủ"
          tone="sleep"
          mark={sleep.mark}
          text={
            sleep.avgMinutes === null
              ? `Mới ghi ${sleep.nights}/7 đêm. Cần ít nhất ${SLEEP_MIN_NIGHTS} đêm để biết.`
              : `Trung bình ${hoursVi(sleep.avgMinutes)} mỗi đêm (${sleep.nights}/7 đêm có ghi): ${sleep.mark === "ok" ? "đủ" : "thiếu"}.`
          }
        />
        <CheckRow
          label="Bước chân"
          tone="training"
          mark={steps.avg === null ? "unknown" : stepsDrop ? "low" : "ok"}
          text={
            steps.avg === null
              ? "Chưa ghi tuần này. Lấy số trung bình mỗi ngày trong app Sức khỏe, ghi ở nút + của Hôm nay."
              : steps.prevAvg === null
                ? `Trung bình ${numberVi(steps.avg)} bước mỗi ngày.`
                : `Trung bình ${numberVi(steps.avg)} bước mỗi ngày, tuần trước ${numberVi(steps.prevAvg)}${steps.diffKcal ? ` (${steps.diffKcal > 0 ? "đốt thêm" : "đốt ít hơn"} khoảng ${numberVi(Math.abs(steps.diffKcal))} kcal mỗi ngày)` : ""}.`
          }
        />
      </ul>
      {check.flaggedDays > 0 && (
        <p className="mt-2 t-sub text-text-2">{`Có ${check.flaggedDays} ngày bạn đánh dấu ốm hoặc đi xa: Forge không dùng số cân các ngày đó để chỉnh calo.`}</p>
      )}
      <p className="mt-3 t-sub">
        {reasons.length > 0
          ? `Nếu cân nặng hay sức nâng chưa đi đúng hướng, lý do có thể là: ${reasons.join(", ")}.`
          : unknown.length > 0
            ? `Ghi thêm ${unknown.join(" và ")} để Forge chỉ ra được lý do khi chưa tiến bộ.`
            : "Tuần qua bạn làm đủ cả. Nếu cân vẫn đứng, Forge tự chỉnh calo ở lần kiểm tra mỗi tuần."}
      </p>
      <p className="mt-2 t-foot text-text-2">
        {`Calo "đủ" khi lệch chỉ tiêu không quá ${INTAKE_BAND * 100}%, đạm từ ${PROTEIN_OK * 100}% chỉ tiêu, buổi tập khi thiếu không quá 1 buổi so với kế hoạch, giấc ngủ từ ${SLEEP_OK_MINUTES / 60} tiếng mỗi đêm (khuyến nghị của Hội Y học Giấc ngủ Mỹ). Bước chân: đi bộ đốt thêm khoảng 0,5 kcal mỗi kg cho mỗi km (ACSM); Forge nêu khi số bước giảm từ 2.000 bước mỗi ngày. Người ghi món thường ghi thiếu calo, nên "thiếu" có thể là quên ghi; cân nặng mới là số Forge dùng để chỉnh calo. Ngủ ít khi đang ăn ít hơn mức giữ cân làm giảm ít mỡ hơn và mất cơ nhiều hơn (Nedeltcheva 2010).`}
      </p>
    </>
  );
}
