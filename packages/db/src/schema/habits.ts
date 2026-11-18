import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth.ts";

// Unions are written by hand: this package does not depend on @forge/engine.
export type PushKind = "weigh_in" | "training" | "weekly";
export type PlanKind = "action" | "coping";

const userId = () =>
  uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });

export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: userId(),
    // one device = one endpoint; re-subscribing on another account moves the row
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("push_subscriptions_user_id_idx").on(t.userId),
    check("push_subscriptions_endpoint_check", sql`char_length(${t.endpoint}) <= 1024`),
  ],
);

// The primary key is the claim: insert … on conflict do nothing before sending.
export const pushLog = pgTable(
  "push_log",
  {
    userId: userId(),
    kind: text("kind").$type<PushKind>().notNull(),
    localDate: date("local_date", { mode: "string" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.kind, t.localDate] }),
    check("push_log_kind_check", sql`${t.kind} in ('weigh_in', 'training', 'weekly')`),
  ],
);

export const weeklyNotes = pgTable(
  "weekly_notes",
  {
    userId: userId(),
    // Monday of the week the note describes
    weekStart: date("week_start", { mode: "string" }).notNull(),
    factsHash: text("facts_hash").notNull(),
    // null until a note passes the number guard
    text: text("text"),
    attempts: integer("attempts").notNull().default(0),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.weekStart] }),
    check("weekly_notes_text_check", sql`char_length(${t.text}) <= 600`),
    check("weekly_notes_attempts_check", sql`${t.attempts} >= 0`),
  ],
);

export const ifThenPlans = pgTable(
  "if_then_plans",
  {
    userId: userId(),
    kind: text("kind").$type<PlanKind>().notNull(),
    ifText: text("if_text").notNull(),
    thenText: text("then_text").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.kind] }),
    check("if_then_plans_kind_check", sql`${t.kind} in ('action', 'coping')`),
    check("if_then_plans_if_text_check", sql`char_length(${t.ifText}) between 1 and 120`),
    check("if_then_plans_then_text_check", sql`char_length(${t.thenText}) between 1 and 120`),
  ],
);

/**
 * What he told Hỏi Forge to remember ("tôi ngủ ngày"): his own words, saved by his tap, read back
 * into the assistant's context. At most 20 a user (the route counts), 200 characters each.
 */
export const assistantNotes = pgTable(
  "assistant_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: userId(),
    text: text("text").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("assistant_notes_user_idx").on(t.userId),
    check("assistant_notes_text_check", sql`char_length(${t.text}) between 1 and 200`),
  ],
);
