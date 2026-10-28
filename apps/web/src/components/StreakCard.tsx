import type { Reason, WeekStreak } from "@forge/engine";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { Card } from "konsta/react";
import { useState } from "react";
import { flushOutbox } from "../data/outbox.ts";
import { api } from "../lib/api.ts";
import { useOnline } from "./OfflineBadge.tsx";
import { WhySheet } from "./WhySheet.tsx";

// Local mirror of the engine's habit.ts (Part 4 Task 8); switch to the engine types once merged.
export type MissState = "none" | "once" | "twice_plus";
export interface HabitStatus {
  expectedToday: boolean;
  trainedToday: boolean;
  missState: MissState;
  reasons: Reason[];
}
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

/** Weekly streak on Hôm nay. Online only: offline or on any error it shows nothing. */
export function StreakCard() {
  const online = useOnline();
  const { data, isError } = useQuery(statsQueryOptions);
  const [whyOpen, setWhyOpen] = useState(false);
  if (!online || isError || !data) return null;
  const habit = data.habit?.expectedToday ? data.habit : null;
  // Always positive: a broken streak is simply not mentioned.
  return (
    <Card>
      {data.streakWeeks >= 1 && (
        <p className="font-semibold">{`Chuỗi ${data.streakWeeks} tuần đạt mục tiêu`}</p>
      )}
      <p>{`Tuần này ${data.thisWeekDone}/${data.weekTarget} buổi`}</p>
      {data.thisWeekDone >= data.weekTarget && <p>Tuần này đã đạt mục tiêu</p>}
      {habit && habit.missState !== "none" && (
        <>
          <p className="mt-2">{RETURN_LINE[habit.missState]}</p>
          <button
            type="button"
            className="block min-h-11 py-2 text-accent underline"
            onClick={() => setWhyOpen(true)}
          >
            Vì sao?
          </button>
          {whyOpen && <WhySheet reasons={habit.reasons} onClose={() => setWhyOpen(false)} />}
        </>
      )}
    </Card>
  );
}
