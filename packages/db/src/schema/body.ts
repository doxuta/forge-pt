import { sql } from "drizzle-orm";
import {
  check,
  date,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth.ts";

// Written by hand: this package does not depend on @forge/engine. The waist stays in waist_logs.
export type GirthSite =
  | "chest"
  | "hip"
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
      sql`${t.site} in ('chest', 'hip', 'arm', 'forearm', 'wrist', 'neck', 'thigh', 'calf', 'ankle')`,
    ),
    check("body_measurements_cm_check", sql`${t.cm} between 10 and 300`),
  ],
);
