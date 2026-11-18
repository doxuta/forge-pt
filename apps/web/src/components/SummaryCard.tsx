import { FOOD_LATE, PROTEIN_OK } from "@forge/engine";
import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { useFoodNow } from "../data/food.ts";
import { savedStats, statsQueryOptions } from "../data/stats.ts";
import { ApiError } from "../lib/api.ts";
import { shown, useHiddenNumbers } from "../lib/hideNumbers.ts";
import { t } from "../lib/i18n.ts";
import { numberVi } from "../lib/numbers.ts";
import { useOnline } from "../lib/online.ts";
import { dayShort } from "../lib/today.ts";
import { FLAG_WORD } from "./DayFlagSheet.tsx";
import { ChevronRightIcon, InfoIcon } from "./icons.tsx";
import {
  KIDNEY_PROTEIN_G_PER_KG,
  NO_KCAL_TARGET_SHORT,
  noKcalTarget,
  savedTargets,
  targetsQueryOptions,
} from "./TargetCard.tsx";
import { Section } from "./ui.tsx";
import { WhySheet } from "./WhySheet.tsx";

/** The library card on a day marked sick or away, the same one the "Ngày khác thường" sheet opens. */
const FLAGGED_DAY_TOPIC = "edu.weigh.day_flag";

type Kind = "kcal" | "protein" | "ceiling" | "sessions";

/**
 * What is left of a target in words; at or past it, a line that never says "over". Under Ẩn số a
 * food line says only that the numbers are hidden: "Đủ chỉ tiêu" would still tell how much was eaten.
 * `lived`: the food is the day before's (the small hours), so a line never says "hôm nay".
 */
function leftLine(
  kind: Kind,
  done: number,
  target: number,
  hidden: boolean,
  lived = false,
): string {
  const left = target - done;
  if (kind === "sessions")
    return left > 0 ? t("Còn {n} buổi theo kế hoạch", { n: left }) : t("Đủ buổi tuần này");
  if (hidden) return t("Đang ẩn số");
  const n = numberVi(left);
  // Kidney disease: protein is a ceiling, so reaching it is no goal met and nothing asks for more.
  if (kind === "ceiling")
    return left > 0
      ? t("Còn tối đa {n} g", { n })
      : lived
        ? t("Đã tới mức tối đa")
        : t("Đã tới mức tối đa hôm nay");
  if (left <= 0) return lived ? t("Đủ chỉ tiêu") : t("Đủ chỉ tiêu hôm nay");
  // From 90 %, as Việc hôm nay ticks it and Tiến độ counts it: enough, with the rest as a figure.
  if (done >= target * PROTEIN_OK)
    return kind === "kcal"
      ? t("Đã đủ, còn {n} kcal tới chỉ tiêu", { n })
      : t("Đã đủ, còn {n} g đạm tới chỉ tiêu", { n });
  return kind === "kcal" ? t("Còn {n} kcal", { n }) : t("Còn {n} g đạm", { n });
}

// Literal class names, so Tailwind finds them: a ring in its group's hue (grey for a ceiling), and
// the figure beside it in the AA shade of the same hue.
const RING = {
  kcal: "text-nutrition",
  protein: "text-protein",
  workout: "text-training",
  ceiling: "text-text-2",
} as const;
const FIGURE = {
  kcal: "text-nutrition-text",
  protein: "text-protein-text",
  workout: "text-training-text",
  ceiling: "text-text",
} as const;
type RingTone = keyof typeof RING;

type Bar = {
  /** The ring's accessible name ("Calo hôm nay"). */
  label: string;
  value: number | null;
  max: number | null;
  /** aria-valuetext: the numbers in words, or why there are none. */
  text: string;
  hidden?: boolean;
};

const SIZE = 150;
const STROKE = 15;
const GAP = 3;

/**
 * Today's rings, as Fitness draws Move, Exercise and Stand: calories outside, then protein, then
 * this week's sessions, each a progress bar to assistive tech. A track in the hue, the fill swept
 * from 12 o'clock with round ends, full at the target and never past it (never "over"), empty
 * under Ẩn số; a ceiling (kidney disease) is grey, never a goal to close.
 */
