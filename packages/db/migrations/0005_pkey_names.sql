-- 0001 renamed the old "sessions" table to "auth_sessions" but kept its primary key name, so the
-- training "sessions" table from 0004 got "sessions_pkey1". Give both keys the names drizzle expects.
ALTER TABLE "auth_sessions" RENAME CONSTRAINT "sessions_pkey" TO "auth_sessions_pkey";--> statement-breakpoint
ALTER TABLE "sessions" RENAME CONSTRAINT "sessions_pkey1" TO "sessions_pkey";
