import type { HabitStatus, MissState, WeekStreak } from "@forge/engine";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { Card } from "konsta/react";
import { useState } from "react";
import { flushOutbox } from "../data/outbox.ts";
import { api } from "../lib/api.ts";
import { useOnline } from "../lib/online.ts";
import { CheckIcon, FlameIcon } from "./icons.tsx";
import { WhySheet } from "./WhySheet.tsx";

/** GET /api/stats: `habit` is null without an active program. */
export type Stats = WeekStreak & { habit: HabitStatus | null };

// A state, never a count: Hôm nay never says how many sessions were missed.
const RETURN_LINE: Record<Exclude<MissState, "none">, string> = {
  once: "Hôm nay tập lại là giữ được nhịp. Buổi ngắn 25 phút cũng được tính.",
  twice_plus: "Quay lại thôi, không cần bù. Buổi ngắn 25 phút hôm nay cũng được tính.",
};

export const statsQueryOptions = queryOptions({
  queryKey: ["stats"],
  queryFn: async () => {
    // Push a just-finished session first, so it is counted.
    await flushOutbox().catch(() => {});
    return api<Stats>("/api/stats");
  },
});

/**
 * This week's sessions as a ring. A progressbar for screen readers, so the drawing stays hidden
 * and no text in it repeats "Tuần này". pathLength 100: the dash is the share of the target,
 * never past a full turn, and nothing is drawn at 0 (a round cap would leave a dot).
 */
function WeekRing({ done, target }: { done: number; target: number }) {
  const share = target > 0 ? Math.min(done / target, 1) : 0;
  const dash = Math.round(share * 1000) / 10;
  return (
    <div
      role="progressbar"
      aria-label="Buổi tập tuần này"
      aria-valuemin={0}
      aria-valuemax={target}
      aria-valuenow={Math.min(done, target)}
      aria-valuetext={`${done}/${target} buổi`}
      className="relative size-16 shrink-0"
    >
      <svg viewBox="0 0 64 64" aria-hidden="true" className="size-16 -rotate-90">
        <circle cx="32" cy="32" r="28" fill="none" strokeWidth="7" className="stroke-accent/15" />
        {dash > 0 && (
          <circle
            data-arc
            cx="32"
            cy="32"
            r="28"
            fill="none"
            strokeWidth="7"
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${dash} 100`}
            className="stroke-accent"
          />
        )}
      </svg>
      <span
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-center text-lg font-semibold"
      >
        {done}
        <span className="text-sm font-normal text-text/65">{`/${target}`}</span>
      </span>
    </div>
  );
}

/**
 * Holds the week card's place while /api/stats loads, so the session card below does not jump
 * down under a thumb aimed at "Bắt đầu". Decorative: no progressbar until there is a number.
 */
function WeekCardPlaceholder() {
  return (
    <Card raised>
      <div
        data-testid="week-card-placeholder"
        aria-hidden="true"
        className="flex items-center gap-4"
      >
        {/* The ring's empty track: 7 of 64 units, as WeekRing draws it. */}
        <div className="size-16 shrink-0 rounded-full border-[7px] border-accent/15" />
        <div className="flex-1 space-y-2.5 motion-safe:animate-pulse">
          <div className="h-4 w-40 rounded-full bg-black/10" />
          <div className="h-3.5 w-52 max-w-full rounded-full bg-black/5" />
        </div>
      </div>
    </Card>
  );
}

/** Weekly streak on Hôm nay. Online only: offline or on any error it shows nothing. */
export function StreakCard() {
  const online = useOnline();
  const { data, isError, isPending, failureCount } = useQuery(statsQueryOptions);
  const [whyOpen, setWhyOpen] = useState(false);
  if (!online || isError) return null;
  // Only until the first try fails: offline at launch the retries take ~7 s, and the card is gone
  // either way, so it leaves now rather than after the thumb has found Bắt đầu.
  if (isPending) return failureCount === 0 ? <WeekCardPlaceholder /> : null;
  const habit = data.habit?.expectedToday ? data.habit : null;
  // Always positive: a broken streak is simply not mentioned.
  return (
    <Card raised>
      <div className="flex items-center gap-4">
        <WeekRing done={data.thisWeekDone} target={data.weekTarget} />
        <div className="min-w-0 space-y-1 text-[15px]">
          <p className="text-[17px] font-semibold">{`Tuần này ${data.thisWeekDone}/${data.weekTarget} buổi`}</p>
          {data.streakWeeks >= 1 && (
            <p className="flex items-center gap-1.5">
              <FlameIcon className="size-5 shrink-0 text-accent" />
              {`Chuỗi ${data.streakWeeks} tuần đạt mục tiêu`}
            </p>
          )}
          {data.thisWeekDone >= data.weekTarget && (
            <p className="flex items-center gap-1.5">
              <CheckIcon className="size-5 shrink-0 text-[#15803d]" />
              Tuần này đã đạt mục tiêu
            </p>
          )}
        </div>
      </div>
      {habit && habit.missState !== "none" && (
        <div className="mt-3 border-t border-black/5 pt-3 text-[15px]">
          <p>{RETURN_LINE[habit.missState]}</p>
          <button
            type="button"
            className="block min-h-11 py-2 text-accent underline"
            onClick={() => setWhyOpen(true)}
          >
            Vì sao nên tập lại?
          </button>
          {whyOpen && <WhySheet reasons={habit.reasons} onClose={() => setWhyOpen(false)} />}
        </div>
      )}
    </Card>
  );
}
