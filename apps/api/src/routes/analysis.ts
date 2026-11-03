import {
  analyzeBody,
  type BodyAnalysis,
  focusCandidates,
  type LagSignal,
  lagSignals,
  type Muscle,
  type Site,
} from "@forge/engine";
import { Hono } from "hono";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { requireNotBlocked } from "../auth/screening-guard.ts";
import { loadBodyInputs } from "../training/body.ts";

/**
 * GET /api/body/analysis (addendum §11.2). Wave 1 reads only: `focus` holds what Forge suggests
 * (≥ 1 point, in placement order) and what waits for a measurement, never an applied priority.
 */
export type BodyAnalysisView = {
  analysis: BodyAnalysis;
  focus: {
    candidates: Array<{ muscle: Muscle; points: number; signals: LagSignal[] }>;
    pending: Array<{ muscle: Muscle; needs: Site[] }>;
  };
};

export function analysisRoutes(deps: AppDeps) {
  const { db, now } = deps;
  return new Hono<AuthVars>().get(
    "/body/analysis",
    requireUser(deps),
    requireNotBlocked(deps),
    async (c) => {
      const x = await loadBodyInputs(db, c.var.user.id, now());
      const { basePlanned } = x.training;
      // The same call analyzeBody makes, for the points and the pending sites it keeps inside.
      const lag = lagSignals({
        today: x.today,
        sex: x.profile.sex,
        heightCm: x.profile.heightCm,
        scans: x.scans,
        girths: x.girths,
        basePlanned,
      });
      return c.json({
        analysis: analyzeBody(x),
        focus: { candidates: focusCandidates(lag, basePlanned), pending: lag.pending },
      } satisfies BodyAnalysisView);
    },
  );
}
