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
import { createFileRoute, Link } from "@tanstack/react-router";
import { Block, Navbar, Page } from "konsta/react";
import { useState } from "react";
import { LineChart } from "../components/LineChart.tsx";
import { useOnline } from "../components/OfflineBadge.tsx";
import { ddmm, WaistSheet } from "../components/WaistSheet.tsx";
import { WhySheet } from "../components/WhySheet.tsx";
import { flushOutbox } from "../data/outbox.ts";
import { ApiError, api, failureText } from "../lib/api.ts";
import { useHiddenNumbers } from "../lib/hideNumbers.ts";

export const progressQueryOptions = queryOptions({
  queryKey: ["progress"],
  queryFn: async () => {
    // Push a just-finished session first, so its e1RM and the next target count it.
    await flushOutbox().catch(() => {});
    return api<ProgressView>("/api/progress");
  },
  retry: false,
});

export const Route = createFileRoute("/_app/tien-do")({ component: Progress });

const LINK_BUTTON = "block min-h-11 w-full py-2 text-center text-accent underline";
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
const kg = (x: number) => formatNumberVi(Math.round(x * 10) / 10);
const pick = (reasons: Reason[], ids: string[]) => reasons.filter((r) => ids.includes(r.ruleId));

function Progress() {
  const online = useOnline();
  const { data, isError, error } = useQuery(progressQueryOptions);
  const [hidden, toggleHidden] = useHiddenNumbers();
  const [why, setWhy] = useState<Reason[] | null>(null);
  const [measuring, setMeasuring] = useState(false);

  return (
    <Page>
      <Navbar title={<h1>Tiến độ</h1>} />
      {!online || (isError && !(error instanceof ApiError)) ? (
        <Block>Cần mạng để xem tiến độ.</Block>
      ) : isError ? (
        <Block>{failureText(error, "Không tải được tiến độ.")}</Block>
      ) : data ? (
        <>
          <Block>
            <button type="button" className={LINK_BUTTON} onClick={toggleHidden}>
              {hidden ? "Hiện số" : "Ẩn số"}
            </button>
          </Block>
          <Block>
            <section aria-label="Cân nặng" className="space-y-2">
              <h2 className="text-lg font-semibold">Cân nặng</h2>
              {hidden ? (
                <p>Đã ẩn số cân nặng.</p>
              ) : (
                <WeightBody data={data} onWhy={() => setWhy(pick(data.reasons, WEIGHT_WHY))} />
              )}
            </section>
          </Block>
          <Block>
            <section aria-label="Chỉ số cơ thể" className="space-y-2">
              <h2 className="text-lg font-semibold">Chỉ số cơ thể</h2>
              {hidden ? (
                <p>Đã ẩn chỉ số cơ thể.</p>
              ) : (
                <>
                  <p>{`BMI ${formatNumberVi(data.body.bmi)} (${BMI_BAND_VI[data.body.bmiBand]})`}</p>
                  <p>
                    {data.body.whtr === null
                      ? "Đo vòng eo để xem tỉ lệ eo/chiều cao."
                      : `Eo/chiều cao ${formatNumberVi(data.body.whtr)} (nên dưới 0,5)`}
                  </p>
                  <WaistBody data={data} />
                  <button
                    type="button"
                    className={LINK_BUTTON}
                    onClick={() => setWhy(pick(data.reasons, BODY_WHY))}
                  >
                    Vì sao các chỉ số này?
                  </button>
                </>
              )}
              <button type="button" className={LINK_BUTTON} onClick={() => setMeasuring(true)}>
                Đo vòng eo
              </button>
            </section>
          </Block>
          <Block>
            {/* Strength numbers are not body numbers, so "Ẩn số" leaves them shown. */}
            <section aria-label="Sức mạnh" className="space-y-2">
              <h2 className="text-lg font-semibold">Sức mạnh</h2>
              {data.lifts.length === 0 && (
                <p>Tập vài buổi có bài chính để thấy xu hướng sức mạnh.</p>
              )}
              {data.lifts.map((lift) => (
                <Lift
                  key={lift.exerciseId}
                  lift={lift}
                  onWhy={() => setWhy([...(lift.next?.reasons ?? []), lift.reason])}
                />
              ))}
              <p>
                {`Dải tham khảo với trình độ của bạn: e1RM tăng ${E1RM_GAIN_PCT_4W[data.level].map(formatNumberVi).join("–")}% mỗi 4 tuần nếu tập đều; mỗi người một khác.`}
                {data.goal === "lose" && " Khi đang giảm cân, giữ được mức tạ đã là kết quả tốt."}
              </p>
              <button
                type="button"
                className={LINK_BUTTON}
                onClick={() => setWhy(pick(data.reasons, STRENGTH_WHY))}
              >
                Vì sao kỳ vọng này?
              </button>
            </section>
          </Block>
        </>
      ) : (
        <Block role="status">Đang tải…</Block>
      )}
      <Block>
        <Link to="/" className="block min-h-11 py-2 text-center text-accent underline">
          Về màn Hôm nay
        </Link>
      </Block>
      {measuring && <WaistSheet onClose={() => setMeasuring(false)} />}
      {why && <WhySheet reasons={why} onClose={() => setWhy(null)} />}
    </Page>
  );
}

