import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  customType,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export type Role = "owner" | "member";
export type ChallengeKind = "register" | "login";

// bytea <-> Uint8Array (postgres-js returns Buffer, PGlite returns Uint8Array; both are Uint8Array)
const bytea = customType<{ data: Uint8Array; driverData: Uint8Array }>({
  dataType: () => "bytea",
});

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    displayName: text("display_name").notNull(),
    role: text("role").$type<Role>().notNull().default("member"),
    aiEnabled: boolean("ai_enabled").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [check("users_role_check", sql`${t.role} in ('owner', 'member')`)],
);

export const invites = pgTable(
  "invites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    codeHash: text("code_hash").notNull().unique(),
    role: text("role").$type<Role>().notNull(),
    note: text("note"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    // Deleting a user keeps the invite as a record that it was used (used_at stays set).
    usedBy: uuid("used_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [check("invites_role_check", sql`${t.role} in ('owner', 'member')`)],
);

export const passkeys = pgTable("passkeys", {
  // WebAuthn credential ID, base64url
  id: text("id").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  publicKey: bytea("public_key").notNull(),
  counter: bigint("counter", { mode: "number" }).notNull().default(0),
  transports: text("transports").array(),
  createdAt: createdAt(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
});

// Login sessions. `sessions` is reserved for workout sessions (Part 1).
export const authSessions = pgTable("auth_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const webauthnChallenges = pgTable(
  "webauthn_challenges",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    challenge: text("challenge").notNull(),
    kind: text("kind").$type<ChallengeKind>().notNull(),
    inviteId: uuid("invite_id"),
    // Registration only: inviteId doubles as the future user's id and WebAuthn user handle.
    displayName: text("display_name"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    check("webauthn_challenges_kind_check", sql`${t.kind} in ('register', 'login')`),
    // issueChallenge sweeps expired rows on every options call, which anyone may hit.
    index("webauthn_challenges_expires_at_idx").on(t.expiresAt),
  ],
);

/**
 * The one personal token a user's iPhone Shortcut sends Health numbers with (POST
 * /api/ingest/health). Only its SHA-256 is kept; making a new one replaces the old.
 */
export const ingestTokens = pgTable("ingest_tokens", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  createdAt: createdAt(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
});
