import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth.ts";

// Unions are written by hand: this package does not depend on @forge/engine.
export type TemplateKey = "fb2" | "fb3" | "ul4" | "ulppl5";
export type SessionStatus = "in_progress" | "done" | "abandoned";
export type Feeling = "light" | "ok" | "hard";
export type PainKind = "acute" | "chronic";
export type PainSite =
  | "shoulder"
  | "elbow"
  | "wrist"
  | "lower_back"
  | "knee"
  | "hip"
  | "ankle"
  | "unknown";
export type SportKind = "football" | "badminton" | "run" | "other";

const userId = () =>
  uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });

export const programs = pgTable("programs", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: userId(),
  templateKey: text("template_key").$type<TemplateKey>().notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  active: boolean("active").notNull().default(true),
});

// Workout sessions. Login sessions live in `auth_sessions`. The client generates the id so a
// retried upload is idempotent.
export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey(),
    userId: userId(),
    programId: uuid("program_id")
      .notNull()
      .references(() => programs.id),
    templateKey: text("template_key").$type<TemplateKey>().notNull(),
    slotKey: text("slot_key").notNull(),
    status: text("status").$type<SessionStatus>().notNull(),
    plan: jsonb("plan").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    /** Time spent finished before each reopen ("Mở lại buổi"): not part of the session's minutes. */
    pausedMs: integer("paused_ms").notNull().default(0),
    srpe: integer("srpe"),
    feeling: text("feeling").$type<Feeling>(),
    jointPain: boolean("joint_pain"),
    deload: boolean("deload").notNull().default(false),
  },
  (t) => [
    check("sessions_status_check", sql`${t.status} in ('in_progress', 'done', 'abandoned')`),
    check("sessions_feeling_check", sql`${t.feeling} in ('light', 'ok', 'hard')`),
    check("sessions_srpe_check", sql`${t.srpe} between 1 and 10`),
    index("sessions_user_id_started_at_idx").on(t.userId, t.startedAt),
  ],
);

export const setLogs = pgTable(
  "set_logs",
  {
    id: uuid("id").primaryKey(),
    userId: userId(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    exerciseId: text("exercise_id").notNull(),
    setIndex: integer("set_index").notNull(),
    loadKg: numeric("load_kg", { precision: 6, scale: 2, mode: "number" }),
    reps: integer("reps").notNull(),
    rir: integer("rir"),
    pain: integer("pain"),
    /** Answer to "Đau mới hay đã lâu?"; null = not asked or not answered (read as acute). */
    painKind: text("pain_kind").$type<PainKind>(),
    /** Answer to "Đau ở đâu?"; null = not asked (pain under 3) or not answered. */
    painSite: text("pain_site").$type<PainSite>(),
    isWarmup: boolean("is_warmup").notNull().default(false),
    completedAt: timestamp("completed_at", { withTimezone: true }).notNull(),
    swappedFrom: text("swapped_from"),
  },
  (t) => [
    check("set_logs_reps_check", sql`${t.reps} between 0 and 100`),
    check("set_logs_rir_check", sql`${t.rir} between 0 and 10`),
    check("set_logs_pain_check", sql`${t.pain} between 0 and 10`),
    check("set_logs_pain_kind_check", sql`${t.painKind} in ('acute', 'chronic')`),
    check(
      "set_logs_pain_site_check",
      sql`${t.painSite} in ('shoulder', 'elbow', 'wrist', 'lower_back', 'knee', 'hip', 'ankle', 'unknown')`,
    ),
    index("set_logs_session_id_idx").on(t.sessionId),
  ],
);

export const sportSessions = pgTable(
  "sport_sessions",
  {
    id: uuid("id").primaryKey(),
    userId: userId(),
    kind: text("kind").$type<SportKind>().notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    durationMin: integer("duration_min").notNull(),
    srpe: integer("srpe").notNull(),
    outdoor: boolean("outdoor").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("sport_sessions_kind_check", sql`${t.kind} in ('football', 'badminton', 'run', 'other')`),
    check("sport_sessions_duration_min_check", sql`${t.durationMin} between 1 and 600`),
    check("sport_sessions_srpe_check", sql`${t.srpe} between 1 and 10`),
    index("sport_sessions_user_id_started_at_idx").on(t.userId, t.startedAt),
  ],
);
