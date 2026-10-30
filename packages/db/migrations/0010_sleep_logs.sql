CREATE TABLE "sleep_logs" (
	"user_id" uuid NOT NULL,
	"day" date NOT NULL,
	"bed_time" text NOT NULL,
	"wake_time" text NOT NULL,
	"minutes" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sleep_logs_user_id_day_pk" PRIMARY KEY("user_id","day"),
	CONSTRAINT "sleep_logs_minutes_check" CHECK ("sleep_logs"."minutes" between 30 and 1080)
);
--> statement-breakpoint
ALTER TABLE "sleep_logs" ADD CONSTRAINT "sleep_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;