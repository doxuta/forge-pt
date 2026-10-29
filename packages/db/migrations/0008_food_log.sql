CREATE TABLE "food_log_items" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"day" date NOT NULL,
	"logged_at" timestamp with time zone NOT NULL,
	"food_id" text,
	"name" text NOT NULL,
	"size" text,
	"quantity" numeric(3, 1) NOT NULL,
	"kcal" integer NOT NULL,
	"protein_g" numeric(5, 1) NOT NULL,
	"fat_g" numeric(5, 1),
	"carb_g" numeric(5, 1),
	"estimate" boolean NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "food_log_items_size_check" CHECK ("food_log_items"."size" in ('S', 'M', 'L')),
	CONSTRAINT "food_log_items_kind_check" CHECK (("food_log_items"."food_id" is null) = ("food_log_items"."size" is null)),
	CONSTRAINT "food_log_items_name_check" CHECK (char_length("food_log_items"."name") between 1 and 60),
	CONSTRAINT "food_log_items_quantity_check" CHECK ("food_log_items"."quantity" between 0.5 and 10),
	CONSTRAINT "food_log_items_kcal_check" CHECK ("food_log_items"."kcal" between 0 and 20000),
	CONSTRAINT "food_log_items_grams_check" CHECK ("food_log_items"."protein_g" >= 0 and "food_log_items"."fat_g" >= 0 and "food_log_items"."carb_g" >= 0)
);
--> statement-breakpoint
ALTER TABLE "food_log_items" ADD CONSTRAINT "food_log_items_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "food_log_items_user_id_day_idx" ON "food_log_items" USING btree ("user_id","day");