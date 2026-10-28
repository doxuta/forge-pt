import type { WeekStreak } from "@forge/engine";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { Card } from "konsta/react";
import { flushOutbox } from "../data/outbox.ts";
import { api } from "../lib/api.ts";
import { useOnline } from "./OfflineBadge.tsx";

export const statsQueryOptions = queryOptions({
  queryKey: ["stats"],
  queryFn: async () => {
    // Push a just-finished session first, so it is counted.
    await flushOutbox().catch(() => {});
    return api<WeekStreak>("/api/stats");
  },
});

/** Weekly streak on Hôm nay. Online only: offline or on any error it shows nothing. */
export function StreakCard() {
  const online = useOnline();
  const { data, isError } = useQuery(statsQueryOptions);
  if (!online || isError || !data) return null;
  // Always positive: a broken streak is simply not mentioned.
  return (
    <Card>
      {data.streakWeeks >= 1 && (
        <p className="font-semibold">{`Chuỗi ${data.streakWeeks} tuần đạt mục tiêu`}</p>
      )}
      <p>{`Tuần này ${data.thisWeekDone}/${data.weekTarget} buổi`}</p>
      {data.thisWeekDone >= data.weekTarget && <p>Tuần này đã đạt mục tiêu</p>}
    </Card>
  );
}
