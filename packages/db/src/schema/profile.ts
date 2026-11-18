import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth.ts";

// Unions are written by hand: this package does not depend on @forge/engine.
export type Sex = "male" | "female";
export type JobActivity = "sedentary" | "light" | "moderate" | "heavy";
export type Goal = "gain" | "lose" | "recomp";
export type Level = "novice" | "intermediate" | "advanced";
export type ScreeningStatus = "clear" | "see_doctor" | "blocked";
/** Muscles a priority can name (the engine's FOCUSABLE). */
export type FocusMuscle =
  | "chest"
  | "lats"
  | "upper_back"
  | "quads"
  | "hamstrings"
  | "glutes"
  | "side_delts"
  | "biceps"
  | "triceps"
  | "rear_delts"
  | "calves"
  | "abs";

const userId = () =>
  uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });

const kg = (name: string) => numeric(name, { precision: 6, scale: 2, mode: "number" });
const cm = (name: string) => numeric(name, { precision: 5, scale: 1, mode: "number" });

export const profiles = pgTable(
  "profiles",
  {
    userId: userId().primaryKey(),
    sex: text("sex").$type<Sex>().notNull(),
    birthYear: integer("birth_year").notNull(),
    heightCm: cm("height_cm").notNull(),
    weightKg: kg("weight_kg").notNull(),
    waistCm: cm("waist_cm"),
    neckCm: cm("neck_cm"),
    jobActivity: text("job_activity").$type<JobActivity>().notNull(),
    goal: text("goal").$type<Goal>().notNull(),
    ratePctPerWeek: numeric("rate_pct_per_week", {
      precision: 4,
      scale: 2,
      mode: "number",
    }).notNull(),
    level: text("level").$type<Level>().notNull(),
    daysPerWeek: integer("days_per_week").notNull(),
    minutesPerSession: integer("minutes_per_session").notNull(),
    preferredTime: text("preferred_time"),
    /**
     * "HH:MM" the morning reminders (weigh-in, Monday's check-in) start at; null = 07:00, or the
     * usual wake time when the sleep logs say later (morningStart in @forge/engine).
     */
    reminderTime: text("reminder_time"),
    gymHasAc: boolean("gym_has_ac"),
    /** How often the app asks for the tape measurements: every 7 or every 3 days. */
    measureCadenceDays: smallint("measure_cadence_days").$type<3 | 7>().notNull().default(7),
    /**
     * False: "Chỉ cần cân". Hôm nay stops asking for food (no food rows, no rings, no missed-days
     * ask); the check-in's rules are the same, fed by the weigh-ins as before.
     */
    logFood: boolean("log_food").notNull().default(true),
    /** Priority muscles: null = Forge picks them, [] = none, else the owner's (at most 3). */
    focusMuscles: text("focus_muscles").array().$type<FocusMuscle[]>(),
    /** The day the owner's set last changed; null unless the owner picked. */
    focusSince: date("focus_since", { mode: "string" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("profiles_sex_check", sql`${t.sex} in ('male', 'female')`),
    check(
      "profiles_job_activity_check",
      sql`${t.jobActivity} in ('sedentary', 'light', 'moderate', 'heavy')`,
    ),
    check("profiles_goal_check", sql`${t.goal} in ('gain', 'lose', 'recomp')`),
    check("profiles_level_check", sql`${t.level} in ('novice', 'intermediate', 'advanced')`),
    check("profiles_days_per_week_check", sql`${t.daysPerWeek} in (2, 3, 4, 5)`),
    check("profiles_minutes_per_session_check", sql`${t.minutesPerSession} in (45, 60, 75, 90)`),
    check("profiles_measure_cadence_days_check", sql`${t.measureCadenceDays} in (3, 7)`),
    check(
      "profiles_focus_muscles_check",
      sql`${t.focusMuscles} is null or (cardinality(${t.focusMuscles}) <= 3 and ${t.focusMuscles} <@ array['chest', 'lats', 'upper_back', 'quads', 'hamstrings', 'glutes', 'side_delts', 'biceps', 'triceps', 'rear_delts', 'calves', 'abs']::text[])`,
    ),
  ],
);

export const screenings = pgTable(
  "screenings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: userId(),
    answers: jsonb("answers").notNull(),
    status: text("status").$type<ScreeningStatus>().notNull(),
    limits: jsonb("limits").notNull(),
    attestedAt: timestamp("attested_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("screenings_status_check", sql`${t.status} in ('clear', 'see_doctor', 'blocked')`)],
);

export const userEquipment = pgTable(
  "user_equipment",
  {
    userId: userId(),
    equipmentId: text("equipment_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.equipmentId] })],
);

export const declaredLoads = pgTable(
  "declared_loads",
  {
    userId: userId(),
    exerciseId: text("exercise_id").notNull(),
    loadKg: kg("load_kg").notNull(),
    reps: integer("reps").notNull(),
    declaredAt: timestamp("declared_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.exerciseId] })],
);
