CREATE TABLE "day_flags" (
	"user_id" uuid NOT NULL,
	"day" date NOT NULL,
	"kind" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "day_flags_user_id_day_pk" PRIMARY KEY("user_id","day"),
	CONSTRAINT "day_flags_kind_check" CHECK ("day_flags"."kind" in ('sick', 'travel', 'other'))
);
--> statement-breakpoint
CREATE TABLE "step_logs" (
	"user_id" uuid NOT NULL,
	"day" date NOT NULL,
	"steps" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "step_logs_user_id_day_pk" PRIMARY KEY("user_id","day"),
	CONSTRAINT "step_logs_steps_check" CHECK ("step_logs"."steps" between 0 and 100000)
);
--> statement-breakpoint
ALTER TABLE "day_flags" ADD CONSTRAINT "day_flags_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "step_logs" ADD CONSTRAINT "step_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;