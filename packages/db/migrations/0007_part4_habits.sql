CREATE TABLE "if_then_plans" (
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"if_text" text NOT NULL,
	"then_text" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "if_then_plans_user_id_kind_pk" PRIMARY KEY("user_id","kind"),
	CONSTRAINT "if_then_plans_kind_check" CHECK ("if_then_plans"."kind" in ('action', 'coping')),
	CONSTRAINT "if_then_plans_if_text_check" CHECK (char_length("if_then_plans"."if_text") between 1 and 120),
	CONSTRAINT "if_then_plans_then_text_check" CHECK (char_length("if_then_plans"."then_text") between 1 and 120)
);
--> statement-breakpoint
CREATE TABLE "push_log" (
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"local_date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "push_log_user_id_kind_local_date_pk" PRIMARY KEY("user_id","kind","local_date"),
	CONSTRAINT "push_log_kind_check" CHECK ("push_log"."kind" in ('weigh_in', 'training', 'weekly'))
);
--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "push_subscriptions_endpoint_unique" UNIQUE("endpoint"),
	CONSTRAINT "push_subscriptions_endpoint_check" CHECK (char_length("push_subscriptions"."endpoint") <= 1024)
);
--> statement-breakpoint
CREATE TABLE "weekly_notes" (
	"user_id" uuid NOT NULL,
	"week_start" date NOT NULL,
	"facts_hash" text NOT NULL,
	"text" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_attempt_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "weekly_notes_user_id_week_start_pk" PRIMARY KEY("user_id","week_start"),
	CONSTRAINT "weekly_notes_text_check" CHECK (char_length("weekly_notes"."text") <= 600),
	CONSTRAINT "weekly_notes_attempts_check" CHECK ("weekly_notes"."attempts" >= 0)
);
--> statement-breakpoint
ALTER TABLE "if_then_plans" ADD CONSTRAINT "if_then_plans_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_log" ADD CONSTRAINT "push_log_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weekly_notes" ADD CONSTRAINT "weekly_notes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "push_subscriptions_user_id_idx" ON "push_subscriptions" USING btree ("user_id");