ALTER TABLE "sessions" RENAME TO "auth_sessions";--> statement-breakpoint
ALTER TABLE "auth_sessions" RENAME CONSTRAINT "sessions_token_hash_unique" TO "auth_sessions_token_hash_unique";--> statement-breakpoint
ALTER TABLE "auth_sessions" RENAME CONSTRAINT "sessions_user_id_users_id_fk" TO "auth_sessions_user_id_users_id_fk";--> statement-breakpoint
ALTER TABLE "webauthn_challenges" ADD COLUMN "user_id" uuid;--> statement-breakpoint
ALTER TABLE "webauthn_challenges" ADD COLUMN "display_name" text;