function WeightBody({ data, onWhy }: { data: ProgressView; onWhy: () => void }) {
  const { weighIns, trend, rateKgPerWeek: rate, projection } = data;
  const last = trend.at(-1);
  if (!last) return <p>Cần 3 lần cân để có xu hướng.</p>;
  // x = days since the first point on the chart (weigh-ins start before the trend does).
  const days = [trend[0]?.day ?? last.day, ...weighIns.map((w) => w.day)].sort();
  const origin = days[0] ?? last.day;
  const x = (day: string) => daysBetween(origin, day);
  // The band opens at the last trend point so it continues the line instead of floating a week out.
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
  return (
    <>
      <p>
        {`Cân xu hướng ${kg(last.kg)} kg`}
        {rate !== null &&
          (Math.abs(rate) < 0.01
            ? ", gần như không đổi"
            : `, ${rate < 0 ? "giảm" : "tăng"} ${formatNumberVi(Math.abs(rate))} kg mỗi tuần`)}
      </p>
      <LineChart
        label="Biểu đồ cân nặng 12 tuần"
        line={trend.map((t) => ({ x: x(t.day), y: t.kg }))}
        dots={weighIns.map((w) => ({ x: x(w.day), y: w.kg, muted: w.status === "excluded" }))}
        band={band}
        yLabels={[`${kg(Math.min(...ys))} kg`, `${kg(Math.max(...ys))} kg`]}
      />
      <p className="text-sm">
        {band.length > 0
          ? "Chấm: các lần cân · đường: cân xu hướng · vùng mờ: dự báo 8 tuần tới."
          : "Chấm: các lần cân · đường: cân xu hướng."}
      </p>
      <p>
        {eight
          ? `Nếu bám chỉ tiêu, sau 8 tuần cân xu hướng có thể ở khoảng ${kg(eight.low)}–${kg(eight.high)} kg.`
          : "Chưa có dự báo: Forge chỉ dự báo khi đang dùng mức duy trì học từ ít nhất 3 tuần cân đều, và chỉ tiêu không bị giữ vì sàng lọc hay vì đang chờ bạn kiểm tra lại."}
      </p>
      <button type="button" className={LINK_BUTTON} onClick={onWhy}>
        Vì sao cân xu hướng?
      </button>
    </>
  );
}

function WaistBody({ data }: { data: ProgressView }) {
  const { waistCm, waistDay } = data.body;
  const { waist } = data;
  const first = waist[0];
  const due = waistDay === null || daysBetween(waistDay, localDate(new Date())) >= WAIST.remindDays;
  return (
    <>
      {waistCm !== null && (
        <p>
          {`Vòng eo ${formatNumberVi(waistCm)} cm (${waistDay === null ? "số lúc đăng ký" : `đo ngày ${ddmm(waistDay)}`})`}
        </p>
      )}
      {due && <p>Đã đến lúc đo lại vòng eo.</p>}
      {first && waist.length >= 2 && (
        <LineChart
          label="Biểu đồ vòng eo"
          line={waist.map((w) => ({ x: daysBetween(first.day, w.day), y: w.cm }))}
          dots={waist.map((w) => ({ x: daysBetween(first.day, w.day), y: w.cm }))}
          yLabels={[
            `${formatNumberVi(Math.min(...waist.map((w) => w.cm)))} cm`,
            `${formatNumberVi(Math.max(...waist.map((w) => w.cm)))} cm`,
          ]}
        />
      )}
    </>
  );
}

function Lift({ lift, onWhy }: { lift: ProgressLift; onWhy: () => void }) {
  const first = lift.points[0];
  const last = lift.points.at(-1);
  const { next } = lift;
  return (
    <div className="space-y-1">
      {first && last && (
        <>
          <p>{`${lift.nameVi}: e1RM gần nhất ${kg(last.e1rm)} kg`}</p>
          {lift.points.length >= 2 ? (
            <LineChart
              label={`Xu hướng e1RM ${lift.nameVi}`}
              line={lift.points.map((p) => ({ x: daysBetween(first.day, p.day), y: p.e1rm }))}
              dots={lift.points.map((p) => ({ x: daysBetween(first.day, p.day), y: p.e1rm }))}
              yLabels={[
                `${kg(Math.min(...lift.points.map((p) => p.e1rm)))} kg`,
                `${kg(Math.max(...lift.points.map((p) => p.e1rm)))} kg`,
              ]}
            />
          ) : (
            <p>Cần thêm buổi tập bài này để vẽ xu hướng.</p>
          )}
        </>
      )}
      {next && (
        <p>
          {next.loadKg === null
            ? "Buổi tới: hiệu chỉnh mức tạ"
            : `Buổi tới: ${kg(next.loadKg)} kg × ${next.reps[0]}–${next.reps[1]} lần`}
        </p>
      )}
      <button
        type="button"
        className={LINK_BUTTON}
        aria-label={`Vì sao? – ${lift.nameVi}`}
        onClick={onWhy}
      >
        Vì sao?
      </button>
    </div>
  );
}
