CREATE TABLE "fc_ai_extractions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"shop_id" uuid NOT NULL,
	"conversation_id" uuid,
	"source_text" text NOT NULL,
	"extracted_name" text,
	"extracted_phone" text,
	"extracted_email" text,
	"extracted_district" text,
	"extracted_address" text,
	"extracted_items" jsonb,
	"extracted_note" text,
	"buyer_intent" text,
	"missing_fields" jsonb,
	"ai_confidence" double precision,
	"model_used" text,
	"raw_llm_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fc_channel_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"shop_id" uuid NOT NULL,
	"platform" text DEFAULT 'messenger' NOT NULL,
	"page_id" text NOT NULL,
	"page_name" text NOT NULL,
	"ig_account_id" text,
	"ig_username" text,
	"page_token_enc" text NOT NULL,
	"webhook_subscribed" boolean DEFAULT false NOT NULL,
	"token_status" text DEFAULT 'active' NOT NULL,
	"last_webhook_at" timestamp with time zone,
	"last_error" text,
	"connected_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fc_conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"shop_id" uuid NOT NULL,
	"channel_id" uuid NOT NULL,
	"platform" text NOT NULL,
	"sender_psid" text NOT NULL,
	"customer_name" text,
	"referral_source_json" jsonb,
	"last_message_preview" text,
	"last_message_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_customer_msg_at" timestamp with time zone,
	"window_expires_at" timestamp with time zone,
	"unread_count" integer DEFAULT 0 NOT NULL,
	"assigned_user_id" uuid,
	"latest_extraction_id" uuid,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fc_inbound_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"shop_id" uuid,
	"source" text NOT NULL,
	"dedupe_key" text NOT NULL,
	"payload" jsonb NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"retry_count" integer DEFAULT 0 NOT NULL,
	"next_retry_at" timestamp with time zone DEFAULT now() NOT NULL,
	"error_msg" text,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "fc_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"shop_id" uuid NOT NULL,
	"conversation_id" uuid NOT NULL,
	"meta_mid" text NOT NULL,
	"direction" text NOT NULL,
	"sender_type" text NOT NULL,
	"sent_by_user_id" uuid,
	"message_type" text DEFAULT 'text' NOT NULL,
	"body" text,
	"attachments_json" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fc_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"shop_id" uuid NOT NULL,
	"sku" text,
	"name" text NOT NULL,
	"variant" text,
	"unit_price_bdt" integer NOT NULL,
	"cogs_bdt" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fc_quick_replies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"shop_id" uuid NOT NULL,
	"shortcut" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fc_customers" ADD COLUMN "email" text;--> statement-breakpoint
