import { sql } from "drizzle-orm";
import {
  check,
  date,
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

// Written by hand: this package does not depend on @forge/engine. The waist stays in waist_logs.
export type GirthSite =
  | "chest"
  | "hip"
  | "shoulder"
  | "arm"
  | "forearm"
  | "wrist"
  | "neck"
  | "thigh"
  | "calf"
  | "ankle";

/** Tape measurements: one value (the session's mean or median) per user, day and site. */
export const bodyMeasurements = pgTable(
  "body_measurements",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
    site: text("site").$type<GirthSite>().notNull(),
    cm: numeric("cm", { precision: 5, scale: 1, mode: "number" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.day, t.site] }),
    check(
      "body_measurements_site_check",
      sql`${t.site} in ('chest', 'hip', 'shoulder', 'arm', 'forearm', 'wrist', 'neck', 'thigh', 'calf', 'ankle')`,
    ),
    check("body_measurements_cm_check", sql`${t.cm} between 10 and 300`),
  ],
);

/** One sheet's segmental readings: kg and the sheet's own % (packages/engine InBodyDraft). */
export type InBodySegments = Record<
  "rightArm" | "leftArm" | "trunk" | "rightLeg" | "leftLeg",
  { kg: number; pct: number }
>;

const decimal = (name: string, precision: number, scale: number) =>
  numeric(name, { precision, scale, mode: "number" });

/**
 * InBody (bioimpedance) scans, read from a photo of the sheet or typed in, one per user and test
 * time. An older scan read from the sheet's history strip has only weight, muscle and fat %.
 * The photo itself is never stored.
 */
export const inbodyScans = pgTable(
  "inbody_scans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    measuredAt: timestamp("measured_at", { withTimezone: true }).notNull(),
    device: text("device"),
    weightKg: decimal("weight_kg", 5, 2).notNull(),
    smmKg: decimal("smm_kg", 5, 2).notNull(),
    pbf: decimal("pbf", 5, 2).notNull(),
    bodyFatKg: decimal("body_fat_kg", 5, 2),
    totalBodyWaterL: decimal("total_body_water_l", 5, 2),
    proteinKg: decimal("protein_kg", 5, 2),
    mineralKg: decimal("mineral_kg", 5, 2),
    fatFreeKg: decimal("fat_free_kg", 5, 2),
    bmrKcal: integer("bmr_kcal"),
    visceralLevel: decimal("visceral_level", 4, 1),
    waistHip: decimal("waist_hip", 4, 2),
    score: decimal("score", 4, 1),
    smi: decimal("smi", 4, 2),
    lean: jsonb("lean").$type<InBodySegments>(),
    fat: jsonb("fat").$type<InBodySegments>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("inbody_scans_user_id_measured_at_idx").on(t.userId, t.measuredAt),
    check("inbody_scans_weight_kg_check", sql`${t.weightKg} between 20 and 400`),
    check("inbody_scans_smm_kg_check", sql`${t.smmKg} between 0 and 400`),
    check("inbody_scans_pbf_check", sql`${t.pbf} between 1 and 80`),
  ],
);
