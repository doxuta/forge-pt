import { imagesFor } from "@forge/content";
import {
  addDays,
  type BmiBand,
  daysBetween,
  E1RM_GAIN_PCT_4W,
  formatNumberVi,
  localDate,
  type ProgressLift,
  type ProgressView,
  type Reason,
  WAIST,
} from "@forge/engine";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { EyeIcon, EyeOffIcon } from "../components/icons.tsx";
import { LineChart } from "../components/LineChart.tsx";
import { TabPage } from "../components/TabPage.tsx";
import { ActionRow, GlassButton, LinkRow, Panel, Section } from "../components/ui.tsx";
import { ddmm, WaistSheet } from "../components/WaistSheet.tsx";
import { averageNote, rateWords } from "../components/WeightCard.tsx";
import { WhySheet } from "../components/WhySheet.tsx";
import { flushOutbox } from "../data/outbox.ts";
import { ApiError, api, failureText } from "../lib/api.ts";
import { useHiddenNumbers } from "../lib/hideNumbers.ts";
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
  const [measuring, setMeasuring] = useState(false);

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
          <Section id="tien-do-co-the" title="Chỉ số cơ thể">
            <div className={CARD}>
              {hidden ? (
                <p className="t-sub text-text-2">Đã ẩn chỉ số cơ thể.</p>
              ) : (
                <>
                  <BodyGauges data={data} />
                  <WaistBody data={data} />
                </>
              )}
            </div>
            {!hidden && (
              <LinkRow className="mt-3" onClick={() => setWhy(pick(data.reasons, BODY_WHY))}>
                Tìm hiểu thêm về BMI và vòng eo
              </LinkRow>
            )}
            <ActionRow className="mt-3" onClick={() => setMeasuring(true)}>
              Đo vòng eo
            </ActionRow>
          </Section>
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
      {measuring && <WaistSheet onClose={() => setMeasuring(false)} />}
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
        <span className="t-metric-xl">{kg(lastWeighIn.kg)}</span>
        <span className="ml-1 t-head text-text-2">kg</span>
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
        <span className="font-semibold">{`Cân nặng trung bình ${kg(last.kg)} kg`}</span>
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
      <p className="t-metric">{formatNumberVi(value)}</p>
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
  const { waist } = data;
  const first = waist[0];
  const due = waistDay === null || daysBetween(waistDay, localDate(new Date())) >= WAIST.remindDays;
  return (
    <div className="mt-3 space-y-1 t-sub">
      {waistCm !== null && (
        <p>
          {`Vòng eo ${formatNumberVi(waistCm)} cm (${waistDay === null ? "lúc bắt đầu" : `đo ngày ${ddmm(waistDay)}`})`}
        </p>
      )}
      {due && <p className="text-text-2">Đã đến lúc đo lại vòng eo.</p>}
      {first && waist.length >= 2 && (
        <LineChart
          label="Biểu đồ vòng eo"
          tone="weight"
          line={waist.map((w) => ({ x: daysBetween(first.day, w.day), y: w.cm }))}
          dots={waist.map((w) => ({ x: daysBetween(first.day, w.day), y: w.cm }))}
          yLabels={[
            `${formatNumberVi(Math.min(...waist.map((w) => w.cm)))} cm`,
            `${formatNumberVi(Math.max(...waist.map((w) => w.cm)))} cm`,
          ]}
        />
      )}
    </div>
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
          className="-my-2 shrink-0 px-2 py-3 t-sub text-ink"
          aria-label={`Cách Forge tính tạ bài ${lift.nameVi}`}
          onClick={onWhy}
        >
          Cách Forge tính tạ
        </button>
      </div>
      {first && last && (
        <>
          <p>
            <span className="t-metric">{kg(last.e1rm)}</span>
            <span className="ml-1 t-sub font-semibold text-text-2">kg</span>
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
