import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import { foodTodayQueryOptions } from "../data/food.ts";
import { savedStats, statsQueryOptions } from "../data/stats.ts";
import { ApiError } from "../lib/api.ts";
import { shown, useHiddenNumbers } from "../lib/hideNumbers.ts";
import { numberVi } from "../lib/numbers.ts";
import { useOnline } from "../lib/online.ts";
import { DumbbellIcon, FlameIcon, MealIcon } from "./icons.tsx";
import { KIDNEY_PROTEIN_G_PER_KG, savedTargets, targetsQueryOptions } from "./TargetCard.tsx";
import { CardHeader, Section, type Tone } from "./ui.tsx";

type Kind = "kcal" | "protein" | "ceiling" | "sessions";

/**
 * What is left of a target in words; at or past it, a line that never says "over". Under Ẩn số a
 * food line says only that the numbers are hidden: "Đủ chỉ tiêu" would still tell how much was eaten.
 */
function leftLine(kind: Kind, done: number, target: number, hidden: boolean): string {
  const left = target - done;
  if (kind === "sessions") return left > 0 ? `Còn ${left} buổi theo kế hoạch` : "Đủ buổi tuần này";
  if (hidden) return "Đang ẩn số";
  const n = numberVi(left);
  // Kidney disease: protein is a ceiling, so reaching it is no goal met and nothing asks for more.
  if (kind === "ceiling") return left > 0 ? `Còn tối đa ${n} g` : "Đã tới mức tối đa hôm nay";
  if (left <= 0) return "Đủ chỉ tiêu hôm nay";
  return kind === "kcal" ? `Còn ${n} kcal` : `Còn ${n} g đạm`;
}

// Literal class names, so Tailwind finds them: the bar's fill in the group's hue.
const BAR = { kcal: "bg-nutrition", protein: "bg-nutrition", workout: "bg-training" } as const;
const ICON = { kcal: FlameIcon, protein: MealIcon, workout: DumbbellIcon } as const;

type Bar = {
  /** The bar's accessible name ("Calo hôm nay"). */
  label: string;
  value: number | null;
  max: number | null;
  /** aria-valuetext: the numbers in words, or why there are none. */
  text: string;
  hidden?: boolean;
  /** The streak line on the sessions bar (3 of a 4-session plan). */
  mark?: number | null;
};

/**
 * One metric row, as on Health: the group name in its hue with what is left on the right, the
 * figure in the label colour over its target, and a 4px bar (full once the target is met; never
 * red, never "over").
 */
function Metric({
  tone,
  label,
  value,
  of,
  left,
  bar,
}: {
  tone: keyof typeof BAR;
  label: string;
  value: string;
  /** "/2.100 kcal": the target, in secondary text beside the figure. */
  of: string;
  left: string | null;
  bar: Bar;
}) {
  const id = useId();
  const known = !bar.hidden && bar.value !== null && bar.max !== null && bar.max > 0;
  const share = known ? Math.min((bar.value as number) / (bar.max as number), 1) : 0;
  return (
    <div className="px-4 py-3 [&+&]:border-t [&+&]:border-separator">
      <dt>
        <CardHeader
          id={id}
          Icon={ICON[tone]}
          tone={tone as Tone}
          title={label}
          action={
            // Always there: the card keeps its height while the numbers load.
            <span data-testid="ring-left" className="min-h-5 shrink-0 t-foot text-text-2">
              {left ?? "\u00a0"}
            </span>
          }
        />
      </dt>
      <dd>
        <span className="mt-1 flex items-baseline gap-1 whitespace-nowrap">
          <span className="t-metric">{value}</span>
          <span className="t-sub text-text-2 num">{of}</span>
        </span>
        <div
          role="progressbar"
          aria-label={bar.label}
          aria-valuemin={0}
          aria-valuemax={known ? (bar.max as number) : undefined}
          aria-valuenow={known ? Math.min(bar.value as number, bar.max as number) : undefined}
          aria-valuetext={bar.text}
          className="relative mt-2 h-1 overflow-hidden rounded-full bg-fill"
        >
          {share > 0 && (
            <span
              data-fill
              className={`absolute inset-y-0 left-0 rounded-full motion-safe:transition-[width] motion-safe:duration-400 ${BAR[tone]}`}
              style={{ width: `${Math.round(share * 1000) / 10}%` }}
            />
          )}
          {bar.mark != null && bar.max !== null && bar.max > 0 && (
            <span
              data-mark
              className="absolute inset-y-0 w-0.5 bg-card"
              style={{ left: `${Math.round((bar.mark / bar.max) * 1000) / 10}%` }}
            />
          )}
        </div>
      </dd>
    </div>
  );
}

