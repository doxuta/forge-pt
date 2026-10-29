import { daysBetween, formatNumberVi, type WeighIn } from "@forge/engine";
import { useQuery } from "@tanstack/react-query";
import { Button } from "konsta/react";
import { useId, useState } from "react";
import { shown, useHiddenNumbers } from "../lib/hideNumbers.ts";
import { Sparkline } from "./charts.tsx";
import { ScaleIcon } from "./icons.tsx";
import { savedTargets, targetsQueryOptions } from "./TargetCard.tsx";
import { IconDisc, TILE } from "./ui.tsx";
import { ddmm } from "./WaistSheet.tsx";
import { WeighInSheet, weighTitle } from "./WeighInSheet.tsx";

const kgText = (kg: number) => formatNumberVi(Math.round(kg * 10) / 10);

/** "đang giảm 0,3 kg mỗi tuần", or "gần như không đổi"; null until the 14-day rate is known. */
export function rateWords(rate: number | null, hidden: boolean): string | null {
  if (rate === null) return null;
  if (Math.abs(rate) < 0.01) return "gần như không đổi";
  const kg = shown(formatNumberVi(Math.abs(rate)), hidden);
  return `đang ${rate < 0 ? "giảm" : "tăng"} ${kg} kg mỗi tuần`;
}

/** Why the average moves slowly, said once wherever it is shown. */
export const AVERAGE_NOTE =
  "Trung bình của nhiều ngày, nên nó đi chậm hơn số trên cân và không nhảy theo nước hay bữa ăn.";

/** Counted weigh-ins after a confirmed jump before the average reads as "many days" again. */
const FRESH_STRETCH = 7;

/**
 * The line under the average: AVERAGE_NOTE, or, while the average's current stretch began at a
 * weigh-in the owner confirmed and is still short, where it started again. Right after a confirmed
 * 56 the average is 56 too, and "it moves slowly" would say the opposite of what the screen shows.
 */
export function averageNote(weighIns: WeighIn[], today: string, hidden: boolean): string {
  const counted = weighIns.filter((w) => w.status !== "excluded");
  const i = counted.findLastIndex((w) => w.status === "confirmed");
  const jump = counted[i];
  if (!jump || counted.length - i >= FRESH_STRETCH) return AVERAGE_NOTE;
  const when = jump.day === today ? "hôm nay" : `ngày ${ddmm(jump.day)}`;
  return `Tính lại từ ${shown(kgText(jump.kg), hidden)} kg vì bạn đã xác nhận số này ${when}. Từ giờ trung bình sẽ đi chậm theo các lần cân mới.`;
}

/**
 * "Cân nặng", a half-width tile in Hôm nay's grid (spec addendum B.4 and D.1): the number last typed
 * comes first, whatever the average says; then a 30-day line, the average in plain words and why it
 * moves slowly (or where it started again); and the button that says what it does. A weigh-in left
 * out of the average says so, and a tap opens it. It never asks for the targets itself (TargetCard
 * does, after the profile check).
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
  const recent = targets.recentWeighIns ?? [];
  const { weighIn, trendKg, rateKgPerWeek } = targets;
  const kg = (x: number) => shown(kgText(x), hidden);
  const waiting = last?.status === "excluded";
  const rate = rateWords(rateKgPerWeek, hidden);
  const first = recent[0];
  const line =
    first && !hidden ? recent.map((w) => ({ x: daysBetween(first.day, w.day), y: w.kg })) : [];

  // The number last typed.
  const face = last && (
    <>
      <span className="block text-[13px] leading-[18px] font-semibold text-text-2">
        {last.day === today ? "Hôm nay" : `Lần cân gần nhất · ${ddmm(last.day)}`}
      </span>
      <span className="block">
        <span className="font-rounded text-[28px] leading-8 font-bold text-weight tabular-nums">
          {kg(last.kg)}
        </span>
        <span className="ml-1 text-[15px] font-semibold text-text-2">kg</span>
      </span>
      {waiting && (
        <span className="mt-0.5 block text-[13px] leading-[18px] font-semibold text-ink">
          Chưa tính vào trung bình. Chạm để xác nhận.
        </span>
      )}
    </>
  );

  return (
    <>
      <section aria-labelledby={titleId} className={TILE}>
        <div className="flex items-center gap-2">
          <IconDisc Icon={ScaleIcon} tone="weight" size="sm" />
          <h2 id={titleId} className="text-[15px] leading-5 font-semibold">
            Cân nặng
          </h2>
        </div>
        <div className="mt-2">
          {last ? (
            waiting ? (
              <button
                type="button"
                className="block min-h-11 w-full text-left"
                onClick={() => setOpen(last.day === today ? "confirm" : "weigh")}
              >
                {face}
              </button>
            ) : (
              face
            )
          ) : (
            <p className="text-[15px] leading-5 text-text-2">Chưa có lần cân nào.</p>
          )}
        </div>
        {line.length >= 2 && (
          <Sparkline
            points={line}
            tone="weight"
            className="mt-2 h-10 w-full"
            label={`Cân nặng 30 ngày qua, từ ${kgText(first?.kg ?? 0)} đến ${kgText(recent.at(-1)?.kg ?? 0)} kg`}
          />
        )}
        <div className="mt-2 border-t border-separator pt-2 text-[13px] leading-[18px]">
          {trendKg !== null ? (
            <>
              <p className="text-[15px] leading-5 font-semibold">
                {`Cân nặng trung bình: ${kg(trendKg)} kg`}
              </p>
              {rate && <p className="text-text-2">{rate}</p>}
              <p className="mt-1 text-text-2">{averageNote(recent, today, hidden)}</p>
            </>
          ) : (
            <p className="text-text-2">
              Cân thêm vài sáng, Forge sẽ tính cân nặng trung bình: nó đi chậm hơn số trên cân và
              không nhảy theo nước hay bữa ăn.
            </p>
          )}
        </div>
        <Button
          rounded
          type="button"
          className="mt-auto h-auto! min-h-11 py-2 text-[15px] leading-5 whitespace-normal"
          outline={weighIn !== null}
          onClick={() => setOpen("weigh")}
        >
          {weighTitle(weighIn)}
        </Button>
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
