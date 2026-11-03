CREATE TABLE "inbody_scans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"measured_at" timestamp with time zone NOT NULL,
	"device" text,
	"weight_kg" numeric(5, 2) NOT NULL,
	"smm_kg" numeric(5, 2) NOT NULL,
	"pbf" numeric(5, 2) NOT NULL,
	"body_fat_kg" numeric(5, 2),
	"total_body_water_l" numeric(5, 2),
	"protein_kg" numeric(5, 2),
	"mineral_kg" numeric(5, 2),
	"fat_free_kg" numeric(5, 2),
	"bmr_kcal" integer,
	"visceral_level" numeric(4, 1),
	"waist_hip" numeric(4, 2),
	"score" numeric(4, 1),
	"smi" numeric(4, 2),
	"lean" jsonb,
	"fat" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inbody_scans_weight_kg_check" CHECK ("inbody_scans"."weight_kg" between 20 and 400),
	CONSTRAINT "inbody_scans_smm_kg_check" CHECK ("inbody_scans"."smm_kg" between 0 and 400),
	CONSTRAINT "inbody_scans_pbf_check" CHECK ("inbody_scans"."pbf" between 1 and 80)
);
--> statement-breakpoint
ALTER TABLE "inbody_scans" ADD CONSTRAINT "inbody_scans_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "inbody_scans_user_id_measured_at_idx" ON "inbody_scans" USING btree ("user_id","measured_at");