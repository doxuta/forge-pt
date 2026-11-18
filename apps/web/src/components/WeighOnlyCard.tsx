import { CHECKIN, type RecentFood, weekStartLocal } from "@forge/engine";
import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import { foodRecentQueryOptions } from "../data/food.ts";
import { savedStats, statsQueryOptions } from "../data/stats.ts";
import { shown, useHiddenNumbers } from "../lib/hideNumbers.ts";
import { t } from "../lib/i18n.ts";
import { numberVi } from "../lib/numbers.ts";
import { savedTargets, targetsQueryOptions } from "./TargetCard.tsx";
import { Section } from "./ui.tsx";
import { rateWords } from "./WeightCard.tsx";

/**
 * His usual dish (Món quen) whose calories come nearest `kcal`, to say a change of target in food
 * he knows: within 0.6 to 1.5 times it, else null (a coffee does not stand for 400 kcal). The list
 * comes most usual first, so a tie goes to the one he eats more.
 */
export function dishNear(recent: readonly RecentFood[], kcal: number): RecentFood | null {
  let best: RecentFood | null = null;
  for (const dish of recent) {
    if (dish.kcal < kcal * 0.6 || dish.kcal > kcal * 1.5) continue;
    if (!best || Math.abs(dish.kcal - kcal) < Math.abs(best.kcal - kcal)) best = dish;
  }
  return best;
}

/**
 * Hôm nay in "Chỉ cần cân" (TodayTargets.logFood false), in place of the calorie and protein
 * rings: this week's weigh-ins against the ones Monday's check-in needs, the average and where it
 * is heading in words, the week's sessions, and, when Monday's check-in moved the target, what
 * the change is in a dish he usually eats. Nothing here asks for a meal to be logged.
 */
export function WeighOnlyCard() {
  const titleId = useId();
  const [hidden] = useHiddenNumbers();
  const targets = useQuery({ ...targetsQueryOptions, enabled: false }).data ?? savedTargets();
  const stats = useQuery(statsQueryOptions).data ?? savedStats();
  const recent = useQuery(foodRecentQueryOptions).data?.items;
  if (!targets) return null;

  const n = (x: number) => shown(numberVi(x), hidden);
  const monday = weekStartLocal(new Date());
  // As the check-in counts them: a day marked ill or away is left out.
  const off = new Set(targets.recentDayFlags.map((f) => f.day));
  const weighed = targets.recentWeighIns.filter((w) => w.day >= monday && !off.has(w.day)).length;
  const need = CHECKIN.minLast7;
  const rate = rateWords(targets.rateKgPerWeek, hidden);
  const change =
    targets.weekChange && !targets.weekChange.undone
      ? targets.weekChange.toKcal - targets.weekChange.fromKcal
      : 0;
  const dish = change === 0 ? null : dishNear(recent ?? [], Math.abs(change));
  const goal = stats ? (stats.planned ?? stats.weekTarget) : null;

  const rows: Array<{ label: string; value: string; note: string | null; tone: string }> = [
    {
      label: t("Cân tuần này"),
      value: t("{n}/{need} lần", { n: weighed, need }),
      note:
        weighed >= need
          ? t("Đủ để thứ Hai Forge xem lại calo.")
          : t("Thêm {n} lần nữa thì thứ Hai Forge chỉnh được calo.", { n: need - weighed }),
      tone: "text-body-text",
    },
    {
      label: t("Cân nặng trung bình"),
      value: targets.trendKg === null ? "—" : `${n(Math.round(targets.trendKg * 10) / 10)} kg`,
      note: rate ?? t("Cân thêm vài lần để biết đang tăng hay giảm."),
      tone: "text-body-text",
    },
    ...(change === 0
      ? []
      : [
          {
            label: t("Calo mỗi ngày tuần này"),
            value: `${n(targets.weekChange?.toKcal ?? targets.targetKcal)} kcal`,
            note: dish
              ? change > 0
                ? t("Thứ Hai Forge tăng {kcal} kcal: khoảng thêm {dish} mỗi ngày.", {
                    kcal: n(change),
                    dish: dish.name,
                  })
                : t("Thứ Hai Forge giảm {kcal} kcal: khoảng bớt {dish} mỗi ngày.", {
                    kcal: n(-change),
                    dish: dish.name,
                  })
              : change > 0
                ? t("Thứ Hai Forge tăng {kcal} kcal mỗi ngày.", { kcal: n(change) })
                : t("Thứ Hai Forge giảm {kcal} kcal mỗi ngày.", { kcal: n(-change) }),
            tone: "text-nutrition-text",
          },
        ]),
    {
      label: t("Buổi tập tuần này"),
      value:
        stats && goal !== null ? t("{done}/{goal} buổi", { done: stats.thisWeekDone, goal }) : "—",
      note: null,
      tone: "text-training-text",
    },
  ];
  return (
    <Section
      id={titleId}
      title={t("Tuần này")}
      footer={t("Bạn đang ở chế độ Chỉ cần cân: Forge không hỏi món ăn. Đổi lại trong Cài đặt.")}
    >
      <dl className="rows">
        {rows.map((row) => (
          <div key={row.label}>
            <div className="px-4 py-3">
              <div className="flex items-baseline justify-between gap-3">
                <dt className="min-w-0 t-body">{row.label}</dt>
                <dd className={`num shrink-0 t-body font-semibold ${row.tone}`}>{row.value}</dd>
              </div>
              {row.note && <dd className="mt-0.5 t-foot text-text-2">{row.note}</dd>}
            </div>
          </div>
        ))}
      </dl>
    </Section>
  );
}
