import { z } from "zod";
import type { PlannedSession } from "./domain.ts";

// Offline outbox ops shared by the web client and POST /api/sync. Unknown keys (e.g. itemKey on a
// set log) are stripped. Bounds match the set_logs / sessions / sport_sessions CHECKs.

const sessionStart = z.object({
  op: z.literal("session.start"),
  id: z.uuid(),
  slotKey: z.string().min(1),
  templateKey: z.enum(["ul4", "ulppl5"]),
  plan: z.custom<PlannedSession>(
    (v) =>
      typeof v === "object" &&
      v !== null &&
      Array.isArray((v as { exercises?: unknown }).exercises) &&
      Array.isArray((v as { reasons?: unknown }).reasons),
  ),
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

export const syncOpSchema = z.discriminatedUnion("op", [
  sessionStart,
  setLog,
  sessionFinish,
  sessionAbandon,
  sportLog,
]);

export type SyncOp = z.infer<typeof syncOpSchema>;

/** `op` is the raw string the client sent, so the outbox can match rejections by (id, op). */
export type SyncResult = {
  applied: number;
  duplicates: number;
  rejected: Array<{ id: string; op: string; error: "invalid" | "forbidden" | "unknown_session" }>;
};
