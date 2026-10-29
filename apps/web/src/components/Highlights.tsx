import { localDate } from "@forge/engine";
import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import { savedStats, statsQueryOptions } from "../data/stats.ts";
import { numberVi } from "../lib/numbers.ts";
import { WeekBars } from "./charts.tsx";
import { MealsTile } from "./food/MealsCard.tsx";
import { CheckIcon, FlameIcon, TimerIcon } from "./icons.tsx";
import { IconDisc, TILE } from "./ui.tsx";
import { WeightCard } from "./WeightCard.tsx";

const FIGURE = "font-rounded text-[28px] leading-8 font-bold tabular-nums";
const UNIT = "ml-1 text-[15px] font-semibold text-text-2";

/** The last weeks as flames (a week with enough sessions) and dots; this week last. */
function WeekFlames({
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
      className="flex items-end justify-between"
    >
      {weeks.map((w) =>
        w.done >= target ? (
          <FlameIcon key={w.week} className="size-5 fill-streak/30 text-streak" />
        ) : (
          <span key={w.week} className="m-1.5 size-2 rounded-full bg-streak/25" />
        ),
      )}
    </div>
  );
}

/**
 * The 2 × 2 grid under the session card (spec addendum B.4): this week's minutes as columns, the
 * weekly streak with its last six weeks, the weight, and today's meals. Today's saved copies keep
 * them up offline; a tile with nothing to show stays away. Always positive: a broken streak is
 * simply not mentioned, and missed sessions are never counted.
 */
export function Highlights({ onLog }: { onLog: () => void }) {
  const { data } = useQuery(statsQueryOptions);
  const stats = data ?? savedStats();
  const weekId = useId();
  const streakId = useId();
  const today = localDate(new Date());
  // A copy saved before /api/stats had days reads as an empty week.
  const days = (stats?.days ?? []).map((d) => ({ day: d.day, value: d.minutes }));
  const minutes = days.reduce((sum, d) => sum + d.value, 0);
  const met = stats ? stats.thisWeekDone >= stats.weekTarget : false;
  return (
    <div className="card-in mx-safe-4 my-3 grid grid-cols-2 gap-3">
      {stats && (
        <section aria-labelledby={weekId} className={TILE}>
          <div className="flex items-center gap-2">
            <IconDisc Icon={TimerIcon} tone="workout" size="sm" />
            <h2 id={weekId} className="text-[15px] leading-5 font-semibold">
              Tuần này
            </h2>
          </div>
          <p className="mt-2">
            <span className={`${FIGURE} text-workout`}>{numberVi(minutes)}</span>
            <span className={UNIT}>phút</span>
          </p>
          <div className="mt-auto pt-2">
            {days.length === 7 ? (
              <WeekBars days={days} today={today} tone="workout" unit="phút" />
            ) : (
              <p className="text-[13px] text-text-2">Tập xong buổi đầu là thấy cột ở đây.</p>
            )}
          </div>
        </section>
      )}
      {stats && (
        <section aria-labelledby={streakId} className={TILE}>
          <div className="flex items-center gap-2">
            <IconDisc Icon={FlameIcon} tone="streak" size="sm" />
            <h2 id={streakId} className="text-[15px] leading-5 font-semibold">
              Chuỗi tuần
            </h2>
          </div>
          {stats.streakWeeks >= 1 ? (
            <p className="mt-2">
              <span className={`${FIGURE} text-streak`}>{stats.streakWeeks}</span>
              <span className={UNIT}>tuần liền</span>
            </p>
          ) : (
            <p className="mt-2 text-[15px] leading-5 font-semibold text-balance">
              {`Đủ ${stats.weekTarget} buổi tuần này là bắt đầu chuỗi.`}
            </p>
          )}
          <div className="mt-auto space-y-2 pt-2 text-[13px] leading-[18px] text-text-2">
            {stats.lastWeeks && stats.lastWeeks.length > 0 && (
              <WeekFlames weeks={stats.lastWeeks} target={stats.weekTarget} />
            )}
            {met ? (
              <p className="flex items-center gap-1 font-semibold text-text">
                <CheckIcon className="size-4 shrink-0 text-protein" />
                Tuần này đã đủ buổi
              </p>
            ) : (
              stats.streakWeeks >= 1 && (
                <p>{`Tập đủ ${stats.weekTarget} buổi một tuần là chuỗi dài thêm 1 tuần.`}</p>
              )
            )}
          </div>
        </section>
      )}
      <WeightCard />
      <MealsTile onLog={onLog} />
    </div>
  );
}
