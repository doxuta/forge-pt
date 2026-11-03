import { profiles } from "@forge/db";
import {
  analyzeBody,
  type BodyAnalysis,
  FOCUS,
  FOCUSABLE,
  type FocusView,
  localDate,
} from "@forge/engine";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { requireNotBlocked } from "../auth/screening-guard.ts";
import { readBody } from "../http/body.ts";
import { loadBodyInputs } from "../training/body.ts";

/** GET /api/body/analysis (addendum §11.2). 409 without a profile (as /api/body). */
export type BodyAnalysisView = { analysis: BodyAnalysis; focus: FocusView };

/** PUT /api/body/focus: null = Forge decides, [] = off, else the owner's muscles. */
export const focusBody = z.object({
  muscles: z
    .array(z.enum(FOCUSABLE, { error: "Nhóm cơ không có trong danh sách" }))
    .max(FOCUS.maxMuscles, "Chọn tối đa 3 nhóm ưu tiên")
    .refine((ms) => new Set(ms).size === ms.length, "Mỗi nhóm chỉ chọn một lần")
    .nullable(),
});

export function analysisRoutes(deps: AppDeps) {
  const { db, now } = deps;
  return new Hono<AuthVars>()
    .get("/body/analysis", requireUser(deps), requireNotBlocked(deps), async (c) => {
      const { input, focus } = await loadBodyInputs(db, c.var.user.id, now());
      return c.json({ analysis: analyzeBody(input), focus } satisfies BodyAnalysisView);
    })
    .put("/body/focus", requireUser(deps), requireNotBlocked(deps), async (c) => {
      const body = await readBody(c, focusBody);
      if (!body.ok) return body.response;
      const { muscles } = body.data;
      const userId = c.var.user.id;
      const at = now();
      const [profile] = await db
        .select({ focusMuscles: profiles.focusMuscles, focusSince: profiles.focusSince })
        .from(profiles)
        .where(eq(profiles.userId, userId));
      if (!profile) throw new HTTPException(409, { message: "Cần điền hồ sơ trước" });
      // A set, not a list: the engine orders the muscles itself, so a new order keeps the date.
      const same =
        muscles !== null &&
        muscles.length > 0 &&
        profile.focusMuscles?.length === muscles.length &&
        muscles.every((m) => profile.focusMuscles?.includes(m));
      await db
        .update(profiles)
        .set({
          focusMuscles: muscles,
          focusSince:
            muscles === null || muscles.length === 0
              ? null
              : same
                ? profile.focusSince
                : localDate(at),
        })
        .where(eq(profiles.userId, userId));
      const { focus } = await loadBodyInputs(db, userId, at);
      return c.json({ focus });
    });
}
