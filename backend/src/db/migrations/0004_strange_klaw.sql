CREATE TABLE "localization_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"site_id" uuid,
	"scope" text DEFAULT 'site' NOT NULL,
	"key" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"values" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"published_values" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" "page_status" DEFAULT 'draft' NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "localization_entries" ADD CONSTRAINT "localization_entries_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "localization_entries" ADD CONSTRAINT "localization_entries_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_localization_entries_tenant_id" ON "localization_entries" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_localization_entries_site_id" ON "localization_entries" USING btree ("site_id");--> statement-breakpoint
CREATE INDEX "idx_localization_entries_scope_key" ON "localization_entries" USING btree ("tenant_id","scope","key");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_localization_entries_unique_key" ON "localization_entries" ("tenant_id","scope",COALESCE("site_id", '00000000-0000-0000-0000-000000000000'::uuid),"key");--> statement-breakpoint
ALTER TABLE "localization_entries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "localization_entries" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation_localization_entries" ON "localization_entries"
  USING (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  )
  WITH CHECK (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  );