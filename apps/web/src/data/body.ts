import type { GirthLog, GirthReading, Site } from "@forge/engine";
import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { api, postJson } from "../lib/api.ts";

/** GET /api/body, as `BodyView` in apps/api/src/routes/body.ts (web does not depend on @forge/api). */
export type BodyView = {
  today: string;
  cadenceDays: 3 | 7;
  due: boolean;
  lastDay: string | null;
  series: Record<Site, GirthLog[]>;
  readings: GirthReading[];
};

/** One site of POST /api/measurements' answer, as `MeasureResult` in the API. */
export type MeasureResult =
  | { site: Site; saved: true; cm: number }
  | { site: Site; saved: false; reason: "repeat"; tolerance: number }
  | { site: Site; saved: false; reason: "jump"; previous: { day: string | null; cm: number } };

export const bodyQueryOptions = queryOptions({
  queryKey: ["body"],
  queryFn: () => api<BodyView>("/api/body"),
});

/**
 * POST /api/measurements (Nhập số đo and Hỏi Forge): each site saved, or held for a jump or a
 * third reading. Refreshes what reads them: the waist can flip the "lean" flag, so today's targets
 * move too.
 */
export async function saveMeasurements(
  queryClient: QueryClient,
  entries: Array<{ site: Site; readings: number[]; confirm?: true }>,
): Promise<MeasureResult[]> {
  const { results } = await postJson<{ results: MeasureResult[] }>("/api/measurements", {
    entries,
  });
  for (const key of ["body", "progress", "stats", "targets", "analysis"])
    void queryClient.invalidateQueries({ queryKey: [key] });
  return results;
}
