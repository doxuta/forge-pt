import type { TodayTargets } from "@forge/engine";
import type { QueryClient } from "@tanstack/react-query";
import { putJson } from "../lib/api.ts";

/**
 * "Ăn đủ, ngủ đủ" on days he did not log (PUT /api/day-marks): `food` and `sleep` set as given,
 * true or false, on each day. Refreshes today's targets, which list the marks and the days still
 * missing. Online only.
 * ponytail: not through the outbox; a mark is a catch-up, done when there is a signal.
 */
export async function saveDayMarks(
  queryClient: QueryClient,
  days: readonly string[],
  set: { food?: boolean; sleep?: boolean },
): Promise<void> {
  if (days.length === 0) return;
  const targets = await putJson<TodayTargets>("/api/day-marks", { days, ...set });
  queryClient.setQueryData(["targets", "today"], targets);
}
