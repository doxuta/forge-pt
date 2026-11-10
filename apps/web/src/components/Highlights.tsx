import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import { type Stats, savedStats, statsQueryOptions } from "../data/stats.ts";
import { t } from "../lib/i18n.ts";
import { CalendarIcon, CheckIcon } from "./icons.tsx";
import { CardHeader, TILE, TONE_FIGURE } from "./ui.tsx";
import { WeightCard } from "./WeightCard.tsx";

// A real space before the unit, in the unit's own small size: a margin alone read "0tuần" to a
// screen reader and in copied text.
const UNIT = `t-sub font-semibold ${TONE_FIGURE.workout}`;

/**
 * The line under the streak: what keeps it, in the same numbers as the ring beside it. "đủ 4
 * buổi/tuần" next to a ring reading "0 / 5 buổi" looked like two widgets disagreeing about the
 * plan: the rule (4 of the 5 planned keep the streak) was a footnote on another screen.
 */
export function streakLine(
  stats: Pick<Stats, "streakWeeks" | "thisWeekDone" | "weekTarget" | "planned">,
): string {
  const { weekTarget: n } = stats;
  if (stats.thisWeekDone >= n) return t("Tuần này đã đủ buổi");
  if (stats.streakWeeks === 0) return t("Tập {n} buổi tuần này để bắt đầu chuỗi", { n });
  // A copy saved before `planned` existed has the streak line only.
  const planned = stats.planned ?? n;
  return planned > n
    ? t("cần {n} trong {planned} buổi mỗi tuần", { n, planned })
    : t("cần {n} buổi mỗi tuần", { n });
}

/**
 * The two tiles under the day's targets, as on Health's summary: the weight, and the weekly streak
 * with its last weeks. Today's saved copies keep them up offline; a tile with nothing to show stays
 * away. Always positive: a broken streak is simply not mentioned, and missed sessions are never
 * counted. This week's sessions are in "Chỉ tiêu" and today's meals in their own list. The tick
 * shows only once this week's sessions are enough; until then the tile wears the calendar.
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
          <CardHeader
            id={streakId}
            Icon={met ? CheckIcon : CalendarIcon}
            tone="workout"
            title={t("Chuỗi tuần")}
          />
          <p className="mt-auto pt-2">
            <span className={`t-metric ${TONE_FIGURE.workout}`}>{stats.streakWeeks}</span>
            <span className={UNIT}>{` ${t("tuần", { n: stats.streakWeeks })}`}</span>
          </p>
          <p className="t-foot text-text-2">{streakLine(stats)}</p>
        </section>
      )}
    </div>
  );
}
