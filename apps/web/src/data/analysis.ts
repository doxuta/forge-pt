import type { BodyAnalysis, LagSignal, Muscle, Site } from "@forge/engine";
import { queryOptions } from "@tanstack/react-query";
import { api } from "../lib/api.ts";

/** GET /api/body/analysis, as `BodyAnalysisView` in apps/api/src/routes/analysis.ts. */
export type BodyAnalysisView = {
  analysis: BodyAnalysis;
  focus: {
    candidates: Array<{ muscle: Muscle; points: number; signals: LagSignal[] }>;
    pending: Array<{ muscle: Muscle; needs: Site[] }>;
  };
};

export const analysisQueryOptions = queryOptions({
  queryKey: ["analysis"],
  queryFn: () => api<BodyAnalysisView>("/api/body/analysis"),
});
