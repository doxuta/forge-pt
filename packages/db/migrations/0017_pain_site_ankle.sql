ALTER TABLE "set_logs" DROP CONSTRAINT "set_logs_pain_site_check";--> statement-breakpoint
ALTER TABLE "set_logs" ADD CONSTRAINT "set_logs_pain_site_check" CHECK ("set_logs"."pain_site" in ('shoulder', 'elbow', 'wrist', 'lower_back', 'knee', 'hip', 'ankle', 'unknown'));