/**
 * "Chỉ tiêu hôm nay": today's calories and protein and this week's sessions as metric rows with
 * a thin bar each, against the targets. It never asks for the targets itself (TargetCard does,
 * after the profile check) and stays up offline: today's saved copies, or a dash until the
 * network is back. Logging goes through the "+" in the top bar.
 */
export function SummaryCard() {
  const titleId = useId();
  const online = useOnline();
  const [hidden] = useHiddenNumbers();
  const food = useQuery(foodTodayQueryOptions);
  const targetsQuery = useQuery({ ...targetsQueryOptions, enabled: false });
  const targets = targetsQuery.data ?? savedTargets();
  const statsQuery = useQuery(statsQueryOptions);
  const stats = statsQuery.data ?? savedStats();
  // A definite refusal (403 for a minor): nothing to log here.
  if (food.error instanceof ApiError && food.error.status < 500) return null;

  const totals = food.data?.totals ?? null;
  const approx = (totals?.approx ?? false) && !hidden;
  const kcal = totals?.kcal ?? null;
  // Protein is shown whole, and what is left is worked out from the shown figure.
  const protein = totals ? Math.round(totals.proteinG) : null;
  const kcalTarget = targets?.targetKcal ?? null;
  const proteinTarget = targets?.macros.proteinG ?? null;
  const kidney = targets?.macros.proteinGPerKg === KIDNEY_PROTEIN_G_PER_KG;
  const done = stats?.thisWeekDone ?? null;
  // The bar is the plan (4 sessions); the streak line (3) is a tick on it. A copy saved before
  // `planned` existed has the streak line only.
  const keep = stats?.weekTarget ?? null;
  const goal = stats ? (stats.planned ?? stats.weekTarget) : null;

  const figure = (n: number | null, secret = hidden) =>
    n === null ? "—" : secret ? "•••" : `${approx ? "≈ " : ""}${numberVi(n)}`;
  const of = (n: number | null, unit: string, secret = hidden) =>
    `/${n === null ? "—" : shown(numberVi(n), secret)} ${unit}`;
  const words = (n: number | null, target: number | null, unit: string) => {
    if (hidden) return "Đang ẩn số";
    if (n === null) return "Đang tải";
    const eaten = `${approx ? "khoảng " : ""}${numberVi(n)}`;
    return target === null
      ? `${eaten} ${unit}, chưa có chỉ tiêu`
      : `${eaten} trên ${numberVi(target)} ${unit}`;
  };
  const left = (kind: Kind, n: number | null, target: number | null, secret = hidden) =>
    n === null || target === null ? null : leftLine(kind, n, target, secret);
  const toDetails = () =>
    document.getElementById("chi-tiet-chi-tieu")?.scrollIntoView?.({
      behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start",
    });

  return (
    <Section
      id={titleId}
      title="Chỉ tiêu hôm nay"
      action={
        targets && (
          <button
            type="button"
            aria-label="Chi tiết chỉ tiêu"
            className="-my-3 min-h-11 t-body text-ink"
            onClick={toDetails}
          >
            Chi tiết
          </button>
        )
      }
      footer={
        !targets && (!online || targetsQuery.isError)
          ? "Chỉ tiêu sẽ hiện khi có mạng."
          : "Số calo là ước lượng."
      }
    >
      <dl className="mx-[var(--margin)] overflow-hidden rounded-3xl bg-card">
        <Metric
          tone="kcal"
          label="Calo"
          value={figure(kcal)}
          of={of(kcalTarget, "kcal")}
          left={left("kcal", kcal, kcalTarget)}
          bar={{
            label: "Calo hôm nay",
            value: kcal,
            max: kcalTarget,
            text: words(kcal, kcalTarget, "kcal"),
            hidden,
          }}
        />
        <Metric
          tone="protein"
          label={kidney ? "Đạm (tối đa)" : "Đạm"}
          value={figure(protein)}
          of={of(proteinTarget, "g")}
          left={left(kidney ? "ceiling" : "protein", protein, proteinTarget)}
          bar={{
            label: kidney ? "Đạm tối đa hôm nay" : "Đạm hôm nay",
            value: protein,
            max: proteinTarget,
            text: words(protein, proteinTarget, "g"),
            hidden,
          }}
        />
        <Metric
          tone="workout"
          label="Buổi tập"
          value={done === null ? "—" : String(done)}
          of={of(goal, "buổi", false)}
          left={left("sessions", done, goal, false)}
          bar={{
            label: "Buổi tập tuần này",
            value: done,
            max: goal,
            mark: keep !== null && goal !== null && keep < goal ? keep : null,
            text:
              done === null || goal === null
                ? "Đang tải"
                : `${done} trên ${goal} buổi, đủ ${keep} buổi là giữ chuỗi`,
          }}
        />
      </dl>
    </Section>
  );
}
