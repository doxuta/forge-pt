import { useQuery } from "@tanstack/react-query";
import { Button } from "konsta/react";
import { useId } from "react";
import { foodTodayQueryOptions } from "../data/food.ts";
import { savedStats, statsQueryOptions } from "../data/stats.ts";
import { ApiError } from "../lib/api.ts";
import { shown, useHiddenNumbers } from "../lib/hideNumbers.ts";
import { numberVi } from "../lib/numbers.ts";
import { useOnline } from "../lib/online.ts";
import { Rings } from "./food/Rings.tsx";
import { ChevronRightIcon, PlusIcon } from "./icons.tsx";
import { KIDNEY_PROTEIN_G_PER_KG, savedTargets, targetsQueryOptions } from "./TargetCard.tsx";
import { Panel } from "./ui.tsx";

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

// Literal class names, so Tailwind finds them.
const DOT = { kcal: "bg-kcal", protein: "bg-protein", workout: "bg-workout" } as const;
const FIGURE = { kcal: "text-kcal", protein: "text-protein", workout: "text-workout" } as const;

/** One row beside the rings: a dot and label, the big figure over its target, then what is left. */
function Metric({
  tone,
  label,
  value,
  of,
  left,
}: {
  tone: keyof typeof DOT;
  label: string;
  value: string;
  /** "/2.100 kcal": the target, always on its own line under the figure, so the rows align. */
  of: string;
  left: string | null;
}) {
  return (
    <div>
      <dt className="flex items-center gap-1.5 text-[13px] leading-[18px] font-semibold text-text-2">
        <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${DOT[tone]}`} />
        {label}
      </dt>
      <dd>
        <span
          className={`block font-rounded text-[26px] leading-[30px] font-bold whitespace-nowrap tabular-nums ${FIGURE[tone]}`}
        >
          {value}
        </span>
        <span className="block text-[13px] leading-[18px] font-semibold whitespace-nowrap text-text-2 tabular-nums">
          {of}
        </span>
        {/* Always there, a line high: the card keeps its height while the numbers load, so the
            session card below never jumps under a thumb. Balanced when a long line wraps. */}
        <span data-testid="ring-left" className="block min-h-5 text-[15px] leading-5 text-balance">
          {left ?? " "}
        </span>
      </dd>
    </div>
  );
}

/**
 * "Tóm tắt": today's calories and protein and this week's sessions as Activity-style rings, against
 * the targets. It never asks for the targets itself (TargetCard does, after the profile check) and
 * stays up offline: today's saved copies, or tracks and a dash until the network is back.
 */
export function SummaryCard({ onLog }: { onLog: () => void }) {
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
  // The ring is the plan (4 sessions); the streak line (3) is a tick on it. A copy saved before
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
    <Panel aria-labelledby={titleId}>
      <div className="-mt-2 flex min-h-11 items-center justify-between gap-2">
        <h2 id={titleId} className="text-[20px] leading-[25px] font-bold">
          Tóm tắt
        </h2>
        {targets && (
          <button
            type="button"
            className="-mr-2 flex min-h-11 items-center gap-0.5 rounded-full px-2 text-[15px] text-ink"
            onClick={toDetails}
          >
            Chi tiết chỉ tiêu
            <ChevronRightIcon className="size-4" />
          </button>
        )}
      </div>
      <div className="mt-2 flex items-center gap-4">
        {/* A tap on the rings goes to the targets too; the button above is the keyboard way. */}
        {/* biome-ignore lint/a11y/noStaticElementInteractions: the header button does the same. */}
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: the header button does the same. */}
        <div onClick={targets ? toDetails : undefined}>
          <Rings
            rings={[
              {
                label: "Calo hôm nay",
                value: kcal,
                max: kcalTarget,
                text: words(kcal, kcalTarget, "kcal"),
                tone: "kcal",
                hidden,
              },
              {
                label: kidney ? "Đạm tối đa hôm nay" : "Đạm hôm nay",
                value: protein,
                max: proteinTarget,
                text: words(protein, proteinTarget, "g"),
                tone: "protein",
                hidden,
              },
              {
                label: "Buổi tập tuần này",
                value: done,
                max: goal,
                mark: keep !== null && goal !== null && keep < goal ? keep : null,
                text:
                  done === null || goal === null
                    ? "Đang tải"
                    : `${done} trên ${goal} buổi, đủ ${keep} buổi là giữ chuỗi`,
                tone: "workout",
              },
            ]}
          />
        </div>
        <dl className="min-w-0 flex-1 space-y-2.5">
          <Metric
            tone="kcal"
            label="Calo"
            value={figure(kcal)}
            of={of(kcalTarget, "kcal")}
            left={left("kcal", kcal, kcalTarget)}
          />
          <Metric
            tone="protein"
            label={kidney ? "Đạm (tối đa)" : "Đạm"}
            value={figure(protein)}
            of={of(proteinTarget, "g")}
            left={left(kidney ? "ceiling" : "protein", protein, proteinTarget)}
          />
          <Metric
            tone="workout"
            label="Buổi tập"
            value={done === null ? "—" : String(done)}
            of={of(goal, "buổi", false)}
            left={left("sessions", done, goal, false)}
          />
        </dl>
      </div>
      {!targets && (!online || targetsQuery.isError) && (
        <p className="mt-3 text-[15px] text-text-2">Chỉ tiêu sẽ hiện khi có mạng.</p>
      )}
      <Button large rounded type="button" className="mt-4 min-h-11 gap-2" onClick={onLog}>
        <PlusIcon className="size-5" />
        Ghi bữa ăn
      </Button>
    </Panel>
  );
}
