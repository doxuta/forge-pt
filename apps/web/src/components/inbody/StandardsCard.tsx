import { MUSCLE_VI, SITE_SHORT_VI, SITE_VI } from "@forge/content";
import { GIRTH_STANDARD, type Grade, type Site, weightStandard } from "@forge/engine";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useId, useMemo, useState } from "react";
import { bodyQueryOptions } from "../../data/body.ts";
import { shown } from "../../lib/hideNumbers.ts";
import { locale, t } from "../../lib/i18n.ts";
import { numberVi } from "../../lib/numbers.ts";
import { profileQueryOptions } from "../../lib/onboarding.ts";
import { weekQueryOptions } from "../../routes/_app.tuan-nay.tsx";
import { savedTargets, targetsQueryOptions } from "../TargetCard.tsx";
import { LinkRow, MoreRow, Section } from "../ui.tsx";
import { WhySheet } from "../WhySheet.tsx";
import { latestGirths } from "./body3dFit.ts";
import { fatHighOf, type GradeKind, gradeLook, SITE_MUSCLES, siteGrades } from "./standards.ts";

/**
 * "Chuẩn số đo": the body weight and each tape site against its standard (engine standards.ts),
 * one row each: the reading, the standard's range, where the reading sits on it, and the grade in
 * a word. Display only: which sites are small, which are fine, which are good. Nothing here
 * advises, and where the numbers come from is one tap away (the body.standards card).
 */

type Row = {
  key: string;
  name: string;
  kind: GradeKind;
  unit: "cm" | "kg";
  /** The reading; null when not measured yet. */
  value: number | null;
  low: number | null;
  high: number;
  grade: Grade | null;
  /** The site to measure, for a row with no reading. */
  measure?: Site;
};

/**
 * Where a reading sits on the bar, 0 to 100, and the standard's own span on it. A range sits in
 * the middle quarter of the bar; the waist's limit at 60 %, with everything under it in range.
 */
function scale(row: Row): { band: [from: number, to: number]; at: number | null } {
  const clamp = (x: number) => Math.min(98, Math.max(2, x));
  if (row.low === null) {
    const from = row.high * 0.7; // a waist of 0.35 of the height at the bar's start
    const to = row.high * 1.2;
    const pct = (x: number) => ((x - from) / (to - from)) * 100;
    return { band: [0, pct(row.high)], at: row.value === null ? null : clamp(pct(row.value)) };
  }
  const span = row.high - row.low;
  const pct = (x: number) => ((x - (row.low as number) + 1.5 * span) / (4 * span)) * 100;
  return { band: [37.5, 62.5], at: row.value === null ? null : clamp(pct(row.value)) };
}

function StandardRow({ row, fatHigh, hidden }: { row: Row; fatHigh: boolean; hidden: boolean }) {
  const look = row.grade && gradeLook(row.kind, row.grade, fatHigh);
  const { band, at } = scale(row);
  const n = (x: number) => shown(numberVi(x), hidden);
  const range =
    row.low === null
      ? t("Chuẩn dưới {cm}", { cm: `${n(Math.round((row.high + 0.1) * 10) / 10)} ${row.unit}` })
      : t("Chuẩn {range}", { range: `${n(row.low)}–${n(row.high)} ${row.unit}` });
  return (
    <div className="px-4 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 t-body">{row.name}</span>
        <span className="num shrink-0 t-body font-semibold text-text">
          {row.value === null ? (
            <span className="font-normal text-text-2">{t("Chưa đo")}</span>
          ) : (
            `${n(row.value)} ${row.unit}`
          )}
        </span>
      </div>
      <div className="mt-0.5 flex items-center justify-between gap-3 t-foot text-text-2">
        <span className="num min-w-0">{range}</span>
        {look && (
          <span className="flex shrink-0 items-center gap-1.5 font-semibold text-text">
            <span className={`size-2 rounded-full ring-1 ring-text-2/40 ${look.dot}`} />
            {t(look.word)}
          </span>
        )}
      </div>
      {/* The same in a picture: the standard's span, and a mark where the reading sits. Hidden
          with the numbers (its place tells the number) and from a screen reader (the words do). */}
      {!hidden && (
        <div aria-hidden="true" className="relative mt-2 h-1.5 rounded-full bg-fill-3">
          <span
            className="absolute inset-y-0 rounded-full bg-text-2/35"
            style={{ left: `${band[0]}%`, width: `${band[1] - band[0]}%` }}
          />
          {at !== null && (
            <span
              className={`absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card ${look?.dot ?? "bg-text"}`}
              style={{ left: `${at}%` }}
            />
          )}
        </div>
      )}
    </div>
  );
}

/** "ngực, vai": the sites' short names in a sentence. */
const listed = (sites: Site[]) =>
  new Intl.ListFormat(locale(), { style: "narrow", type: "conjunction" }).format(
    sites.map((s) => t(SITE_SHORT_VI[s]).toLocaleLowerCase(locale())),
  );

const capitalised = (s: string) => s.charAt(0).toLocaleUpperCase(locale()) + s.slice(1);

