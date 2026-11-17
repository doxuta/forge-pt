import { sql } from "drizzle-orm";
import {
  boolean,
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
export type FoodSize = "S" | "M" | "L";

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

// One logged line: a store dish (food_id + size) or a custom entry (both null). Name and numbers
// are a snapshot, so the dish store can change without touching logs. There is no meal table: the
// UI derives breakfast/lunch/dinner from logged_at.
export const foodLogItems = pgTable(
  "food_log_items",
  {
    // Client-generated, so a replayed food.log never adds a second row.
    id: uuid("id").primaryKey(),
    userId: userId(),
    // Vietnam local day of logged_at, like weigh_ins.day
    day: date("day", { mode: "string" }).notNull(),
    loggedAt: timestamp("logged_at", { withTimezone: true }).notNull(),
    foodId: text("food_id"),
    name: text("name").notNull(),
    size: text("size").$type<FoodSize>(),
    quantity: numeric("quantity", { precision: 3, scale: 1, mode: "number" }).notNull(),
    kcal: integer("kcal").notNull(),
    proteinG: numeric("protein_g", { precision: 5, scale: 1, mode: "number" }).notNull(),
    fatG: numeric("fat_g", { precision: 5, scale: 1, mode: "number" }),
    carbG: numeric("carb_g", { precision: 5, scale: 1, mode: "number" }),
    // From the store with verified=false: shown with "≈".
    estimate: boolean("estimate").notNull(),
    // Soft delete: a hard delete would let a replayed food.log bring the line back.
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index("food_log_items_user_id_day_idx").on(t.userId, t.day),
    check("food_log_items_size_check", sql`${t.size} in ('S', 'M', 'L')`),
    check("food_log_items_kind_check", sql`(${t.foodId} is null) = (${t.size} is null)`),
    check("food_log_items_name_check", sql`char_length(${t.name}) between 1 and 60`),
    check("food_log_items_quantity_check", sql`${t.quantity} between 0.5 and 10`),
    // 1,400 kcal × size L 1.4 × 10 = 19,600
    check("food_log_items_kcal_check", sql`${t.kcal} between 0 and 20000`),
    check(
      "food_log_items_grams_check",
      sql`${t.proteinG} >= 0 and ${t.fatG} >= 0 and ${t.carbG} >= 0`,
    ),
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

/** One night per wake-up day: bed and wake as typed (HH:MM, Vietnam time), minutes worked out. */
export const sleepLogs = pgTable(
  "sleep_logs",
  {
    userId: userId(),
    // The morning the night ended on
    day: date("day", { mode: "string" }).notNull(),
    bedTime: text("bed_time").notNull(),
    wakeTime: text("wake_time").notNull(),
    minutes: integer("minutes").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.day] }),
    check("sleep_logs_minutes_check", sql`${t.minutes} between 30 and 1080`),
  ],
);

/** "Bước chân": the daily average over the 7 days up to `day`, as the Health app shows it. */
export const stepLogs = pgTable(
  "step_logs",
  {
    userId: userId(),
    day: date("day", { mode: "string" }).notNull(),
    steps: integer("steps").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.day] }),
    check("step_logs_steps_check", sql`${t.steps} between 0 and 100000`),
  ],
);

export type DayFlagKind = "sick" | "travel" | "other";

/** A day the user marked as off the usual: ill, away, or another break. */
/**
 * "Ăn đủ, ngủ đủ": the owner's own word that on `day` he ate to his targets (`food`) or slept enough
 * the night that ended that morning (`sleep`), for a day he did not log. A statement, not a log:
 * nothing that reads food or sleep logs (the check-in's intake, the analysis gates, Món quen)
 * counts it. Only the screens that ask him to log show it as done.
 */
export const dayMarks = pgTable(
  "day_marks",
  {
    userId: userId(),
    day: date("day", { mode: "string" }).notNull(),
    food: boolean("food").notNull().default(false),
    sleep: boolean("sleep").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })],
);

export const dayFlags = pgTable(
  "day_flags",
  {
    userId: userId(),
    day: date("day", { mode: "string" }).notNull(),
    kind: text("kind").$type<DayFlagKind>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.day] }),
    check("day_flags_kind_check", sql`${t.kind} in ('sick', 'travel', 'other')`),
  ],
);
