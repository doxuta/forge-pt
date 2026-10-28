CREATE TABLE "declared_loads" (
	"user_id" uuid NOT NULL,
	"exercise_id" text NOT NULL,
	"load_kg" numeric(6, 2) NOT NULL,
	"reps" integer NOT NULL,
	"declared_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "declared_loads_user_id_exercise_id_pk" PRIMARY KEY("user_id","exercise_id")
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"sex" text NOT NULL,
	"birth_year" integer NOT NULL,
	"height_cm" numeric(5, 1) NOT NULL,
	"weight_kg" numeric(6, 2) NOT NULL,
	"waist_cm" numeric(5, 1),
	"neck_cm" numeric(5, 1),
	"job_activity" text NOT NULL,
	"goal" text NOT NULL,
	"rate_pct_per_week" numeric(4, 2) NOT NULL,
	"level" text NOT NULL,
	"days_per_week" integer NOT NULL,
	"minutes_per_session" integer NOT NULL,
	"preferred_time" text,
	"gym_has_ac" boolean,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profiles_sex_check" CHECK ("profiles"."sex" in ('male', 'female')),
	CONSTRAINT "profiles_job_activity_check" CHECK ("profiles"."job_activity" in ('sedentary', 'light', 'moderate', 'heavy')),
	CONSTRAINT "profiles_goal_check" CHECK ("profiles"."goal" in ('gain', 'lose', 'recomp')),
	CONSTRAINT "profiles_level_check" CHECK ("profiles"."level" in ('novice', 'intermediate', 'advanced')),
	CONSTRAINT "profiles_days_per_week_check" CHECK ("profiles"."days_per_week" in (4, 5)),
	CONSTRAINT "profiles_minutes_per_session_check" CHECK ("profiles"."minutes_per_session" in (45, 60, 75, 90))
);
--> statement-breakpoint
CREATE TABLE "screenings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"answers" jsonb NOT NULL,
	"status" text NOT NULL,
	"limits" jsonb NOT NULL,
	"attested_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "screenings_status_check" CHECK ("screenings"."status" in ('clear', 'see_doctor', 'blocked'))
);
--> statement-breakpoint
CREATE TABLE "user_equipment" (
	"user_id" uuid NOT NULL,
	"equipment_id" text NOT NULL,
	CONSTRAINT "user_equipment_user_id_equipment_id_pk" PRIMARY KEY("user_id","equipment_id")
);
--> statement-breakpoint
CREATE TABLE "programs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"template_key" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"program_id" uuid NOT NULL,
	"template_key" text NOT NULL,
	"slot_key" text NOT NULL,
	"status" text NOT NULL,
	"plan" jsonb NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone,
	"srpe" integer,
	"feeling" text,
	"joint_pain" boolean,
	"deload" boolean DEFAULT false NOT NULL,
	CONSTRAINT "sessions_status_check" CHECK ("sessions"."status" in ('in_progress', 'done', 'abandoned')),
	CONSTRAINT "sessions_feeling_check" CHECK ("sessions"."feeling" in ('light', 'ok', 'hard')),
	CONSTRAINT "sessions_srpe_check" CHECK ("sessions"."srpe" between 1 and 10)
);
--> statement-breakpoint
CREATE TABLE "set_logs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"exercise_id" text NOT NULL,
	"set_index" integer NOT NULL,
	"load_kg" numeric(6, 2),
	"reps" integer NOT NULL,
	"rir" integer,
	"pain" integer,
	"is_warmup" boolean DEFAULT false NOT NULL,
	"completed_at" timestamp with time zone NOT NULL,
	"swapped_from" text,
	CONSTRAINT "set_logs_reps_check" CHECK ("set_logs"."reps" between 0 and 100),
	CONSTRAINT "set_logs_rir_check" CHECK ("set_logs"."rir" between 0 and 10),
	CONSTRAINT "set_logs_pain_check" CHECK ("set_logs"."pain" between 0 and 10)
);
--> statement-breakpoint
CREATE TABLE "sport_sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"duration_min" integer NOT NULL,
	"srpe" integer NOT NULL,
	"outdoor" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sport_sessions_kind_check" CHECK ("sport_sessions"."kind" in ('football', 'badminton', 'run', 'other')),
	CONSTRAINT "sport_sessions_duration_min_check" CHECK ("sport_sessions"."duration_min" between 1 and 600),
	CONSTRAINT "sport_sessions_srpe_check" CHECK ("sport_sessions"."srpe" between 1 and 10)
);
--> statement-breakpoint
ALTER TABLE "declared_loads" ADD CONSTRAINT "declared_loads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "screenings" ADD CONSTRAINT "screenings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_equipment" ADD CONSTRAINT "user_equipment_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "programs" ADD CONSTRAINT "programs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "set_logs" ADD CONSTRAINT "set_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "set_logs" ADD CONSTRAINT "set_logs_session_id_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sport_sessions" ADD CONSTRAINT "sport_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sessions_user_id_started_at_idx" ON "sessions" USING btree ("user_id","started_at");--> statement-breakpoint
CREATE INDEX "set_logs_session_id_idx" ON "set_logs" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "sport_sessions_user_id_started_at_idx" ON "sport_sessions" USING btree ("user_id","started_at");