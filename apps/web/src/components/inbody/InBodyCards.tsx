import { MUSCLE_VI } from "@forge/content";
import {
  daysBetween,
  INBODY,
  type InBodyAdvice,
  type InBodyDraft,
  type InBodyScan,
  type InBodySegment,
  localDate,
} from "@forge/engine";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Actions, ActionsButton, ActionsGroup, ActionsLabel } from "konsta/react";
import { useState } from "react";
import { analysisQueryOptions } from "../../data/analysis.ts";
import { deleteScan, type InBodyPast } from "../../data/inbody.ts";
import { failureText } from "../../lib/api.ts";
import { shown, withoutNumbers } from "../../lib/hideNumbers.ts";
import { inLang, lang, locale, t } from "../../lib/i18n.ts";
import { formatSigned } from "../../lib/numbers.ts";
import { dayShort } from "../../lib/today.ts";
import { ChevronRightIcon, MoreIcon } from "../icons.tsx";
import { dayTicks, LineChart, TwoPoints } from "../LineChart.tsx";
import { Reading, type ReadingDetail, ReadingSheet } from "../Reading.tsx";
import { Section } from "../ui.tsx";

/** A card of a section, as on Tiến độ: the card colour, 24px corners, 16px padding. */
const CARD = "mx-[var(--margin)] rounded-3xl bg-card p-4";

/** The sheet prints Vietnam time; a scan shows the time on its sheet wherever the phone is. */
export const ZONE = "Asia/Ho_Chi_Minh";
const FINE = new Intl.NumberFormat(locale(), { maximumFractionDigits: 2 });
const DAY = new Intl.DateTimeFormat(
  locale(),
  lang() === "en"
    ? { timeZone: ZONE, month: "short", day: "numeric", year: "numeric" }
    : { timeZone: ZONE, day: "2-digit", month: "2-digit", year: "numeric" },
);
const CLOCK = new Intl.DateTimeFormat(locale(), {
  timeZone: ZONE,
  hour: "numeric",
  minute: "2-digit",
});

/** Up to two decimals, as the sheet prints parts and ratios: "2,71", "0,8", "1.462". */
export const fine = (n: number): string => FINE.format(n);

/** The day a scan was taken: "03/11/2026" ("Nov 3, 2026"). */
export const scanDay = (iso: string): string => DAY.format(new Date(iso));

/** When a scan was taken, as on its sheet: "03/11/2026 · 20:19". */
export const scanWhen = (iso: string): string => `${scanDay(iso)} · ${CLOCK.format(new Date(iso))}`;

/**
 * A scan's single numbers, named as on the sheet (Vietnamese labels are t() keys): the first three
 * (weight, skeletal muscle, percent fat: the three every scan has) are the big figures of the
 * latest scan in the body colour, the rest its rows in the label colour. Seven equal teal figures
 * over six teal row values had no hierarchy (critique 2026-11-11).
 */
export const FIGURES = [
  { key: "weightKg", label: "Cân nặng", unit: "kg" },
  { key: "smmKg", label: "Cơ xương", unit: "kg" },
  { key: "pbf", label: "Tỉ lệ mỡ", unit: "%" },
  { key: "bodyFatKg", label: "Mỡ cơ thể", unit: "kg" },
  { key: "bmrKcal", label: "Calo lúc nghỉ", unit: "kcal" },
  { key: "visceralLevel", label: "Mức mỡ nội tạng", unit: "" },
  { key: "score", label: "Điểm InBody", unit: "" },
  { key: "totalBodyWaterL", label: "Nước trong cơ thể", unit: "L" },
  { key: "proteinKg", label: "Protein", unit: "kg" },
  { key: "mineralKg", label: "Khoáng chất", unit: "kg" },
  { key: "fatFreeKg", label: "Khối không mỡ", unit: "kg" },
  { key: "waistHip", label: "Tỉ lệ eo/hông", unit: "" },
  { key: "smi", label: "Chỉ số cơ tay chân", unit: "kg/m²" },
] as const satisfies ReadonlyArray<{ key: keyof InBodyDraft; label: string; unit: string }>;
export type FigureKey = (typeof FIGURES)[number]["key"];
const BIG = 3;

/** The five parts as the sheet lays them out: arms, trunk, legs. Left is the person's own left. */
export const PARTS = [
  ["leftArm", "Tay trái"],
  ["rightArm", "Tay phải"],
  ["trunk", "Thân"],
  ["leftLeg", "Chân trái"],
  ["rightLeg", "Chân phải"],
] as const satisfies ReadonlyArray<readonly [InBodySegment, string]>;

/**
 * A part's lean mass against InBody's expected amount for the current weight, in the 3D body's
 * words. Arms read by their own wider band (§2.2).
 */
