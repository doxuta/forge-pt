CREATE TABLE "energy_targets" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "energy_targets_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"week_start" date NOT NULL,
	"effective_from" date NOT NULL,
	"target_kcal" integer NOT NULL,
	"maintenance_kcal" integer NOT NULL,
	"prev_target_kcal" integer,
	"status" text NOT NULL,
	"large_change_day" date NOT NULL,
	"goal" text NOT NULL,
	"rate_pct_per_week" numeric(4, 2) NOT NULL,
	"inputs" jsonb NOT NULL,
	"undone_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "energy_targets_kind_check" CHECK ("energy_targets"."kind" in ('start', 'goal_change', 'weekly')),
	CONSTRAINT "energy_targets_status_check" CHECK ("energy_targets"."status" in ('calibrating', 'few_weighins', 'too_little_data', 'adjusted', 'on_track', 'paused_screening', 'intake_off', 'recheck')),
	CONSTRAINT "energy_targets_target_kcal_check" CHECK ("energy_targets"."target_kcal" > 0),
	CONSTRAINT "energy_targets_maintenance_kcal_check" CHECK ("energy_targets"."maintenance_kcal" > 0)
);
--> statement-breakpoint
CREATE TABLE "intake_reports" (
	"user_id" uuid NOT NULL,
	"week_start" date NOT NULL,
	"answer" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "intake_reports_user_id_week_start_pk" PRIMARY KEY("user_id","week_start"),
	CONSTRAINT "intake_reports_answer_check" CHECK ("intake_reports"."answer" in ('less', 'about', 'more'))
);
--> statement-breakpoint
CREATE TABLE "waist_logs" (
	"user_id" uuid NOT NULL,
	"day" date NOT NULL,
	"cm" numeric(5, 1) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "waist_logs_user_id_day_pk" PRIMARY KEY("user_id","day"),
	CONSTRAINT "waist_logs_cm_check" CHECK ("waist_logs"."cm" between 10 and 300)
);
--> statement-breakpoint
CREATE TABLE "weigh_ins" (
	"user_id" uuid NOT NULL,
	"day" date NOT NULL,
	"kg" numeric(5, 2) NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "weigh_ins_user_id_day_pk" PRIMARY KEY("user_id","day"),
	CONSTRAINT "weigh_ins_kg_check" CHECK ("weigh_ins"."kg" between 30 and 250),
	CONSTRAINT "weigh_ins_status_check" CHECK ("weigh_ins"."status" in ('ok', 'confirmed', 'excluded'))
);
--> statement-breakpoint
ALTER TABLE "energy_targets" ADD CONSTRAINT "energy_targets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "intake_reports" ADD CONSTRAINT "intake_reports_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waist_logs" ADD CONSTRAINT "waist_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "weigh_ins" ADD CONSTRAINT "weigh_ins_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "energy_targets_user_id_idx" ON "energy_targets" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "energy_targets_weekly_week_idx" ON "energy_targets" USING btree ("user_id","week_start") WHERE "energy_targets"."kind" = 'weekly';--> statement-breakpoint
CREATE UNIQUE INDEX "energy_targets_start_idx" ON "energy_targets" USING btree ("user_id") WHERE "energy_targets"."kind" = 'start';--> statement-breakpoint
CREATE UNIQUE INDEX "energy_targets_goal_change_day_idx" ON "energy_targets" USING btree ("user_id","effective_from") WHERE "energy_targets"."kind" = 'goal_change';