export function StandardsCard({ hidden }: { hidden: boolean }) {
  const titleId = useId();
  const navigate = useNavigate();
  const [why, setWhy] = useState(false);
  const profile = useQuery(profileQueryOptions).data?.profile;
  const series = useQuery(bodyQueryOptions).data?.series;
  // Today's weight comes with the targets (the average, else the last weigh-in). Asked for here
  // too, as this screen can be the first one opened: the profile is there by then, so no 409.
  const targets = useQuery({ ...targetsQueryOptions, enabled: !!profile }).data ?? savedTargets();
  const grades = useMemo(
    () => (profile && series ? siteGrades(profile, latestGirths(series)) : null),
    [profile, series],
  );
  // What the plan does this week for the muscles of a site under its standard (Tuần này's own
  // numbers). No programme yet, or offline with no copy: the list is left out.
  const volume = useQuery({ ...weekQueryOptions, enabled: !!profile }).data?.volume;
  if (!profile || !grades) return null;

  // Never the profile's weight while the targets are unread: it is the one typed at onboarding,
  // which may be months old. With no weigh-in at all it is the only one there is.
  const weightKg = targets
    ? (targets.trendKg ?? targets.lastWeighIn?.kg ?? profile.weightKg)
    : null;
  const weight = weightStandard(profile.heightCm, weightKg);
  const fatHigh = fatHighOf(grades);
  const rows: Row[] = [
    ...(weightKg === null
      ? []
      : [
          {
            key: "weight",
            name: t("Cân nặng"),
            kind: "weight" as const,
            unit: "kg" as const,
            value: Math.round(weightKg * 10) / 10,
            low: weight.lowKg,
            high: weight.highKg,
            grade: weight.grade,
          },
        ]),
    ...grades.flatMap((g): Row[] =>
      g.std
        ? [
            {
              key: g.site,
              name: t(SITE_VI[g.site]),
              kind: g.std.kind,
              unit: "cm",
              value: g.cm,
              low: g.std.lowCm,
              high: g.std.highCm,
              grade: g.grade,
              measure: g.site,
            },
          ]
        : [],
    ),
  ];
  const below = grades.filter((g) => g.grade === "below").map((g) => g.site);
  const graded = grades.filter((g) => g.grade !== null).length;
  const lagging = [...new Set(below.flatMap((site) => SITE_MUSCLES[site] ?? []))].flatMap(
    (muscle) => volume?.find((v) => v.muscle === muscle) ?? [],
  );
  const sets = (x: number) => t("{n} hiệp", { n: numberVi(Math.round(x)) });
  // A man's size sites whose frame bone is not measured yet: one line says what to measure.
  const bones = (["wrist", "ankle"] as const).filter(
    (bone) =>
      profile.sex === "male" &&
      !grades.find((g) => g.site === bone)?.cm &&
      Object.values(GIRTH_STANDARD).some((s) => s.frame === bone),
  );
  return (
    <Section id={titleId} title={t("Chuẩn số đo")}>
      <p className="mb-2 px-[calc(var(--margin)+16px)] t-sub text-text-2">
        {graded === 0
          ? t("Đo các vòng để biết vòng nào dưới chuẩn, vừa hay tốt so với người cùng chiều cao.")
          : below.length > 0
            ? t("Dưới chuẩn: {sites}.", { sites: listed(below) })
            : t("Không vòng nào đã đo dưới chuẩn.")}
      </p>
      <div className="rows">
        {rows.map((row) => (
          // One child per row: the list's hairline is drawn on it (styles.css .rows).
          <div key={row.key}>
            <StandardRow row={row} fatHigh={fatHigh} hidden={hidden} />
          </div>
        ))}
        {/* The help row closes the list, quiet, as on every other card (DESIGN.md §4). */}
        <MoreRow onClick={() => setWhy(true)}>{t("Chuẩn này từ đâu?")}</MoreRow>
      </div>
      {lagging.length > 0 && (
        <>
          <p className="mt-4 mb-2 px-[calc(var(--margin)+16px)] t-sub text-text-2">
            {t("Giáo án tuần này cho các vòng dưới chuẩn:")}
          </p>
          <div className="rows">
            {lagging.map((row) => (
              <div key={row.muscle}>
                <div className="row">
                  <span className="min-w-0 flex-1">
                    <span className="block">{capitalised(t(MUSCLE_VI[row.muscle]))}</span>
                    {row.focus && (
                      <span className="block t-foot text-text-2">
                        {t("Forge đang ưu tiên nhóm này")}
                      </span>
                    )}
                  </span>
                  <span className="num shrink-0 t-sub text-text-2">
                    {t("{sets} (đã tập {done})", {
                      sets: sets(row.done + row.planned),
                      done: numberVi(Math.round(row.done)),
                    })}
                  </span>
                </div>
              </div>
            ))}
          </div>
          <LinkRow className="mt-3" onClick={() => void navigate({ to: "/phan-tich" })}>
            {t("Chọn nhóm ưu tiên")}
          </LinkRow>
        </>
      )}
      {bones.map((bone) => (
        <LinkRow
          key={bone}
          className="mt-3"
          onClick={() => void navigate({ to: "/so-do", search: { vong: bone } })}
        >
          {bone === "wrist"
            ? t("Đo cổ tay để có chuẩn cho cổ, vai, ngực và bắp tay")
            : t("Đo cổ chân để có chuẩn cho mông và bắp chân")}
        </LinkRow>
      ))}
      {why && <WhySheet reasons={[{ ruleId: "body.standards" }]} onClose={() => setWhy(false)} />}
    </Section>
  );
}
