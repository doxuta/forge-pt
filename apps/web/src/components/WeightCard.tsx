import { freshRestart, type WeighIn } from "@forge/engine";
import { useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { shown, useHiddenNumbers } from "../lib/hideNumbers.ts";
import { locale, t } from "../lib/i18n.ts";
import { numberVi } from "../lib/numbers.ts";
import { dayShort } from "../lib/today.ts";
import { ScaleIcon } from "./icons.tsx";
import { savedTargets, targetsQueryOptions } from "./TargetCard.tsx";
import { CardHeader, ChevronCircle, TILE, TONE_FIGURE } from "./ui.tsx";
import { WeighInSheet, weighTitle } from "./WeighInSheet.tsx";

const kgText = (kg: number) => numberVi(Math.round(kg * 10) / 10);

/** "đang giảm 0,3 kg mỗi tuần", or "gần như không đổi"; null until the 14-day rate is known. */
export function rateWords(rate: number | null, hidden: boolean): string | null {
  if (rate === null) return null;
  if (Math.abs(rate) < 0.01) return t("gần như không đổi");
  // Two decimals, as the server rounds the rate: 0,47 kg is not 0,5.
  const n = new Intl.NumberFormat(locale(), { maximumFractionDigits: 2 }).format(Math.abs(rate));
  const kg = shown(n, hidden);
  return rate < 0
    ? t("đang giảm {kg} kg mỗi tuần", { kg })
    : t("đang tăng {kg} kg mỗi tuần", { kg });
}

/** One short line under the average; why it moves slowly is in the weight.trend card. */
export const AVERAGE_NOTE = "Trung bình nhiều ngày, không nhảy theo nước hay bữa ăn.";

/**
 * The line under the average: AVERAGE_NOTE, or, while the average's current stretch began at a
 * weigh-in the owner confirmed and is still short, where it started again (the sheet's weight.trend
 * card says the same from the server's restartKg).
 */
export function averageNote(weighIns: WeighIn[], today: string, hidden: boolean): string {
  const jump = freshRestart(weighIns);
  if (!jump) return t(AVERAGE_NOTE);
  const kg = shown(kgText(jump.kg), hidden);
  return jump.day === today
    ? t("Tính lại từ {kg} kg, số bạn xác nhận hôm nay.", { kg })
    : t("Tính lại từ {kg} kg, số bạn xác nhận ngày {day}.", { kg, day: dayShort(jump.day) });
}

/**
 * "Cân nặng", a half-width tile in Hôm nay's grid, as Health's: the number last typed, its unit
 * and one footnote; the whole tile opens the weigh-in sheet (a chevron says so). The average, its
 * rate and why it moves slowly are on Tiến độ and in the sheet's "Vì sao" row. A weigh-in left out
 * of the average says so, and a tap opens its question. It never asks for the targets itself
 * (TargetCard does, after the profile check).
 */
export function WeightCard() {
  const titleId = useId();
  const [hidden] = useHiddenNumbers();
  const { data } = useQuery({ ...targetsQueryOptions, enabled: false });
  const targets = data ?? savedTargets();
  const [open, setOpen] = useState<"weigh" | "confirm" | null>(null);
  if (!targets) return null;
  // The server's today: the day these targets (and their weigh-in) belong to.
  const today = targets.day;
  // A copy saved before these fields existed reads as "nothing yet".
  const last: WeighIn | null = targets.lastWeighIn ?? null;
  const { weighIn, trendKg } = targets;
  const kg = (x: number) => shown(kgText(x), hidden);
  const waiting = last?.status === "excluded";
  // The average starts at the 3rd counted weigh-in (engine weightTrend), so with none yet: 3 more.
  // ponytail: counts the last 30 days only (recentWeighIns); an older counted one makes this 1 too
  // high. Upgrade path: the server sends the count left.
  const more = Math.min(3, Math.max(1, 3 - (targets.recentWeighIns?.length ?? 0)));
  const note = waiting
    ? t("Chưa tính vào trung bình")
    : trendKg !== null
      ? t("Trung bình {kg} kg", { kg: kg(trendKg) })
      : t("Cân thêm {n} lần để có số trung bình", { n: more });

  return (
    <>
      <section aria-labelledby={titleId} className={`${TILE} relative`}>
        <CardHeader
          id={titleId}
          Icon={ScaleIcon}
          tone="weight"
          title={t("Cân nặng")}
          action={<ChevronCircle />}
        />
        <button
          type="button"
          aria-label={weighTitle(weighIn)}
          aria-describedby={`${titleId}-value`}
          className="press-dim mt-2 flex min-h-11 w-full flex-1 flex-col items-start justify-end text-left"
          onClick={() => setOpen(waiting && last?.day === today ? "confirm" : "weigh")}
        >
          <span id={`${titleId}-value`} className="block">
            {last ? (
              <span className="block">
                <span className={`t-metric ${TONE_FIGURE.weight}`}>{kg(last.kg)}</span>
                <span className={`ml-1 t-sub font-semibold ${TONE_FIGURE.weight}`}>kg</span>
              </span>
            ) : (
              <span className="block t-sub text-text-2">{t("Chưa có lần cân nào")}</span>
            )}
            <span className="block t-foot text-text-2">
              {last && last.day !== today ? `${dayShort(last.day)} · ${note}` : note}
            </span>
          </span>
        </button>
      </section>
      {open && (
        <WeighInSheet
          today={weighIn}
          // A tap on today's left-out weigh-in goes straight to the question; an older one only
          // says to weigh again this morning.
          pending={open === "confirm" ? last : null}
          stale={open === "weigh" && waiting && last?.day !== today ? last : null}
          averageKg={trendKg}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}
