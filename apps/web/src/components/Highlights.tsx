import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import { savedStats, statsQueryOptions } from "../data/stats.ts";
import { t } from "../lib/i18n.ts";
import { CheckIcon } from "./icons.tsx";
import { CardHeader, TILE, TONE_FIGURE } from "./ui.tsx";
import { WeightCard } from "./WeightCard.tsx";

const UNIT = `ml-1 t-sub font-semibold ${TONE_FIGURE.workout}`;

/**
 * The two tiles under the session card, as on Health's summary: the weight, and the weekly streak
 * with its last weeks. Today's saved copies keep them up offline; a tile with nothing to show stays
 * away. Always positive: a broken streak is simply not mentioned, and missed sessions are never
 * counted. This week's sessions are in "Chỉ tiêu hôm nay" and today's meals in their own list.
 */
export function Highlights() {
  const { data } = useQuery(statsQueryOptions);
  const stats = data ?? savedStats();
  const streakId = useId();
  const met = stats ? stats.thisWeekDone >= stats.weekTarget : false;
  return (
    <div className="mx-[var(--margin)] mt-8 grid grid-cols-2 gap-3">
      <WeightCard />
      {stats && (
        <section aria-labelledby={streakId} className={TILE}>
          <CardHeader id={streakId} Icon={CheckIcon} tone="workout" title={t("Chuỗi tuần")} />
          <p className="mt-auto pt-2">
            <span className={`t-metric ${TONE_FIGURE.workout}`}>{stats.streakWeeks}</span>
            <span className={UNIT}>{t("tuần", { n: stats.streakWeeks })}</span>
          </p>
          <p className="t-foot text-text-2">
            {met ? t("Tuần này đã đủ buổi") : t("đủ {n} buổi/tuần", { n: stats.weekTarget })}
          </p>
        </section>
      )}
    </div>
  );
}