const leanWord = (part: InBodySegment, pct: number) => {
  const [low, high] = part.endsWith("Arm") ? INBODY.leanNormal.arm : INBODY.leanNormal.other;
  return pct < low ? t("dưới chuẩn") : pct > high ? t("trên chuẩn") : t("chuẩn");
};

/** The three numbers every scan has: "57 kg · cơ 29,9 kg · mỡ 7,2 %". */
export const threeNumbers = (s: InBodyPast, hidden: boolean): string =>
  t("{kg} kg · cơ {smm} kg · mỡ {pbf} %", {
    kg: shown(fine(s.weightKg), hidden),
    smm: shown(fine(s.smmKg), hidden),
    pbf: shown(fine(s.pbf), hidden),
  });

/** "Lần đo mới nhất": the big figures in the body colour, then the sheet's other numbers. */
export function LatestCard({ scan, hidden }: { scan: InBodyScan; hidden: boolean }) {
  const filled = FIGURES.flatMap((f, i) => {
    const value = scan[f.key];
    return value === null ? [] : [{ ...f, big: i < BIG, text: shown(fine(value), hidden) }];
  });
  const big = filled.filter((f) => f.big);
  const rest = filled.filter((f) => !f.big);
  return (
    <Section id="inbody-latest" title={t("Lần đo mới nhất")}>
      <div className={CARD}>
        <p className="t-foot font-semibold text-text-2">
          {scan.device
            ? `${scanWhen(scan.measuredAt)} · ${scan.device}`
            : scanWhen(scan.measuredAt)}
        </p>
        <dl className="mt-2 grid grid-cols-3 gap-x-2">
          {big.map((f) => (
            <div key={f.key} className="min-w-0">
              <dt className="t-foot text-text-2">{t(f.label)}</dt>
              {/* The unit drops under a long figure ("102,5") on a narrow phone, never clipped. */}
              <dd className="flex flex-wrap items-baseline gap-x-1">
                <span className="t-metric text-body-text">{f.text}</span>
                {f.unit && <span className="t-sub font-semibold text-body-text">{f.unit}</span>}
              </dd>
            </div>
          ))}
        </dl>
        {rest.length > 0 && (
          <dl className="mt-4 divide-y divide-separator border-t border-separator">
            {rest.map((f) => (
              <div key={f.key} className="flex min-h-11 items-center justify-between gap-3">
                <dt className="t-sub">{t(f.label)}</dt>
                <dd className="num shrink-0 t-sub font-semibold text-text">
                  {f.unit ? `${f.text} ${f.unit}` : f.text}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </Section>
  );
}

const ACCURACY =
  "InBody đo bằng dòng điện nhẹ qua cơ thể nên có sai số: tỉ lệ mỡ có thể lệch 3–5 điểm và đổi theo lượng nước trong người. Muốn so hai lần đo thì nên đo cùng máy, cùng giờ trong ngày, trước khi ăn và chưa tập.";

/**
 * "Đánh giá": the server's reading of the latest scan, each line as its title and first sentence
 * (the rest opens from its "Xem cách tính"), then the priority muscles the analysis applies to the
 * program (addendum §17.3 item 6), with the way to the full analysis.
 */
export function AdviceCard({ advice, hidden }: { advice: InBodyAdvice; hidden: boolean }) {
  const { data } = useQuery(analysisQueryOptions);
  const [detail, setDetail] = useState<ReadingDetail | null>(null);
  const say = (vi: string, en: string) => {
    const text = inLang(vi, en);
    return hidden ? withoutNumbers(text) : text;
  };
  const headline = say(advice.headlineVi, advice.headlineEn);
  const lines = advice.lines
    .map((l) => ({ tone: l.tone, title: say(l.titleVi, l.titleEn), body: say(l.bodyVi, l.bodyEn) }))
    .filter((l) => l.title || l.body);
  // Not advice.focus: that list was never enforced; the analysis's priorities are.
  const muscles = data?.focus.muscles.map((m) => t(MUSCLE_VI[m.muscle])).join(", ");
  const focus =
    muscles === undefined
      ? null
      : muscles
        ? `${muscles.charAt(0).toLocaleUpperCase()}${muscles.slice(1)}`
        : t(data?.focus.mode === "off" ? "đã tắt ưu tiên" : "chưa có nhóm ưu tiên");
  return (
    <>
      <Section id="inbody-advice" title={t("Đánh giá")} footer={t(ACCURACY)}>
        <div className={CARD}>
          {headline && <p className="t-title3">{headline}</p>}
          {lines.length > 0 && (
            <ul className={`space-y-3 ${headline ? "mt-3" : ""}`}>
              {lines.map((l) => (
                <Reading
                  key={`${l.title}|${l.body}`}
                  tone={l.tone}
                  title={l.title}
                  body={l.body}
                  onMore={setDetail}
                />
              ))}
            </ul>
          )}
          <div className="mt-4 border-t border-separator pt-3">
            {focus && (
              <p className="t-sub">
                <span className="font-semibold">{t("Tập trung")}</span>
                {`: ${focus}`}
              </p>
            )}
            {/* A way to another screen: the label colour and a chevron, never the tint. */}
            <Link
              to="/phan-tich"
              className="press-dim -mb-2 flex min-h-11 w-full items-center gap-2 py-2 t-body text-text"
            >
              <span className="min-w-0 flex-1">{t("Xem phân tích đầy đủ")}</span>
              <ChevronRightIcon className="size-4 shrink-0 text-text-3" />
            </Link>
          </div>
        </div>
      </Section>
      {/* Outside the card, so no card ever traps the sheet under a later one. */}
      {detail && (
        <ReadingSheet
          label={detail.title || t("Cách tính")}
          details={[detail]}
          onClose={() => setDetail(null)}
        />
      )}
    </>
  );
}

const PARTS_NOTE =
  "Cơ: phần trăm so với mức chuẩn của máy; tay 85–115 %, thân và chân 90–110 % là chuẩn. Mỡ: phần trăm của lượng mỡ bình thường; máy chỉ ước tính mỡ từng vùng.";

/** "Từng vùng": each part's muscle (with the sheet's word for it) and fat, kg and %. */
export function PartsCard({ scan, hidden }: { scan: InBodyScan; hidden: boolean }) {
  const { lean, fat } = scan;
  if (!lean && !fat) return null;
  const n = (v: number) => shown(fine(v), hidden);
  return (
    <Section id="inbody-parts" title={t("Từng vùng")} footer={t(PARTS_NOTE)}>
      <div className={CARD}>
        <table className="w-full">
          <thead className="t-foot text-text-2">
            <tr>
              <th scope="col" className="pb-1 text-left font-normal">
                {t("Vùng")}
              </th>
              {lean && (
                <th scope="col" className="pb-1 text-right font-normal">
                  {t("Cơ")}
                </th>
              )}
              {fat && (
                <th scope="col" className="pb-1 text-right font-normal">
                  {t("Mỡ")}
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-separator">
            {PARTS.map(([part, name]) => (
              <tr key={part}>
                <th scope="row" className="py-2 text-left align-top t-sub font-semibold">
                  {t(name)}
                </th>
                {lean && (
                  <td className="num py-2 text-right align-top">
                    <span className="block t-sub font-semibold text-text">{`${n(lean[part].kg)} kg`}</span>
                    <span className="block t-foot text-text-2">{`${n(lean[part].pct)}% · ${leanWord(part, lean[part].pct)}`}</span>
                  </td>
                )}
                {fat && (
                  <td className="num py-2 text-right align-top">
                    <span className="block t-sub font-semibold text-text">{`${n(fat[part].kg)} kg`}</span>
                    <span className="block t-foot text-text-2">{`${n(fat[part].pct)}%`}</span>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

// `by`: the unit a change is said in. Percent fat moves by points, as Phân tích says it ("+2,7
// điểm"), not by percent.
const TRENDS = [
  { key: "weightKg", label: "Cân nặng", unit: "kg", by: "kg" },
  { key: "smmKg", label: "Cơ xương", unit: "kg", by: "kg" },
  { key: "pbf", label: "Tỉ lệ mỡ", unit: "%", by: "điểm" },
] as const;

/** Weight, skeletal muscle and percent fat across the scans (oldest first), one small chart each. */
function Trends({ scans }: { scans: InBodyScan[] }) {
  const first = scans[0];
  const last = scans.at(-1);
  if (!first || !last) return null;
  const days = scans.map((s) => localDate(new Date(s.measuredAt)));
  const origin = days[0] ?? "";
  const xTicks = dayTicks(days, origin, localDate(new Date()));
  // Two scans: each figure as two plain numbers and the change. Three 2-point line charts were
  // three empty grids around one segment each (critique 2026-11-11).
  if (scans.length < 3)
    return (
      <div className={`${CARD} mb-3 divide-y divide-separator`}>
        {TRENDS.map(({ key, label, unit, by }) => (
          <div key={key} className="py-3 first:pt-0 last:pb-0">
            <p className="mb-1 t-sub font-semibold">{t(label)}</p>
            <TwoPoints
              label={t("{name}: từ {from} tới {to} {unit}", {
                name: t(label),
                from: fine(first[key]),
                to: fine(last[key]),
                unit,
              })}
              from={{ when: dayShort(days[0] ?? origin), value: first[key] }}
              to={{ when: dayShort(days.at(-1) ?? origin), value: last[key] }}
              unit={unit}
              changeUnit={t(by)}
              format={fine}
            />
          </div>
        ))}
      </div>
    );
  return (
    <div className={`${CARD} mb-3 space-y-3`}>
      {TRENDS.map(({ key, label, unit, by }) => {
        const change = Math.round((last[key] - first[key]) * 10) / 10;
        const points = scans.map((s, i) => ({
          x: daysBetween(origin, days[i] ?? origin),
          y: s[key],
        }));
        // No end label on these small multiples: the line above each already is one.
        return (
          <div key={key}>
            <p className="flex items-baseline justify-between gap-3 t-sub">
              <span className="font-semibold">{t(label)}</span>
              <span className="num">
                <span className="font-semibold text-text">{`${fine(last[key])} ${unit}`}</span>
                <span className="text-text-2">{` · ${formatSigned(change)} ${t(by)}`}</span>
              </span>
            </p>
            <LineChart
              compact
              tone="weight"
              label={t("{name}: từ {from} tới {to} {unit}", {
                name: t(label),
                from: fine(first[key]),
                to: fine(last[key]),
                unit,
              })}
              line={points}
              dots={points.map((p) => ({ ...p, solid: true }))}
              yAxis={{ minSpan: 2, format: fine }}
              xTicks={xTicks}
              readouts={points.map((p, i) => ({
                ...p,
                text: `${dayShort(days[i] ?? origin)} · ${fine(p.y)} ${unit}`,
              }))}
            />
          </div>
        );
      })}
      <p className="t-foot text-text-2">
        {t("Thay đổi so với lần đo ngày {day}.", { day: scanDay(first.measuredAt) })}
      </p>
    </div>
  );
}

/** "Lịch sử": the change across scans, then every scan, each deleted only after asking. */
export function HistoryCard({ scans, hidden }: { scans: InBodyScan[]; hidden: boolean }) {
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState<InBodyScan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove(scan: InBodyScan) {
    setAsking(null);
    setBusy(true);
    setError(null);
    try {
      await deleteScan(queryClient, scan.id);
    } catch (err) {
      setError(failureText(err, t("Chưa xoá được lần đo.")));
    }
    setBusy(false);
  }

  return (
    <Section id="inbody-history" title={t("Lịch sử")}>
      {/* The lines draw body numbers, so Ẩn số takes them away with the figures. */}
      {!hidden &&
        (scans.length >= 2 ? (
          <Trends scans={[...scans].reverse()} />
        ) : (
          <p className="mb-2 px-[calc(var(--margin)+16px)] t-sub text-text-2">
            {t("Đo thêm lần nữa để thấy thay đổi.")}
          </p>
        ))}
      <div className="rows">
        {scans.map((s) => {
          const when = scanWhen(s.measuredAt);
          return (
            <div key={s.id}>
              <div className="row">
                <span className="min-w-0 flex-1">
                  <span className="block t-sub font-semibold">
                    {s.device ? `${when} · ${s.device}` : when}
                  </span>
                  <span className="num block t-foot text-text-2">{threeNumbers(s, hidden)}</span>
                </span>
                {/* A quiet "more" at the row's end, 44pt square: the red word sat on every row,
                    34pt wide. It opens the sheet that asks before deleting, where the red is. */}
                <button
                  type="button"
                  className="press-dim -mr-2.5 flex size-11 shrink-0 items-center justify-center text-text-2 disabled:text-text-3"
                  aria-label={t("Xoá lần đo {when}", { when })}
                  disabled={busy}
                  onClick={() => setAsking(s)}
                >
                  <MoreIcon className="size-5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="mt-2 px-[calc(var(--margin)+16px)] t-sub">
          {error}
        </p>
      )}
      {asking && (
        // Asked first: a stray tap must not drop a scan the owner cannot photograph again.
        <Actions
          opened
          onBackdropClick={() => setAsking(null)}
          role="dialog"
          aria-modal="true"
          aria-label={t("Xoá lần đo")}
        >
          <ActionsGroup>
            <ActionsLabel>
              {t("Xoá lần đo {when}? Không lấy lại được.", { when: scanWhen(asking.measuredAt) })}
            </ActionsLabel>
            <ActionsButton
              colors={{ textIos: "text-destructive" }}
              onClick={() => void remove(asking)}
            >
              {t("Xoá lần đo")}
            </ActionsButton>
          </ActionsGroup>
          <ActionsGroup>
            <ActionsButton bold onClick={() => setAsking(null)}>
              {t("Huỷ")}
            </ActionsButton>
          </ActionsGroup>
        </Actions>
      )}
    </Section>
  );
}
