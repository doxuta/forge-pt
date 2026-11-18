import { exerciseById } from "@forge/content";
import { dayFlags, programs } from "@forge/db";
import {
  addDays,
  blockIds,
  localDate,
  PROGRAMME_SUGGEST,
  plyoContacts,
  projectSlots,
  projectWeek,
  type Reason,
  sessionMinutes,
  slotsLeft,
  suggestProgramme,
  TEMPLATES,
  type WeekOverview,
  type WeekSession,
  type WeekStall,
  weekStartLocal,
  weekVolume,
} from "@forge/engine";
import { and, desc, eq, gte } from "drizzle-orm";
import { Hono } from "hono";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { requireNotBlocked } from "../auth/screening-guard.ts";
import { loadEngineInputs } from "../training/assemble.ts";
import { chosenSlot } from "../training/choice.ts";

/** `firstExerciseId` of a session's plan, or nothing for an empty one. */
const first = (exercises: ReadonlyArray<{ exerciseId: string }>) =>
  exercises[0] ? { firstExerciseId: exercises[0].exerciseId } : {};

/** A session's plyo and core lifts for its rows on Tuần (spec §4.1), each field only when any. */
function blocks(ids: readonly string[]) {
  const { plyo, core } = blockIds(ids, exerciseById);
  return { ...(plyo.length > 0 && { plyoIds: plyo }), ...(core.length > 0 && { coreIds: core }) };
}

export function weekRoutes(deps: AppDeps) {
  const { db, now } = deps;
  return new Hono<AuthVars>().get(
    "/week",
    requireUser(deps),
    requireNotBlocked(deps),
    async (c) => {
      const at = now();
      const { next, input, cycleSlotKey, sessions, lastExerciseForItem, focus } =
        await loadEngineInputs(db, c.var.user.id, at, undefined, { forecast: true });
      const weekStart = weekStartLocal(at);
      // An in-progress session is not final yet; abandoned ones are listed but do not count.
      const thisWeek = sessions.filter(
        (s) => weekStartLocal(s.startedAt) === weekStart && s.status !== "in_progress",
      );
      const done = thisWeek.filter((s) => s.status === "done").length;
      const slots = TEMPLATES[input.templateKey].slots;
      // ?slot=&from=: the week as it runs from the session skipped to (see chosenSlot).
      const slotKey = chosenSlot(
        input.templateKey,
        next.slotKey,
        c.req.query("slot"),
        c.req.query("from"),
      );
      if (slotKey === null)
        return c.json({ error: "invalid", message: "Giáo án không có buổi này" }, 422);
      const keys = projectSlots({
        templateKey: input.templateKey,
        cycleSlotKey,
        next: slotKey === next.slotKey ? next : { slotKey, reasons: [] },
        count: slotsLeft({ slots: slots.length, done, now: at }),
        now: at,
      });
      // A plan pain left empty is no session to plan ("0 bài · 5 phút"); Hôm nay says rest.
      const plans = projectWeek(input, keys).filter((p) => p.exercises.length > 0);
      // A programme of fewer days, offered after two thin weeks (suggestProgramme): only an offer,
      // Tuần này saves it through the profile when the lifter taps it.
      const userId = c.var.user.id;
      const [[program], flags] = await Promise.all([
        db
          .select({ startedAt: programs.startedAt })
          .from(programs)
          .where(and(eq(programs.userId, userId), eq(programs.active, true)))
          .orderBy(desc(programs.startedAt))
          .limit(1),
        db
          .select({ day: dayFlags.day })
          .from(dayFlags)
          .where(
            and(
              eq(dayFlags.userId, userId),
              gte(dayFlags.day, addDays(weekStart, -7 * PROGRAMME_SUGGEST.weeks)),
            ),
          ),
      ]);
      const programme =
        program &&
        suggestProgramme({
          today: localDate(at),
          // A program has no days column: its template has one slot per training day.
          daysPerWeek: slots.length,
          programStart: localDate(program.startedAt),
          sessionDays: sessions
            .filter((s) => s.status === "done")
            .map((s) => localDate(s.startedAt)),
          flaggedDays: flags.map((f) => f.day),
        });
      const slotName = (key: string) => slots.find((s) => s.key === key)?.nameVi ?? key;

      const overview: WeekOverview = {
        weekStart,
        templateKey: input.templateKey,
        offered: next.slotKey,
        sessions: [
          ...thisWeek.map(
            (s): WeekSession => ({
              id: s.id,
              slotKey: s.slotKey,
              nameVi: s.plan.nameVi || slotName(s.slotKey),
              status: s.status as "done" | "abandoned",
              day: localDate(s.startedAt),
              minutes: s.finishedAt ? sessionMinutes(s, s.finishedAt) : s.plan.estimatedMinutes,
              ...first(s.plan.exercises),
              // What was done, swaps included: the stored plan keeps the lift a swap replaced. Working
              // sets only, as plyoContacts: a pain report is a 0-rep warm-up row on the lift it hurt.
              ...blocks(s.logs.filter((l) => !l.isWarmup).map((l) => l.exerciseId)),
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
              ...blocks(p.exercises.map((e) => e.exerciseId)),
            }),
          ),
        ],
        volume: weekVolume({
          logs: thisWeek.flatMap((s) => s.logs),
          plans,
          byId: exerciseById,
          level: input.level,
          focus: focus.muscles,
        }),
        plyoContacts: plyoContacts(
          thisWeek.flatMap((s) => s.logs),
          plans,
          exerciseById,
        ),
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
        ...(programme && { programme }),
      };
      return c.json(overview);
    },
  );
}