function Rings({ arcs }: { arcs: Array<{ tone: RingTone; bar: Bar }> }) {
  const c = SIZE / 2;
  return (
    // biome-ignore lint/a11y/useSemanticElements: an SVG cannot be a fieldset; the group names the rings' progress bars, where a title would make WebKit read them as one image.
    <svg
      role="group"
      aria-label={t("Vòng chỉ tiêu hôm nay")}
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      className="size-[124px] shrink-0 min-[400px]:size-[150px]"
    >
      <g transform={`rotate(-90 ${c} ${c})`}>
        {arcs.map(({ tone, bar }, i) => {
          const r = c - STROKE / 2 - i * (STROKE + GAP);
          const known = !bar.hidden && bar.value !== null && bar.max !== null && bar.max > 0;
          const share = known ? Math.min((bar.value as number) / (bar.max as number), 1) : 0;
          // The share drawn, to a tenth of a percent; the dash leaves the rest of the circle.
          const pct = Math.round(share * 1000) / 10;
          return (
            // biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: an SVG group is no control; each ring is a progress bar, as the rows' bars were.
            <g
              key={bar.label}
              role="progressbar"
              aria-label={bar.label}
              aria-valuemin={0}
              aria-valuemax={known ? (bar.max as number) : undefined}
              aria-valuenow={known ? Math.min(bar.value as number, bar.max as number) : undefined}
              aria-valuetext={bar.text}
              className={RING[tone]}
            >
              <circle
                cx={c}
                cy={c}
                r={r}
                fill="none"
                stroke="currentColor"
                // 0.28: at 0.2 an empty track was 1.2:1 on the card, and at zero the track is
                // all there is to see (critique 2026-11-11).
                strokeOpacity={0.28}
                strokeWidth={STROKE}
              />
              {share > 0 && (
                <circle
                  data-fill
                  className="ring-fill"
                  cx={c}
                  cy={c}
                  r={r}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={STROKE}
                  strokeLinecap="round"
                  pathLength={100}
                  strokeDasharray="100 100"
                  style={{ strokeDashoffset: String(Math.round((100 - pct) * 10) / 10) }}
                />
              )}
            </g>
          );
        })}
      </g>
      {/* Each ring's start at 12 o'clock, as Fitness marks it: a cap in the hue with an arrow the
          way the ring fills. */}
      {arcs.map(({ tone, bar }, i) => {
        const r = c - STROKE / 2 - i * (STROKE + GAP);
        return (
          <g key={bar.label} className={RING[tone]}>
            <circle cx={c} cy={c - r} r={STROKE / 2} fill="currentColor" />
            <path
              d={`M${c - 3.5} ${c - r}h6.5m-3-3 3 3-3 3`}
              fill="none"
              stroke="black"
              strokeOpacity={0.7}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        );
      })}
    </svg>
  );
}

/**
 * One figure beside the rings, as Fitness sets "Move 4/250 CAL": the name in the label colour, the
 * figure and its target in the ring's hue, and what is left under them (never "over").
 */
function Metric({
  tone,
  label,
  value,
  of,
  left,
  action,
}: {
  tone: RingTone;
  label: string;
  value: string;
  /** "/ 2.100 kcal": the target, beside the figure. */
  of: string;
  left: string | null;
  /** In place of `left`: the next step while there is nothing to count yet ("Ghi b\u1eefa \u0111\u1ea7u ti\u00ean"). */
  action?: { label: string; onClick: () => void } | undefined;
}) {
  return (
    <div>
      <dt className="t-sub text-text">{label}</dt>
      <dd>
        <span className={`flex items-baseline gap-1 whitespace-nowrap ${FIGURE[tone]}`}>
          <span className="t-ring">{value}</span>
          <span className="t-foot font-semibold num">{of}</span>
        </span>
        {action ? (
          // -my-3: a 44pt target on the line's own 20px, so the card keeps its height.
          <button
            type="button"
            data-testid="ring-left"
            className="press-dim -my-3 block min-h-11 text-left t-foot font-semibold text-ink"
            onClick={action.onClick}
          >
            {action.label}
          </button>
        ) : (
          // Always there: the card keeps its height while the numbers load.
          <span data-testid="ring-left" className="block min-h-5 t-foot text-text-2">
            {left ?? "\u00a0"}
          </span>
        )}
      </dd>
    </div>
  );
}

