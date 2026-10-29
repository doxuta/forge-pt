CREATE TABLE "body_measurements" (
	"user_id" uuid NOT NULL,
	"day" date NOT NULL,
	"site" text NOT NULL,
	"cm" numeric(5, 1) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "body_measurements_user_id_day_site_pk" PRIMARY KEY("user_id","day","site"),
	CONSTRAINT "body_measurements_site_check" CHECK ("body_measurements"."site" in ('chest', 'hip', 'arm', 'forearm', 'wrist', 'neck', 'thigh', 'calf', 'ankle')),
	CONSTRAINT "body_measurements_cm_check" CHECK ("body_measurements"."cm" between 10 and 300)
);
--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "measure_cadence_days" smallint DEFAULT 7 NOT NULL;--> statement-breakpoint
ALTER TABLE "body_measurements" ADD CONSTRAINT "body_measurements_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_measure_cadence_days_check" CHECK ("profiles"."measure_cadence_days" in (3, 7));