ALTER TABLE "fc_orders" ADD COLUMN "conversation_id" uuid;--> statement-breakpoint
ALTER TABLE "fc_orders" ADD COLUMN "ai_extraction_id" uuid;--> statement-breakpoint
ALTER TABLE "fc_orders" ADD COLUMN "placed_via" text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "fc_orders" ADD COLUMN "recipient_email" text;--> statement-breakpoint
ALTER TABLE "fc_orders" ADD COLUMN "ai_confidence" double precision;--> statement-breakpoint
ALTER TABLE "fc_orders" ADD COLUMN "fraud_score_snapshot" double precision;--> statement-breakpoint
ALTER TABLE "fc_orders" ADD COLUMN "risk_reasons_json" jsonb;--> statement-breakpoint
ALTER TABLE "fc_orders" ADD COLUMN "returned_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "fc_shops" ADD COLUMN "order_mode" text DEFAULT 'assisted' NOT NULL;--> statement-breakpoint
ALTER TABLE "fc_shops" ADD COLUMN "auto_fraud_check" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "fc_ai_extractions" ADD CONSTRAINT "fc_ai_extractions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_ai_extractions" ADD CONSTRAINT "fc_ai_extractions_shop_id_fc_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."fc_shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_ai_extractions" ADD CONSTRAINT "fc_ai_extractions_conversation_id_fc_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."fc_conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_channel_connections" ADD CONSTRAINT "fc_channel_connections_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_channel_connections" ADD CONSTRAINT "fc_channel_connections_shop_id_fc_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."fc_shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_conversations" ADD CONSTRAINT "fc_conversations_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_conversations" ADD CONSTRAINT "fc_conversations_shop_id_fc_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."fc_shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_conversations" ADD CONSTRAINT "fc_conversations_channel_id_fc_channel_connections_id_fk" FOREIGN KEY ("channel_id") REFERENCES "public"."fc_channel_connections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_conversations" ADD CONSTRAINT "fc_conversations_assigned_user_id_users_id_fk" FOREIGN KEY ("assigned_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_inbound_events" ADD CONSTRAINT "fc_inbound_events_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_inbound_events" ADD CONSTRAINT "fc_inbound_events_shop_id_fc_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."fc_shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_messages" ADD CONSTRAINT "fc_messages_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_messages" ADD CONSTRAINT "fc_messages_shop_id_fc_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."fc_shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_messages" ADD CONSTRAINT "fc_messages_conversation_id_fc_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."fc_conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_messages" ADD CONSTRAINT "fc_messages_sent_by_user_id_users_id_fk" FOREIGN KEY ("sent_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_products" ADD CONSTRAINT "fc_products_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_products" ADD CONSTRAINT "fc_products_shop_id_fc_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."fc_shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_quick_replies" ADD CONSTRAINT "fc_quick_replies_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_quick_replies" ADD CONSTRAINT "fc_quick_replies_shop_id_fc_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."fc_shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_fc_ai_extractions_tenant_id" ON "fc_ai_extractions" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_fc_ai_extractions_convo_created" ON "fc_ai_extractions" USING btree ("conversation_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_fc_channel_connections_tenant_id" ON "fc_channel_connections" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_fc_channel_connections_page_id" ON "fc_channel_connections" USING btree ("page_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_fc_channel_connections_shop_platform_page" ON "fc_channel_connections" USING btree ("shop_id","platform","page_id");--> statement-breakpoint
CREATE INDEX "idx_fc_conversations_tenant_id" ON "fc_conversations" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_fc_conversations_channel_sender" ON "fc_conversations" USING btree ("channel_id","sender_psid");--> statement-breakpoint
CREATE INDEX "idx_fc_conversations_shop_last_msg" ON "fc_conversations" USING btree ("shop_id","last_message_at");--> statement-breakpoint
CREATE INDEX "idx_fc_inbound_events_tenant_id" ON "fc_inbound_events" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_fc_inbound_events_dedupe" ON "fc_inbound_events" USING btree ("dedupe_key");--> statement-breakpoint
CREATE INDEX "idx_fc_inbound_events_poll" ON "fc_inbound_events" USING btree ("status","next_retry_at");--> statement-breakpoint
CREATE INDEX "idx_fc_messages_tenant_id" ON "fc_messages" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_fc_messages_meta_mid" ON "fc_messages" USING btree ("meta_mid");--> statement-breakpoint
CREATE INDEX "idx_fc_messages_convo_created" ON "fc_messages" USING btree ("conversation_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_fc_products_tenant_id" ON "fc_products" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "idx_fc_products_shop_active" ON "fc_products" USING btree ("shop_id","is_active");--> statement-breakpoint
CREATE INDEX "idx_fc_quick_replies_tenant_id" ON "fc_quick_replies" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "idx_fc_quick_replies_shop_shortcut" ON "fc_quick_replies" USING btree ("shop_id","shortcut");--> statement-breakpoint
ALTER TABLE "fc_orders" ADD CONSTRAINT "fc_orders_conversation_id_fc_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."fc_conversations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fc_orders" ADD CONSTRAINT "fc_orders_ai_extraction_id_fc_ai_extractions_id_fk" FOREIGN KEY ("ai_extraction_id") REFERENCES "public"."fc_ai_extractions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_fc_orders_consignment_id" ON "fc_orders" USING btree ("consignment_id");--> statement-breakpoint
ALTER TABLE "fc_channel_connections" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fc_channel_connections" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation_fc_channel_connections" ON "fc_channel_connections"
  USING (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  )
  WITH CHECK (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  );--> statement-breakpoint
ALTER TABLE "fc_inbound_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fc_inbound_events" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation_fc_inbound_events" ON "fc_inbound_events"
  USING (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  )
  WITH CHECK (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  );--> statement-breakpoint
ALTER TABLE "fc_conversations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fc_conversations" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation_fc_conversations" ON "fc_conversations"
  USING (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  )
  WITH CHECK (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  );--> statement-breakpoint
ALTER TABLE "fc_messages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fc_messages" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation_fc_messages" ON "fc_messages"
  USING (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  )
  WITH CHECK (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  );--> statement-breakpoint
ALTER TABLE "fc_ai_extractions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fc_ai_extractions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation_fc_ai_extractions" ON "fc_ai_extractions"
  USING (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  )
  WITH CHECK (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  );--> statement-breakpoint
ALTER TABLE "fc_quick_replies" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fc_quick_replies" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation_fc_quick_replies" ON "fc_quick_replies"
  USING (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  )
  WITH CHECK (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  );--> statement-breakpoint
ALTER TABLE "fc_products" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fc_products" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "tenant_isolation_fc_products" ON "fc_products"
  USING (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  )
  WITH CHECK (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR "tenant_id" = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
  );