CREATE TABLE "fc_courier_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"shop_id" uuid NOT NULL,
	"provider" text DEFAULT 'steadfast' NOT NULL,
	"api_key_enc" text NOT NULL,
	"secret_key_enc" text NOT NULL,
	"webhook_token_hash" text,
	"auth_error_count" integer DEFAULT 0 NOT NULL,
	"last_auth_error_at" timestamp with time zone,
	"is_valid" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fc_customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"shop_id" uuid NOT NULL,
	"phone_normalized" text NOT NULL,
	"name" text,
	"default_district" text,
	"default_address" text,
	"own_total_orders" integer DEFAULT 0 NOT NULL,
	"own_delivered" integer DEFAULT 0 NOT NULL,
	"own_returned" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fc_fraud_score_cache" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"shop_id" uuid NOT NULL,
	"phone_normalized" text NOT NULL,
	"score" integer,
	"risk_level" text DEFAULT 'unknown' NOT NULL,
	"delivery_ratio" double precision,
	"return_ratio" double precision,
	"cancellation_ratio" double precision,
	"volume_band" text,
	"raw_response" jsonb,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fc_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"shop_id" uuid NOT NULL,
	"source_submission_id" uuid,
	"invoice_code" text NOT NULL,
	"customer_id" uuid NOT NULL,
	"created_by_user_id" uuid,
	"approved_by_user_id" uuid,
	"raw_message" text,
	"recipient_name" text NOT NULL,
	"recipient_phone" text NOT NULL,
	"district" text,
	"recipient_address" text NOT NULL,
	"delivery_zone" text DEFAULT 'outside' NOT NULL,
	"items_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"subtotal_bdt" integer NOT NULL,
	"delivery_charge_bdt" integer DEFAULT 0 NOT NULL,
	"advance_paid_bdt" integer DEFAULT 0 NOT NULL,
	"advance_trx_id" text,
	"advance_verified" boolean DEFAULT false NOT NULL,
	"cod_amount_bdt" integer NOT NULL,
	"cogs_bdt" integer DEFAULT 0 NOT NULL,
	"risk_level_snapshot" text,
	"risk_override_note" text,
	"status" text DEFAULT 'draft' NOT NULL,
	"consignment_id" text,
	"tracking_code" text,
	"courier_status" text,
	"courier_fee_bdt" integer DEFAULT 0 NOT NULL,
	"return_fee_bdt" integer DEFAULT 0 NOT NULL,
	"cod_fee_bdt" integer DEFAULT 0 NOT NULL,
	"booked_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fc_payouts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"shop_id" uuid NOT NULL,
	"provider" text DEFAULT 'steadfast' NOT NULL,
	"external_payment_id" text NOT NULL,
	"payout_date" date,
	"expected_bdt" integer DEFAULT 0 NOT NULL,
	"received_bdt" integer DEFAULT 0 NOT NULL,
	"discrepancy_bdt" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"raw_payload" jsonb,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fc_shop_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"shop_id" uuid NOT NULL,
	"cms_user_id" uuid NOT NULL,
	"display_name" text NOT NULL,
	"role" text DEFAULT 'moderator' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fc_shops" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"site_id" uuid,
	"owner_cms_user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"dhaka_fee_bdt" integer DEFAULT 70 NOT NULL,
	"outside_fee_bdt" integer DEFAULT 130 NOT NULL,
	"dup_window_hours" integer DEFAULT 48 NOT NULL,
	"plan" text DEFAULT 'trial' NOT NULL,
	"trial_ends_at" timestamp with time zone NOT NULL,
	"subscription_ends" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fc_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"shop_id" uuid NOT NULL,
	"plan" text NOT NULL,
	"amount_bdt" integer NOT NULL,
	"method" text NOT NULL,
	"trx_id" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"reviewed_by_user_id" uuid,
	"period_end" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fc_webhook_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"shop_id" uuid NOT NULL,
	"dedupe_key" text NOT NULL,
	"payload" jsonb NOT NULL,
	"processed" boolean DEFAULT false NOT NULL,
	"error_msg" text,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fc_courier_accounts" ADD CONSTRAINT "fc_courier_accounts_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_courier_accounts" ADD CONSTRAINT "fc_courier_accounts_shop_id_fc_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."fc_shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_customers" ADD CONSTRAINT "fc_customers_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_customers" ADD CONSTRAINT "fc_customers_shop_id_fc_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."fc_shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_fraud_score_cache" ADD CONSTRAINT "fc_fraud_score_cache_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_fraud_score_cache" ADD CONSTRAINT "fc_fraud_score_cache_shop_id_fc_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."fc_shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_orders" ADD CONSTRAINT "fc_orders_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_orders" ADD CONSTRAINT "fc_orders_shop_id_fc_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."fc_shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_orders" ADD CONSTRAINT "fc_orders_source_submission_id_form_submissions_id_fk" FOREIGN KEY ("source_submission_id") REFERENCES "public"."form_submissions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_orders" ADD CONSTRAINT "fc_orders_customer_id_fc_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."fc_customers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_orders" ADD CONSTRAINT "fc_orders_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_orders" ADD CONSTRAINT "fc_orders_approved_by_user_id_users_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_payouts" ADD CONSTRAINT "fc_payouts_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_payouts" ADD CONSTRAINT "fc_payouts_shop_id_fc_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."fc_shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_shop_members" ADD CONSTRAINT "fc_shop_members_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_shop_members" ADD CONSTRAINT "fc_shop_members_shop_id_fc_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."fc_shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_shop_members" ADD CONSTRAINT "fc_shop_members_cms_user_id_users_id_fk" FOREIGN KEY ("cms_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_shops" ADD CONSTRAINT "fc_shops_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_shops" ADD CONSTRAINT "fc_shops_site_id_sites_id_fk" FOREIGN KEY ("site_id") REFERENCES "public"."sites"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_shops" ADD CONSTRAINT "fc_shops_owner_cms_user_id_users_id_fk" FOREIGN KEY ("owner_cms_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_subscriptions" ADD CONSTRAINT "fc_subscriptions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_subscriptions" ADD CONSTRAINT "fc_subscriptions_shop_id_fc_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."fc_shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_subscriptions" ADD CONSTRAINT "fc_subscriptions_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_webhook_events" ADD CONSTRAINT "fc_webhook_events_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_webhook_events" ADD CONSTRAINT "fc_webhook_events_shop_id_fc_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."fc_shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_fc_courier_accounts_tenant_id" ON "fc_courier_accounts" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_fc_courier_accounts_shop_provider" ON "fc_courier_accounts" USING btree ("shop_id","provider");--> statement-breakpoint
CREATE INDEX "idx_fc_customers_tenant_id" ON "fc_customers" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_fc_customers_shop_phone" ON "fc_customers" USING btree ("shop_id","phone_normalized");--> statement-breakpoint
CREATE INDEX "idx_fc_fraud_cache_tenant_id" ON "fc_fraud_score_cache" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_fc_fraud_cache_shop_phone" ON "fc_fraud_score_cache" USING btree ("shop_id","phone_normalized");--> statement-breakpoint
CREATE INDEX "idx_fc_fraud_cache_expires_at" ON "fc_fraud_score_cache" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "idx_fc_orders_tenant_id" ON "fc_orders" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_fc_orders_shop_status" ON "fc_orders" USING btree ("shop_id","status");--> statement-breakpoint
CREATE INDEX "idx_fc_orders_shop_phone_created" ON "fc_orders" USING btree ("shop_id","recipient_phone","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_fc_orders_shop_invoice" ON "fc_orders" USING btree ("shop_id","invoice_code");--> statement-breakpoint
CREATE INDEX "idx_fc_payouts_tenant_id" ON "fc_payouts" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_fc_payouts_shop_ext" ON "fc_payouts" USING btree ("shop_id","provider","external_payment_id");--> statement-breakpoint
CREATE INDEX "idx_fc_shop_members_tenant_id" ON "fc_shop_members" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_fc_shop_members_shop_user" ON "fc_shop_members" USING btree ("shop_id","cms_user_id");--> statement-breakpoint
CREATE INDEX "idx_fc_shops_tenant_id" ON "fc_shops" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_fc_shops_site_id" ON "fc_shops" USING btree ("site_id");--> statement-breakpoint
CREATE INDEX "idx_fc_subscriptions_tenant_id" ON "fc_subscriptions" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_fc_subscriptions_shop_status" ON "fc_subscriptions" USING btree ("shop_id","status");--> statement-breakpoint
CREATE INDEX "idx_fc_webhook_events_tenant_id" ON "fc_webhook_events" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_fc_webhook_events_dedupe" ON "fc_webhook_events" USING btree ("dedupe_key");--> statement-breakpoint
ALTER TABLE "fc_shops" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fc_shops" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation_fc_shops" ON "fc_shops"
  USING (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  )
  WITH CHECK (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  );--> statement-breakpoint
ALTER TABLE "fc_shop_members" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fc_shop_members" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation_fc_shop_members" ON "fc_shop_members"
  USING (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  )
  WITH CHECK (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  );--> statement-breakpoint
ALTER TABLE "fc_courier_accounts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fc_courier_accounts" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation_fc_courier_accounts" ON "fc_courier_accounts"
  USING (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  )
  WITH CHECK (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  );--> statement-breakpoint
ALTER TABLE "fc_customers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fc_customers" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation_fc_customers" ON "fc_customers"
  USING (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  )
  WITH CHECK (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  );--> statement-breakpoint
ALTER TABLE "fc_fraud_score_cache" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fc_fraud_score_cache" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation_fc_fraud_score_cache" ON "fc_fraud_score_cache"
  USING (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  )
  WITH CHECK (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  );--> statement-breakpoint
ALTER TABLE "fc_orders" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fc_orders" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation_fc_orders" ON "fc_orders"
  USING (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  )
  WITH CHECK (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  );--> statement-breakpoint
ALTER TABLE "fc_payouts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fc_payouts" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation_fc_payouts" ON "fc_payouts"
  USING (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  )
  WITH CHECK (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  );--> statement-breakpoint
ALTER TABLE "fc_webhook_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fc_webhook_events" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation_fc_webhook_events" ON "fc_webhook_events"
  USING (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  )
  WITH CHECK (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  );--> statement-breakpoint
ALTER TABLE "fc_subscriptions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fc_subscriptions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation_fc_subscriptions" ON "fc_subscriptions"
  USING (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  )
  WITH CHECK (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  );
