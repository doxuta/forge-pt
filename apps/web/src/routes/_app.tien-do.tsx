import { imagesFor } from "@forge/content";
import {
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
import { DumbbellIcon, EyeIcon, EyeOffIcon, RulerIcon, ScaleIcon } from "../components/icons.tsx";
import { LineChart } from "../components/LineChart.tsx";
import { TabPage } from "../components/TabPage.tsx";
import { CardHeader, Panel } from "../components/ui.tsx";
import { ddmm, WaistSheet } from "../components/WaistSheet.tsx";
import { averageNote, rateWords } from "../components/WeightCard.tsx";
import { WhySheet } from "../components/WhySheet.tsx";
import { flushOutbox } from "../data/outbox.ts";
import { ApiError, api, failureText } from "../lib/api.ts";
import { LINK_BUTTON } from "../lib/classes.ts";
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
    <TabPage title="Tiến độ">
      {!online || (isError && !(error instanceof ApiError)) ? (
        <Panel>Cần mạng để xem tiến độ.</Panel>
      ) : isError ? (
        <Panel>{failureText(error, "Không tải được tiến độ.")}</Panel>
      ) : data ? (
        <>
          <Panel aria-labelledby="tien-do-can-nang">
            <CardHeader
              id="tien-do-can-nang"
              Icon={ScaleIcon}
              tone="weight"
              title="Cân nặng"
              action={
                <button
                  type="button"
                  className="-mr-2 flex min-h-11 items-center gap-1.5 rounded-full px-2 text-[15px] text-ink"
                  onClick={toggleHidden}
                >
                  {hidden ? <EyeIcon className="size-5" /> : <EyeOffIcon className="size-5" />}
                  {hidden ? "Hiện số" : "Ẩn số"}
                </button>
              }
            />
            {hidden ? (
              <p className="text-[15px] text-text-2">Đã ẩn số cân nặng.</p>
            ) : (
              <WeightBody data={data} onWhy={() => setWhy(pick(data.reasons, WEIGHT_WHY))} />
            )}
          </Panel>
          <Panel aria-labelledby="tien-do-co-the">
            <CardHeader id="tien-do-co-the" Icon={RulerIcon} tone="protein" title="Chỉ số cơ thể" />
            {hidden ? (
              <p className="text-[15px] text-text-2">Đã ẩn chỉ số cơ thể.</p>
            ) : (
              <>
                <BodyGauges data={data} />
                <WaistBody data={data} />
                <button
                  type="button"
                  className={LINK_BUTTON}
                  onClick={() => setWhy(pick(data.reasons, BODY_WHY))}
                >
                  Tìm hiểu thêm về BMI và vòng eo
                </button>
              </>
            )}
            <button type="button" className={LINK_BUTTON} onClick={() => setMeasuring(true)}>
              Đo vòng eo
            </button>
          </Panel>
          {/* Strength numbers are not body numbers, so "Ẩn số" leaves them shown. */}
          <Panel aria-labelledby="tien-do-suc-manh">
            <CardHeader id="tien-do-suc-manh" Icon={DumbbellIcon} tone="workout" title="Sức mạnh" />
            {data.lifts.length === 0 ? (
              <p className="text-[15px]">
                Tập vài buổi có bài chính để thấy sức mạnh tăng thế nào.
              </p>
            ) : (
              <p className="text-[13px] leading-[18px] text-text-2">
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
            <p className="mt-3 text-[15px] leading-5">
              {`Với trình độ của bạn, sức nâng thường tăng khoảng ${E1RM_GAIN_PCT_4W[data.level].map(formatNumberVi).join("–")}% mỗi 4 tuần nếu tập đều. Mỗi người một khác.`}
              {data.goal === "lose" && " Khi đang giảm cân, giữ được mức tạ đã là tốt."}
            </p>
            <button
              type="button"
              className={LINK_BUTTON}
              onClick={() => setWhy(pick(data.reasons, STRENGTH_WHY))}
            >
              Tìm hiểu thêm về sức mạnh
            </button>
          </Panel>
        </>
      ) : (
        <Panel role="status">Đang tải…</Panel>
      )}
      {measuring && <WaistSheet onClose={() => setMeasuring(false)} />}
      {why && <WhySheet reasons={why} onClose={() => setWhy(null)} />}
    </TabPage>
  );
}

function WeightBody({ data, onWhy }: { data: ProgressView; onWhy: () => void }) {
  const { weighIns, trend, rateKgPerWeek, projection, projectionHeld } = data;
  const lastWeighIn = weighIns.at(-1);
  const last = trend.at(-1);
  const today = localDate(new Date());
  const head = lastWeighIn && (
    <div>
      <p className="text-[13px] leading-[18px] font-semibold text-text-2">
        {lastWeighIn.day === today ? "Hôm nay" : `Lần cân gần nhất · ${ddmm(lastWeighIn.day)}`}
      </p>
      <p>
        <span className="font-rounded text-[34px] leading-10 font-bold text-weight tabular-nums">
          {kg(lastWeighIn.kg)}
        </span>
        <span className="ml-1 text-[17px] font-semibold text-text-2">kg</span>
      </p>
      {lastWeighIn.status === "excluded" && (
        <p className="text-[15px] text-text-2">Chưa tính vào trung bình.</p>
      )}
    </div>
  );
  if (!last)
    return (
      <>
        {head}
        <p className="mt-2 text-[15px]">Cần 3 lần cân để có cân nặng trung bình.</p>
      </>
    );
  // x = days since the first point on the chart (weigh-ins start before the average does).
  const days = [trend[0]?.day ?? last.day, ...weighIns.map((w) => w.day)].sort();
  const origin = days[0] ?? last.day;
  const x = (day: string) => daysBetween(origin, day);
  // The band opens at the last point of the average so it continues the line instead of floating
  // a week out.
  const band = projection?.length
    ? [
        { x: x(last.day), low: last.kg, high: last.kg },
        ...projection.map((p) => ({ x: x(last.day) + 7 * p.weeks, low: p.low, high: p.high })),
      ]
    : [];
  const ys = [...weighIns.map((w) => w.kg), ...trend.map((t) => t.kg)].concat(
    band.flatMap((b) => [b.low, b.high]),
  );
  const eight = projection?.find((p) => p.weeks === 8);
  const restart = trend.findLast((t) => t.restart);
  const rate = rateWords(rateKgPerWeek, false);
  return (
    <>
      {head}
      <p className="mt-2 text-[15px] leading-5">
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
      <p className="mt-1 text-[13px] leading-[18px] text-text-2">
        {averageNote(weighIns, today, false)}
      </p>
      <div className="mt-3">
        <LineChart
          label="Biểu đồ cân nặng 12 tuần"
          tone="weight"
          line={trend.map((t) => ({ x: x(t.day), y: t.kg, restart: t.restart }))}
          restartLabel={restart && `Tính lại từ ${kg(restart.kg)} kg`}
          dots={weighIns.map((w) => ({ x: x(w.day), y: w.kg, muted: w.status === "excluded" }))}
          band={band}
          yLabels={[`${kg(Math.min(...ys))} kg`, `${kg(Math.max(...ys))} kg`]}
          xTicks={[...new Set([origin, days.at(-1) ?? last.day])].map((day) => ({
            x: x(day),
            label: ddmm(day),
          }))}
        />
      </div>
      <p className="mt-1 text-[13px] leading-[18px] text-text-2">
        {band.length > 0
          ? "Chấm: từng lần cân · Đường: cân nặng trung bình · Vùng mờ: nơi cân nặng có thể tới sau 8 tuần"
          : "Chấm: từng lần cân · Đường: cân nặng trung bình"}
      </p>
      <p className="mt-2 text-[15px] leading-5">
        {eight
          ? `Nếu bám chỉ tiêu, sau 8 tuần cân nặng trung bình có thể ở khoảng ${kg(eight.low)}–${kg(eight.high)} kg.`
          : projectionHeld
            ? HELD[projectionHeld]
            : NO_PROJECTION}
      </p>
      <button type="button" className={LINK_BUTTON} onClick={onWhy}>
        Tìm hiểu thêm về cân nặng trung bình
      </button>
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
  marker,
}: {
  label: string;
  value: number;
  level: string;
  min: number;
  max: number;
  /** Upper edges of the scale's parts, each with its colour class. */
  stops: Array<[edge: number, colour: string]>;
  /** A line on the scale, e.g. the 0.5 to stay under. */
  marker?: number;
}) {
  const at = (v: number) =>
    `${Math.round(((Math.min(Math.max(v, min), max) - min) / (max - min)) * 1000) / 10}%`;
  let from = min;
  return (
    <div className="rounded-2xl bg-card-2 p-3">
      <p className="text-[13px] font-semibold text-text-2">{label}</p>
      <p className="font-rounded text-[28px] leading-8 font-bold tabular-nums">
        {formatNumberVi(value)}
      </p>
      <p className="text-[15px] leading-5">{level}</p>
      <div aria-hidden="true" className="relative mt-3 h-2">
        <div className="flex h-full gap-0.5 overflow-hidden rounded-full">
          {stops.map(([edge, colour]) => {
            const width = ((Math.min(edge, max) - from) / (max - min)) * 100;
            from = Math.min(edge, max);
            return (
              <span key={edge} className={`h-full ${colour}`} style={{ width: `${width}%` }} />
            );
          })}
        </div>
        {marker !== undefined && (
          <span
            className="absolute -top-1 h-4 w-0.5 rounded-full bg-text-2"
            style={{ left: at(marker) }}
          />
        )}
        <span
          className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-card bg-text"
          style={{ left: at(value) }}
        />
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
        max={35}
        stops={[
          [18.5, "bg-workout/60"],
          [23, "bg-protein"],
          [25, "bg-streak"],
          [35, "bg-kcal"],
        ]}
      />
      {whtr === null ? (
        <div className="rounded-2xl bg-card-2 p-3 text-[15px] leading-5">
          <p className="text-[13px] font-semibold text-text-2">Eo/chiều cao</p>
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
            [0.5, "bg-protein"],
            [0.6, "bg-streak"],
            [0.7, "bg-kcal"],
          ]}
          marker={0.5}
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
    <div className="mt-3 space-y-1 text-[15px] leading-5">
      {waistCm !== null && (
        <p>
          {`Vòng eo ${formatNumberVi(waistCm)} cm (${waistDay === null ? "lúc bắt đầu" : `đo ngày ${ddmm(waistDay)}`})`}
        </p>
      )}
      {due && <p className="text-text-2">Đã đến lúc đo lại vòng eo.</p>}
      {first && waist.length >= 2 && (
        <LineChart
          label="Biểu đồ vòng eo"
          tone="protein"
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
        <h3 className="min-w-0 flex-1 text-[17px] leading-[22px] font-semibold">{lift.nameVi}</h3>
        <button
          type="button"
          className="-my-2 shrink-0 px-2 py-3 text-[15px] text-ink underline"
          aria-label={`Cách Forge tính tạ bài ${lift.nameVi}`}
          onClick={onWhy}
        >
          Cách Forge tính tạ
        </button>
      </div>
      {first && last && (
        <>
          <p>
            <span className="font-rounded text-[28px] leading-8 font-bold text-workout tabular-nums">
              {kg(last.e1rm)}
            </span>
            <span className="ml-1 text-[15px] font-semibold text-text-2">kg</span>
          </p>
          <p className="text-[13px] leading-[18px] text-text-2">Sức nâng tối đa (ước tính)</p>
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
                    className={`size-3 rounded-full ${i < lift.points.length ? "bg-workout" : "border-2 border-workout/40"}`}
                  />
                ))}
              </span>
              <span className="rounded-full bg-workout/12 px-3 py-1 text-[13px] leading-[18px] font-semibold text-text dark:bg-workout/25">
                {`Cần thêm ${missing} buổi để vẽ biểu đồ`}
              </span>
            </div>
          )}
        </>
      )}
      {next && (
        <p className="mt-1 text-[15px] leading-5">
          {next.loadKg === null
            ? "Buổi tới: thử tạ để tìm mức hợp"
            : `Buổi tới: ${kg(next.loadKg)} kg × ${next.reps[0]}–${next.reps[1]} lần`}
        </p>
      )}
    </div>
  );
}
