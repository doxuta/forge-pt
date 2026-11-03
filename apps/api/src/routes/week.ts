import { exerciseById } from "@forge/content";
import {
  addDays,
  localDate,
  localMidnight,
  projectSlots,
  projectWeek,
  type Reason,
  slotsLeft,
  TEMPLATES,
  type WeekOverview,
  type WeekSession,
  type WeekStall,
  weekStartLocal,
  weekVolume,
} from "@forge/engine";
import { Hono } from "hono";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { requireNotBlocked } from "../auth/screening-guard.ts";
import { loadEngineInputs } from "../training/assemble.ts";

/** `firstExerciseId` of a session's plan, or nothing for an empty one. */
const first = (exercises: ReadonlyArray<{ exerciseId: string }>) =>
  exercises[0] ? { firstExerciseId: exercises[0].exerciseId } : {};

export function weekRoutes(deps: AppDeps) {
  const { db, now } = deps;
  return new Hono<AuthVars>().get(
    "/week",
    requireUser(deps),
    requireNotBlocked(deps),
    async (c) => {
      const at = now();
      const { next, input, cycleSlotKey, sessions, lastExerciseForItem, focus } =
        await loadEngineInputs(db, c.var.user.id, at);
      const weekStart = weekStartLocal(at);
      const from = localMidnight(weekStart);
      const to = localMidnight(addDays(weekStart, 7));
      // An in-progress session is not final yet; abandoned ones are listed but do not count.
      const thisWeek = sessions.filter(
        (s) => weekStartLocal(s.startedAt) === weekStart && s.status !== "in_progress",
      );
      const done = thisWeek.filter((s) => s.status === "done").length;
      const slots = TEMPLATES[input.templateKey].slots;
      const keys = projectSlots({
        templateKey: input.templateKey,
        cycleSlotKey,
        next,
        count: slotsLeft({ slots: slots.length, done, now: at }),
        now: at,
      });
      const plans = projectWeek(input, keys);
      const slotName = (key: string) => slots.find((s) => s.key === key)?.nameVi ?? key;

      const overview: WeekOverview = {
        weekStart,
        sessions: [
          ...thisWeek.map(
            (s): WeekSession => ({
              id: s.id,
              slotKey: s.slotKey,
              nameVi: s.plan.nameVi || slotName(s.slotKey),
              status: s.status as "done" | "abandoned",
              day: localDate(s.startedAt),
              minutes: s.finishedAt
                ? Math.round((s.finishedAt.getTime() - s.startedAt.getTime()) / 60_000)
                : s.plan.estimatedMinutes,
              ...first(s.plan.exercises),
            }),
          ),
          ...plans.map(
            (p): WeekSession => ({
              slotKey: p.slotKey,
              nameVi: p.nameVi || slotName(p.slotKey),
              status: "planned",
              day: null,
              minutes: p.estimatedMinutes,
              ...first(p.exercises),
            }),
          ),
        ],
        volume: weekVolume({
          logs: thisWeek.flatMap((s) => s.logs),
          plans,
          byId: exerciseById,
          from,
          to,
          level: input.level,
          focus: focus.muscles,
        }),
        deload: input.deloadReason ? { ruleId: input.deloadReason } : null,
        stalls: [...input.stallActions].flatMap(([itemKey, action]): WeekStall[] => {
          // The lift the action is about (the builder's own map leaves out a cut's "keep").
          const ex = exerciseById(lastExerciseForItem.get(itemKey) ?? "");
          if (!ex) return [];
          const reason: Reason =
            action === "keep"
              ? { ruleId: "progress.cut_expectation" }
              : { ruleId: "stall.detected", params: { step: action } };
          return [{ itemKey, exerciseId: ex.id, nameVi: ex.nameVi, action, reason }];
        }),
        // Same target as /api/stats: one rest slot of slack per week.
        weekTarget: Math.max(1, slots.length - 1),
        templateSlots: slots.length,
      };
      return c.json(overview);
    },
  );
}
