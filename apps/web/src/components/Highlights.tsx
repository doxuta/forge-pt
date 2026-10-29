import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import { savedStats, statsQueryOptions } from "../data/stats.ts";
import { CheckCircleFillIcon, CheckIcon, CircleIcon } from "./icons.tsx";
import { CardHeader, TILE } from "./ui.tsx";
import { WeightCard } from "./WeightCard.tsx";

const UNIT = "ml-1 t-sub text-text-2";

/** The last weeks as checks (a week with enough sessions) and empty circles; this week last. */
function WeekChecks({
  weeks,
  target,
}: {
  weeks: Array<{ week: string; done: number }>;
  target: number;
}) {
  const passed = weeks.filter((w) => w.done >= target).length;
  return (
    <div
      role="img"
      aria-label={`${weeks.length} tuần qua: ${passed} tuần đủ ${target} buổi`}
      className="flex items-center justify-between"
    >
      {weeks.map((w) =>
        w.done >= target ? (
          <CheckCircleFillIcon key={w.week} className="size-4 text-training" />
        ) : (
          <CircleIcon key={w.week} className="size-4 text-text-3" />
        ),
      )}
    </div>
  );
}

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
          <CardHeader id={streakId} Icon={CheckIcon} tone="workout" title="Chuỗi tuần" />
          {stats.streakWeeks >= 1 ? (
            <p className="mt-auto pt-2">
              <span className="t-metric">{stats.streakWeeks}</span>
              <span className={UNIT}>tuần liền</span>
            </p>
          ) : (
            <p className="mt-auto pt-2 t-sub text-balance">
              {`Đủ ${stats.weekTarget} buổi tuần này là bắt đầu chuỗi.`}
            </p>
          )}
          <div className="mt-1 space-y-2 t-foot text-text-2">
            {stats.lastWeeks && stats.lastWeeks.length > 0 && (
              <WeekChecks weeks={stats.lastWeeks} target={stats.weekTarget} />
            )}
            {met ? (
              <p>Tuần này đã đủ buổi</p>
            ) : (
              stats.streakWeeks >= 1 && (
                <p>{`Tập đủ ${stats.weekTarget} buổi một tuần là chuỗi dài thêm 1 tuần.`}</p>
              )
            )}
          </div>
        </section>
      )}
    </div>
  );
}
