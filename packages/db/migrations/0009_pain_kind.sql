ALTER TABLE "set_logs" ADD COLUMN "pain_kind" text;--> statement-breakpoint
ALTER TABLE "set_logs" ADD CONSTRAINT "set_logs_pain_kind_check" CHECK ("set_logs"."pain_kind" in ('acute', 'chronic'));