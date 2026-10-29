import { useQuery } from "@tanstack/react-query";
import { Button, Card } from "konsta/react";
import { useId } from "react";
import { foodTodayQueryOptions } from "../../data/food.ts";
import { ApiError } from "../../lib/api.ts";
import { shown, useHiddenNumbers } from "../../lib/hideNumbers.ts";
import { numberVi } from "../../lib/numbers.ts";
import { useOnline } from "../../lib/online.ts";
import { PlusIcon } from "../icons.tsx";
import { KIDNEY_PROTEIN_G_PER_KG, savedTargets, targetsQueryOptions } from "../TargetCard.tsx";
import { Rings } from "./Rings.tsx";

type Kind = "kcal" | "protein" | "ceiling";

/** What is left of a target in words; at or past it, a line that never says "over". */
function leftLine(kind: Kind, eaten: number, target: number, hidden: boolean): string {
  const left = target - eaten;
  const n = shown(numberVi(left), hidden);
  // Kidney disease: protein is a ceiling, so reaching it is no goal met and nothing asks for more.
  if (kind === "ceiling") return left > 0 ? `Còn tối đa ${n} g` : "Đã tới mức tối đa hôm nay";
  if (left <= 0) return "Đủ chỉ tiêu hôm nay";
  return kind === "kcal" ? `Còn ${n} kcal` : `Còn ${n} g đạm`;
}

/** One row beside the rings: a dot and label, the big figure over its target, then what is left. */
function Metric({
  dot,
  figure,
  label,
  value,
  unit,
  left,
}: {
  dot: string;
  figure: string;
  label: string;
  value: string;
  unit: string;
  left: string | null;
}) {
  return (
    <div>
      <dt className="flex items-center gap-1.5 text-[13px] leading-[18px] font-semibold text-text/65">
        <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${dot}`} />
        {label}
      </dt>
      <dd>
        <span
          className={`block font-rounded text-[28px] leading-8 font-bold tabular-nums ${figure}`}
        >
          {value}
        </span>
        <span className="block text-[15px] leading-5 font-semibold text-text/65">{unit}</span>
        {/* Always there, a line high: the card keeps its height while the numbers load, so the
            session card below never jumps under a thumb. Balanced when a long line wraps. */}
        <span data-testid="ring-left" className="block min-h-5 text-[15px] leading-5 text-balance">
          {left ?? "\u00a0"}
        </span>
      </dd>
    </div>
  );
}

/**
 * "Ăn uống hôm nay": today's calories and protein as Activity-style rings, against the targets.
 * It never asks for the targets itself (TargetCard does, after the profile check) and stays up
 * offline: today's saved targets, or tracks and a dash until the network is back.
 */
export function FoodRings({ onLog }: { onLog: () => void }) {
  const titleId = useId();
  const online = useOnline();
  const [hidden] = useHiddenNumbers();
  const food = useQuery(foodTodayQueryOptions);
  const targetsQuery = useQuery({ ...targetsQueryOptions, enabled: false });
  const targets = targetsQuery.data ?? savedTargets();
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

  const figure = (n: number | null) =>
    n === null ? "—" : hidden ? "•••" : `${approx ? "≈ " : ""}${numberVi(n)}`;
  const of = (n: number | null, unit: string) =>
    `/${n === null ? "—" : shown(numberVi(n), hidden)} ${unit}`;
  const words = (n: number | null, target: number | null, unit: string) => {
    if (hidden) return "Đang ẩn số";
    if (n === null) return "Đang tải";
    const eaten = `${approx ? "khoảng " : ""}${numberVi(n)}`;
    return target === null
      ? `${eaten} ${unit}, chưa có chỉ tiêu`
      : `${eaten} trên ${numberVi(target)} ${unit}`;
  };
  const left = (kind: Kind, n: number | null, target: number | null) =>
    n === null || target === null ? null : leftLine(kind, n, target, hidden);

  return (
    <Card raised>
      <section aria-labelledby={titleId}>
        <h2 id={titleId} className="text-[20px] leading-[25px] font-bold">
          Ăn uống hôm nay
        </h2>
        <div className="mt-3 flex items-center gap-4">
          <Rings
            hidden={hidden}
            rings={[
              {
                label: "Calo hôm nay",
                value: kcal,
                max: kcalTarget,
                text: words(kcal, kcalTarget, "kcal"),
                tone: "kcal",
              },
              {
                label: kidney ? "Đạm tối đa hôm nay" : "Đạm hôm nay",
                value: protein,
                max: proteinTarget,
                text: words(protein, proteinTarget, "g"),
                tone: "protein",
              },
            ]}
          />
          <dl className="min-w-0 flex-1 space-y-3">
            <Metric
              dot="bg-kcal"
              figure="text-kcal"
              label="Calo"
              value={figure(kcal)}
              unit={of(kcalTarget, "kcal")}
              left={left("kcal", kcal, kcalTarget)}
            />
            <Metric
              dot="bg-protein"
              figure="text-protein"
              label={kidney ? "Đạm (tối đa)" : "Đạm"}
              value={figure(protein)}
              unit={of(proteinTarget, "g")}
              left={left(kidney ? "ceiling" : "protein", protein, proteinTarget)}
            />
          </dl>
        </div>
        {!targets && (!online || targetsQuery.isError) && (
          <p className="mt-3 text-[15px] text-text/70">Chỉ tiêu sẽ hiện khi có mạng.</p>
        )}
        <Button large rounded type="button" className="mt-4 min-h-11 gap-2" onClick={onLog}>
          <PlusIcon className="size-5" />
          Ghi bữa ăn
        </Button>
      </section>
    </Card>
  );
}
