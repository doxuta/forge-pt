import { z } from "zod";
import type { PlannedSession } from "./domain.ts";
import { FOOD_QTY, FOOD_SIZES } from "./food.ts";
import { localDate } from "./time.ts";

// Offline outbox ops shared by the web client and POST /api/sync. Unknown keys (e.g. itemKey on a
// set log) are stripped. Bounds match the set_logs / sessions / sport_sessions / food_log_items
// CHECKs.

const templateKey = z.enum(["ul4", "ulppl5"]);

// ruleId stays a plain string: a plan cached by an older build may carry a rule this build no
// longer knows, and rejecting it would dead-letter that whole workout (explain() shows a generic card).
const reason = z.object({
  ruleId: z.string().min(1),
  params: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
});

/** The full PlannedSession shape, so the server never stores a plan it cannot read back. */
export const plannedSessionShape = z.object({
  templateKey,
  slotKey: z.string().min(1),
  nameVi: z.string(),
  exercises: z.array(
    z.object({
      itemKey: z.string().min(1),
      exerciseId: z.string().min(1),
      role: z.enum(["plyo", "main", "secondary", "accessory"]),
      sets: z.array(
        z.object({
          targetReps: z.tuple([z.int().min(0), z.int().min(0)]),
          targetRir: z.int().min(0).nullable(),
          // min(0), not gt(0): a rounded-down cut can plan 0 kg, and that must not block a start.
          loadKg: z.number().min(0).nullable(),
        }),
      ),
      restSec: z.number().min(0),
      substitutes: z.array(z.string()),
      reasons: z.array(reason),
    }),
  ),
  estimatedMinutes: z.number().min(0),
  deload: z.boolean(),
  reasons: z.array(reason),
});

/** Type guard over the shape; keeps the domain type (zod would widen ruleId to string). */
export const isPlannedSession = (v: unknown): v is PlannedSession =>
  plannedSessionShape.safeParse(v).success;

const sessionStart = z.object({
  op: z.literal("session.start"),
  id: z.uuid(),
  slotKey: z.string().min(1),
  templateKey,
  // custom, not the shape itself: parsing through it would strip unknown keys from the stored plan.
  plan: z.custom<PlannedSession>(isPlannedSession),
  startedAt: z.iso.datetime(),
});

const setLog = z.object({
  op: z.literal("set.log"),
  id: z.uuid(),
  sessionId: z.uuid(),
  exerciseId: z.string().min(1),
  setIndex: z.int().min(0),
  loadKg: z.number().gt(0).max(500).nullable(),
  reps: z.int().min(0).max(100),
  rir: z.int().min(0).max(10).nullable(),
  pain: z.int().min(0).max(10).nullable(),
  isWarmup: z.boolean(),
  completedAt: z.iso.datetime(),
  swappedFrom: z.string().nullable(),
});

const sessionFinish = z.object({
  op: z.literal("session.finish"),
  id: z.uuid(),
  finishedAt: z.iso.datetime(),
  srpe: z.int().min(1).max(10),
  feeling: z.enum(["light", "ok", "hard"]).nullable(),
  jointPain: z.boolean().nullable(),
});

const sessionAbandon = z.object({
  op: z.literal("session.abandon"),
  id: z.uuid(),
  at: z.iso.datetime(),
  reason: z.enum(["emergency", "user"]),
});

const sportLog = z.object({
  op: z.literal("sport.log"),
  id: z.uuid(),
  kind: z.enum(["football", "badminton", "run", "other"]),
  startedAt: z.iso.datetime(),
  durationMin: z.int().min(1).max(600),
  srpe: z.int().min(1).max(10),
  outdoor: z.boolean(),
});

// Grams fit food_log_items' numeric(5,1); kcal fits its check (1,400 kcal × L 1.4 × 10 = 19,600).
const grams = z.number().min(0).max(9999);
const CUSTOM_MAX = { kcal: 3000, grams: 300 };

const foodLog = z
  .object({
    op: z.literal("food.log"),
    id: z.uuid(),
    loggedAt: z.iso.datetime(),
    // Sent rather than taken from the server clock: an op replayed after a night offline must
    // still land on the day it was eaten.
    day: z.iso.date(),
    foodId: z.string().min(1).nullable(),
    name: z.string().normalize("NFC").trim().min(1).max(60),
    size: z.enum(FOOD_SIZES).nullable(),
    quantity: z.number().min(FOOD_QTY.min).max(FOOD_QTY.max).multipleOf(FOOD_QTY.step),
    kcal: z.int().min(0).max(20000),
    proteinG: grams,
    fatG: grams.nullish(),
    carbG: grams.nullish(),
  })
  .refine((o) => o.day === localDate(new Date(o.loggedAt)), {
    message: "day is not the Vietnam day of loggedAt",
  })
  // A store dish needs a size (the server recomputes its numbers); a custom entry has none and
  // carries its line total as typed.
  .refine(
    (o) =>
      o.foodId === null
        ? o.size === null &&
          o.kcal <= CUSTOM_MAX.kcal &&
          [o.proteinG, o.fatG ?? 0, o.carbG ?? 0].every((g) => g <= CUSTOM_MAX.grams)
        : o.size !== null,
    { message: "size or numbers do not fit the entry kind" },
  );

// Soft delete: a replayed food.log must not bring a deleted line back.
const foodDelete = z.object({
  op: z.literal("food.delete"),
  id: z.uuid(),
  at: z.iso.datetime(),
});

export const syncOpSchema = z.discriminatedUnion("op", [
  sessionStart,
  setLog,
  sessionFinish,
  sessionAbandon,
  sportLog,
  foodLog,
  foodDelete,
]);

export type SyncOp = z.infer<typeof syncOpSchema>;

/** `op` is the raw string the client sent, so the outbox can match rejections by (id, op). */
export type SyncResult = {
  applied: number;
  duplicates: number;
  rejected: Array<{ id: string; op: string; error: "invalid" | "forbidden" | "unknown_session" }>;
};