/**
 * "Chỉ tiêu hôm nay": today's calories and protein and this week's sessions as metric rows with
 * a thin bar each, against the targets. It never asks for the targets itself (TargetCard does,
 * after the profile check) and stays up offline: today's saved copies, or a dash until the
 * network is back. Logging goes through the "+" in the top bar. In the small hours the calories
 * and protein are the day being lived's, against that day's targets (useFoodNow), and one line
 * under the rings says so; the sessions ring stays this week's.
 */
export function SummaryCard({
  onDetails,
  onLog,
}: {
  onDetails: () => void;
  /** Opens the meal sheet: the calorie line's next step while nothing is logged today. */
  onLog?: () => void;
}) {
  const titleId = useId();
  const online = useOnline();
  const [hidden] = useHiddenNumbers();
  const targetsQuery = useQuery({ ...targetsQueryOptions, enabled: false });
  const targets = targetsQuery.data ?? savedTargets();
  const food = useFoodNow(targets);
  const statsQuery = useQuery(statsQueryOptions);
  const stats = statsQuery.data ?? savedStats();
  const [flagWhy, setFlagWhy] = useState(false);
  // A definite refusal (403 for a minor): nothing to log here.
  if (food.error instanceof ApiError && food.error.status < 500) return null;

  const totals = food.data?.totals ?? null;
  const approx = (totals?.approx ?? false) && !hidden;
  const kcal = totals?.kcal ?? null;
  // Protein is shown whole, and what is left is worked out from the shown figure.
  const protein = totals ? Math.round(totals.proteinG) : null;
  // A copy saved before sportKcal existed has none.
  const sport = targets?.sportKcal ?? 0;
  // Pregnant or breastfeeding: what was eaten, with no kcal target to close (NO_KCAL_TARGET).
  const noKcal = noKcalTarget(targets);
  // The lived day's own targets (its sports are already in its calories), else today's.
  const kcalTarget =
    !targets || noKcal ? null : (food.targets?.targetKcal ?? targets.targetKcal + sport);
  const proteinTarget = food.targets?.proteinG ?? targets?.macros.proteinG ?? null;
  const kidney = targets?.macros.proteinGPerKg === KIDNEY_PROTEIN_G_PER_KG;
  const done = stats?.thisWeekDone ?? null;
  // The bar is the plan (4 sessions); the streak line (3) is a tick on it. A copy saved before
  // `planned` existed has the streak line only.
  const keep = stats?.weekTarget ?? null;
  const goal = stats ? (stats.planned ?? stats.weekTarget) : null;

  const figure = (n: number | null, secret = hidden) =>
    n === null ? "—" : secret ? "•••" : numberVi(n);
  const of = (n: number | null, unit: string, secret = hidden) =>
    `/ ${n === null ? "—" : shown(numberVi(n), secret)} ${unit}`;
  // One key per sentence shape: "khoảng" (an estimate) and a missing target change the sentence.
  const words = (n: number | null, target: number | null, unit: string) => {
    if (hidden) return t("Đang ẩn số");
    if (n === null) return t("Đang tải");
    const vars = { n: numberVi(n), unit };
    if (target === null)
      return approx
        ? t("khoảng {n} {unit}, chưa có chỉ tiêu", vars)
        : t("{n} {unit}, chưa có chỉ tiêu", vars);
    const full = { ...vars, target: numberVi(target) };
    return approx
      ? t("khoảng {n} trên {target} {unit}", full)
      : t("{n} trên {target} {unit}", full);
  };
  const left = (kind: Kind, n: number | null, target: number | null, secret = hidden) =>
    n === null || target === null ? null : leftLine(kind, n, target, secret, food.lived);
  // Nothing logged today says nothing of what was eaten (as Việc hôm nay reads it): "Còn 2.580
  // kcal" would say "ate nothing". The calorie line offers the first meal, the protein line says
  // why it has no figure. A ceiling (kidney disease) keeps its line: it asks for nothing.
  const unlogged = food.data !== undefined && food.data.items.length === 0;
  return (
    <>
      <Section
        id={titleId}
        title={t("Chỉ tiêu")}
        action={
          targets && (
            <button
              type="button"
              aria-label={t("Chi tiết chỉ tiêu")}
              className="press-dim -my-3 min-h-11 t-body text-ink"
              onClick={onDetails}
            >
              {t("Chi tiết")}
            </button>
          )
        }
        footer={
          !targets && (!online || targetsQuery.isError) ? (
            t("Chỉ tiêu sẽ hiện khi có mạng.")
          ) : targets?.dayFlag ? (
            // One short line; what a flagged day changes is in the library card.
            <>
              <p>{t("Hôm nay bạn đánh dấu: {flag}.", { flag: t(FLAG_WORD[targets.dayFlag]) })}</p>
              {/* An explanation, not an action: quiet, an info glyph and a chevron say it opens. */}
              <button
                type="button"
                className="press-dim flex min-h-11 items-center gap-1.5 text-left"
                onClick={() => setFlagWhy(true)}
              >
                <InfoIcon className="size-[15px] shrink-0" />
                {t("Tìm hiểu thêm về ngày khác thường")}
                <ChevronRightIcon className="size-3.5 shrink-0 text-text-3" />
              </button>
            </>
          ) : noKcal ? (
            t(NO_KCAL_TARGET_SHORT)
          ) : food.lived ? (
            // Today's sport is not in these calories: they are the day before's.
            t("Số calo là ước lượng.")
          ) : sport > 0 ? (
            t("Số calo là ước lượng, đã cộng {kcal} kcal cho buổi thể thao bạn ghi.", {
              kcal: shown(numberVi(sport), hidden),
            })
          ) : (
            t("Số calo là ước lượng.")
          )
        }
      >
        <div className="mx-[var(--margin)] flex items-center gap-4 rounded-3xl bg-card p-4">
          <Rings
            arcs={[
              {
                tone: "kcal",
                bar: {
                  label: t("Calo hôm nay"),
                  value: kcal,
                  max: kcalTarget,
                  text: words(kcal, kcalTarget, "kcal"),
                  hidden,
                },
              },
              {
                tone: kidney ? "ceiling" : "protein",
                bar: {
                  label: kidney ? t("Đạm tối đa hôm nay") : t("Đạm hôm nay"),
                  value: protein,
                  max: proteinTarget,
                  text: words(protein, proteinTarget, "g"),
                  hidden,
                },
              },
              {
                tone: "workout",
                bar: {
                  label: t("Buổi tập tuần này"),
                  value: done,
                  max: goal,
                  text:
                    done === null || goal === null
                      ? t("Đang tải")
                      : t("{done} trên {goal} buổi, đủ {keep} buổi là giữ chuỗi", {
                          done,
                          goal,
                          keep: keep ?? goal,
                        }),
                },
              },
            ]}
          />
          <dl className="min-w-0 flex-1 space-y-1.5">
            <Metric
              tone="kcal"
              label={t("Calo")}
              value={figure(kcal)}
              of={of(kcalTarget, "kcal")}
              left={unlogged ? t("Chưa ghi món nào") : left("kcal", kcal, kcalTarget)}
              action={
                unlogged && onLog ? { label: t("Ghi bữa đầu tiên"), onClick: onLog } : undefined
              }
            />
            <Metric
              tone={kidney ? "ceiling" : "protein"}
              label={kidney ? t("Đạm (tối đa)") : t("Đạm")}
              value={figure(protein)}
              of={of(proteinTarget, "g")}
              left={
                unlogged && !kidney
                  ? t("Chưa ghi món nào")
                  : left(kidney ? "ceiling" : "protein", protein, proteinTarget)
              }
            />
            <Metric
              tone="workout"
              // The week's count beside today's food: "tuần này" says so (and keeps clear of the
              // bare "Buổi tập" key, which other screens read as one workout).
              label={t("Buổi tập tuần này")}
              value={done === null ? "—" : String(done)}
              of={t("/ {n} buổi", { n: goal ?? "—" })}
              left={left("sessions", done, goal, false)}
            />
          </dl>
        </div>
        {food.lived && (
          // Which day the food figures are for, and until when: the date in the top bar is today's.
          <p className="mt-2 px-[calc(var(--margin)+16px)] t-foot text-text-2">
            {t("Calo và đạm đang tính cho hôm qua ({day}), tới {time}.", {
              day: dayShort(food.day),
              time: FOOD_LATE.before,
            })}
          </p>
        )}
      </Section>
      {flagWhy && (
        <WhySheet reasons={[]} topics={[FLAGGED_DAY_TOPIC]} onClose={() => setFlagWhy(false)} />
      )}
    </>
  );
}
