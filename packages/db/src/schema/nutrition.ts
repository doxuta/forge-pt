import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth.ts";
import type { Goal } from "./profile.ts";

// Unions are written by hand: this package does not depend on @forge/engine.
export type WeighInStatus = "ok" | "confirmed" | "excluded";
export type TargetKind = "start" | "goal_change" | "weekly";
export type CheckinStatus =
  | "calibrating"
  | "few_weighins"
  | "too_little_data"
  | "adjusted"
  | "on_track"
  | "paused_screening"
  | "intake_off"
  | "recheck";
export type IntakeAnswer = "less" | "about" | "more";

const userId = () =>
  uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const weighIns = pgTable(
  "weigh_ins",
  {
    userId: userId(),
    day: date("day", { mode: "string" }).notNull(),
    kg: numeric("kg", { precision: 5, scale: 2, mode: "number" }).notNull(),
    status: text("status").$type<WeighInStatus>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.day] }),
    check("weigh_ins_kg_check", sql`${t.kg} between 30 and 250`),
    check("weigh_ins_status_check", sql`${t.status} in ('ok', 'confirmed', 'excluded')`),
  ],
);

export const energyTargets = pgTable(
  "energy_targets",
  {
    // insertion order = engine record order
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    userId: userId(),
    kind: text("kind").$type<TargetKind>().notNull(),
    weekStart: date("week_start", { mode: "string" }).notNull(),
    effectiveFrom: date("effective_from", { mode: "string" }).notNull(),
    targetKcal: integer("target_kcal").notNull(),
    maintenanceKcal: integer("maintenance_kcal").notNull(),
    prevTargetKcal: integer("prev_target_kcal"),
    status: text("status").$type<CheckinStatus>().notNull(),
    largeChangeDay: date("large_change_day", { mode: "string" }).notNull(),
    goal: text("goal").$type<Goal>().notNull(),
    ratePctPerWeek: numeric("rate_pct_per_week", {
      precision: 4,
      scale: 2,
      mode: "number",
    }).notNull(),
    inputs: jsonb("inputs").$type<Record<string, number | string>>().notNull(),
    undoneAt: timestamp("undone_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("energy_targets_user_id_idx").on(t.userId),
    uniqueIndex("energy_targets_weekly_week_idx")
      .on(t.userId, t.weekStart)
      .where(sql`${t.kind} = 'weekly'`),
    uniqueIndex("energy_targets_start_idx").on(t.userId).where(sql`${t.kind} = 'start'`),
    uniqueIndex("energy_targets_goal_change_day_idx")
      .on(t.userId, t.effectiveFrom)
      .where(sql`${t.kind} = 'goal_change'`),
    check("energy_targets_kind_check", sql`${t.kind} in ('start', 'goal_change', 'weekly')`),
    check(
      "energy_targets_status_check",
      sql`${t.status} in ('calibrating', 'few_weighins', 'too_little_data', 'adjusted', 'on_track', 'paused_screening', 'intake_off', 'recheck')`,
    ),
    check("energy_targets_target_kcal_check", sql`${t.targetKcal} > 0`),
    check("energy_targets_maintenance_kcal_check", sql`${t.maintenanceKcal} > 0`),
  ],
);

export const intakeReports = pgTable(
  "intake_reports",
  {
    userId: userId(),
    // Monday of the week the answer describes
    weekStart: date("week_start", { mode: "string" }).notNull(),
    answer: text("answer").$type<IntakeAnswer>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.weekStart] }),
    check("intake_reports_answer_check", sql`${t.answer} in ('less', 'about', 'more')`),
  ],
);

export const waistLogs = pgTable(
  "waist_logs",
  {
    userId: userId(),
    day: date("day", { mode: "string" }).notNull(),
    cm: numeric("cm", { precision: 5, scale: 1, mode: "number" }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.day] }),
    check("waist_logs_cm_check", sql`${t.cm} between 10 and 300`),
  ],
);
