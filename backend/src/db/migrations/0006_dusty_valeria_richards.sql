ALTER TABLE "tenants" ADD COLUMN "fc_menu_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "fc_menu_enabled" boolean;