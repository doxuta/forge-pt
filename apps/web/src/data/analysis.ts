import type { BodyAnalysis, FocusView, Muscle } from "@forge/engine";
import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { api, putJson } from "../lib/api.ts";

/** GET /api/body/analysis, as `BodyAnalysisView` in apps/api/src/routes/analysis.ts. */
export type BodyAnalysisView = { analysis: BodyAnalysis; focus: FocusView };

export const analysisQueryOptions = queryOptions({
  queryKey: ["analysis"],
  queryFn: () => api<BodyAnalysisView>("/api/body/analysis"),
});

/**
 * PUT /api/body/focus (null = Forge decides, [] = off, else the owner's muscles), then refreshes
 * what plans with it: the next session, the week and Tiến độ's lifts.
 */
export async function saveFocus(
  queryClient: QueryClient,
  muscles: readonly Muscle[] | null,
): Promise<FocusView> {
  const { focus } = await putJson<{ focus: FocusView }>("/api/body/focus", { muscles });
  queryClient.setQueryData<BodyAnalysisView>(["analysis"], (v) => v && { ...v, focus });
  for (const queryKey of [["sessions", "next"], ["week"], ["progress"]])
    void queryClient.invalidateQueries({ queryKey });
  return focus;
}
