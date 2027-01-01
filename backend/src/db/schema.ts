import {
  bigint,
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type {
  CategoryTranslation,
  FcBuyerIntent,
  FcChannelPlatform,
  FcChannelTokenStatus,
  FcConversationStatus,
  FcInboundEventSource,
  FcInboundEventStatus,
  FcMessageDirection,
  FcMessageSenderType,
  FcMessageType,
  FcOrderItem,
  FcOrderMode,
  FcOrderPlacedVia,
  MenuItem,
  PageBlock,
  SiteSettings,
  SiteTheme,
  TemplatePageDefinition,
} from './types.js';

export const userRoleEnum = pgEnum('user_role', ['platform_admin', 'owner', 'editor', 'viewer']);
export const pageStatusEnum = pgEnum('page_status', ['draft', 'published']);

export const tenants = pgTable('tenants', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  fcMenuEnabled: boolean('fc_menu_enabled').notNull().default(false),
  storageUsedBytes: bigint('storage_used_bytes', { mode: 'number' }).notNull().default(0),
  maxSites: integer('max_sites').notNull().default(3),
  maxPagesPerSite: integer('max_pages_per_site').notNull().default(50),
  maxUsers: integer('max_users').notNull().default(10),
  maxStorageBytes: bigint('max_storage_bytes', { mode: 'number' })
    .notNull()
    .default(100 * 1024 * 1024),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    role: userRoleEnum('role').notNull().default('editor'),
    isActive: boolean('is_active').notNull().default(true),
    fcMenuEnabled: boolean('fc_menu_enabled'),
    totpSecret: text('totp_secret'),
    totpEnabled: boolean('totp_enabled').notNull().default(false),
    failedLoginAttempts: integer('failed_login_attempts').notNull().default(0),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_users_tenant_id').on(table.tenantId),
    index('idx_users_email').on(table.email),
  ],
);

export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_refresh_tokens_user_id').on(table.userId)],
);

export const passwordResets = pgTable(
  'password_resets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_password_resets_user_id').on(table.userId)],
);

export const userInvites = pgTable(
  'user_invites',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    role: userRoleEnum('role').notNull().default('editor'),
    tokenHash: text('token_hash').notNull().unique(),
    invitedBy: uuid('invited_by').references(() => users.id, { onDelete: 'set null' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_user_invites_tenant_id').on(table.tenantId),
    index('idx_user_invites_email').on(table.email),
  ],
);

export const sites = pgTable(
  'sites',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    theme: jsonb('theme').$type<SiteTheme>().notNull().default({}),
    settings: jsonb('settings').$type<SiteSettings>().notNull().default({}),
    isPublished: boolean('is_published').notNull().default(false),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_sites_tenant_id').on(table.tenantId),
    index('idx_sites_slug').on(table.slug),
  ],
);

export const pages = pgTable(
  'pages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    siteId: uuid('site_id')
      .notNull()
      .references(() => sites.id, { onDelete: 'cascade' }),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    seoTitle: text('seo_title'),
    seoDescription: text('seo_description'),
    seoImageUrl: text('seo_image_url'),
    canonicalUrl: text('canonical_url'),
    status: pageStatusEnum('status').notNull().default('draft'),
    sortOrder: integer('sort_order').notNull().default(0),
    blocks: jsonb('blocks').$type<PageBlock[]>().notNull().default([]),
    publishedBlocks: jsonb('published_blocks').$type<PageBlock[]>().notNull().default([]),
    publishAt: timestamp('publish_at', { withTimezone: true }),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_pages_tenant_id').on(table.tenantId),
    uniqueIndex('idx_pages_site_id_slug').on(table.siteId, table.slug),
  ],
);

export const pageRevisions = pgTable(
  'page_revisions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    pageId: uuid('page_id')
      .notNull()
      .references(() => pages.id, { onDelete: 'cascade' }),
    blocks: jsonb('blocks').$type<PageBlock[]>().notNull(),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_page_revisions_tenant_id').on(table.tenantId),
    index('idx_page_revisions_page_id').on(table.pageId),
  ],
);

export const media = pgTable(
  'media',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    siteId: uuid('site_id')
      .notNull()
      .references(() => sites.id, { onDelete: 'cascade' }),
    folder: text('folder').notNull().default('/'),
    altText: text('alt_text').notNull().default(''),
    url: text('url').notNull(),
    publicId: text('public_id').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_media_tenant_id').on(table.tenantId),
    index('idx_media_site_id').on(table.siteId),
  ],
);

export const menus = pgTable(
  'menus',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    siteId: uuid('site_id')
      .notNull()
      .references(() => sites.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    items: jsonb('items').$type<MenuItem[]>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_menus_tenant_id').on(table.tenantId),
    index('idx_menus_site_id').on(table.siteId),
  ],
);

export const categories = pgTable(
  'categories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    siteId: uuid('site_id')
      .notNull()
      .references(() => sites.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    description: text('description').notNull().default(''),
    translations: jsonb('translations').$type<Record<string, CategoryTranslation>>().notNull().default({}),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_categories_tenant_id').on(table.tenantId),
    index('idx_categories_site_id').on(table.siteId),
    uniqueIndex('idx_categories_site_id_slug').on(table.siteId, table.slug),
  ],
);

export const pageTranslations = pgTable(
  'page_translations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    siteId: uuid('site_id')
      .notNull()
      .references(() => sites.id, { onDelete: 'cascade' }),
    pageId: uuid('page_id')
      .notNull()
      .references(() => pages.id, { onDelete: 'cascade' }),
    locale: text('locale').notNull(),
    title: text('title').notNull(),
    seoTitle: text('seo_title'),
    seoDescription: text('seo_description'),
    blocks: jsonb('blocks').$type<PageBlock[]>().notNull().default([]),
    publishedBlocks: jsonb('published_blocks').$type<PageBlock[]>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_page_translations_tenant_id').on(table.tenantId),
    index('idx_page_translations_site_id').on(table.siteId),
    uniqueIndex('idx_page_translations_page_locale').on(table.pageId, table.locale),
  ],
);

export const localizationEntries = pgTable(
  'localization_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    siteId: uuid('site_id').references(() => sites.id, { onDelete: 'cascade' }),
    scope: text('scope').notNull().default('site'),
    key: text('key').notNull(),
    description: text('description').notNull().default(''),
    values: jsonb('values').$type<Record<string, string>>().notNull().default({}),
    publishedValues: jsonb('published_values').$type<Record<string, string>>().notNull().default({}),
    status: pageStatusEnum('status').notNull().default('draft'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_localization_entries_tenant_id').on(table.tenantId),
    index('idx_localization_entries_site_id').on(table.siteId),
    index('idx_localization_entries_scope_key').on(table.tenantId, table.scope, table.key),
  ],
);

export const formSubmissions = pgTable(
  'form_submissions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    siteId: uuid('site_id')
      .notNull()
      .references(() => sites.id, { onDelete: 'cascade' }),
    formKey: text('form_key').notNull(),
    data: jsonb('data').$type<Record<string, unknown>>().notNull(),
    ipHash: text('ip_hash').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_form_submissions_tenant_id').on(table.tenantId),
    index('idx_form_submissions_site_id').on(table.siteId),
  ],
);

export const domains = pgTable(
  'domains',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    siteId: uuid('site_id')
      .notNull()
      .references(() => sites.id, { onDelete: 'cascade' }),
    hostname: text('hostname').notNull().unique(),
    verified: boolean('verified').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_domains_tenant_id').on(table.tenantId),
    index('idx_domains_site_id').on(table.siteId),
  ],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    entity: text('entity').notNull(),
    entityId: text('entity_id'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_audit_logs_tenant_id').on(table.tenantId),
    index('idx_audit_logs_created_at').on(table.createdAt),
  ],
);

export const siteTemplates = pgTable('site_templates', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull().unique(),
  description: text('description').notNull(),
  pages: jsonb('pages').$type<TemplatePageDefinition[]>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const fcShops = pgTable(
  'fc_shops',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    siteId: uuid('site_id').references(() => sites.id, { onDelete: 'set null' }),
    ownerCmsUserId: uuid('owner_cms_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    dhakaFeeBdt: integer('dhaka_fee_bdt').notNull().default(70),
    outsideFeeBdt: integer('outside_fee_bdt').notNull().default(130),
    dupWindowHours: integer('dup_window_hours').notNull().default(48),
    orderMode: text('order_mode').$type<FcOrderMode>().notNull().default('assisted'),
    autoFraudCheck: boolean('auto_fraud_check').notNull().default(true),
    plan: text('plan').notNull().default('trial'),
    trialEndsAt: timestamp('trial_ends_at', { withTimezone: true }).notNull(),
    subscriptionEnds: timestamp('subscription_ends', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_fc_shops_tenant_id').on(table.tenantId),
    index('idx_fc_shops_site_id').on(table.siteId),
  ],
);

export const fcShopMembers = pgTable(
  'fc_shop_members',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => fcShops.id, { onDelete: 'cascade' }),
    cmsUserId: uuid('cms_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    displayName: text('display_name').notNull(),
    role: text('role').notNull().default('moderator'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_fc_shop_members_tenant_id').on(table.tenantId),
    uniqueIndex('idx_fc_shop_members_shop_user').on(table.shopId, table.cmsUserId),
  ],
);

export const fcCourierAccounts = pgTable(
  'fc_courier_accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => fcShops.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull().default('steadfast'),
    apiKeyEnc: text('api_key_enc').notNull(),
    secretKeyEnc: text('secret_key_enc').notNull(),
    webhookTokenHash: text('webhook_token_hash'),
    authErrorCount: integer('auth_error_count').notNull().default(0),
    lastAuthErrorAt: timestamp('last_auth_error_at', { withTimezone: true }),
    isValid: boolean('is_valid').notNull().default(true),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_fc_courier_accounts_tenant_id').on(table.tenantId),
    uniqueIndex('idx_fc_courier_accounts_shop_provider').on(table.shopId, table.provider),
  ],
);

export const fcCustomers = pgTable(
  'fc_customers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => fcShops.id, { onDelete: 'cascade' }),
    phoneNormalized: text('phone_normalized').notNull(),
    name: text('name'),
    email: text('email'),
    defaultDistrict: text('default_district'),
    defaultAddress: text('default_address'),
    ownTotalOrders: integer('own_total_orders').notNull().default(0),
    ownDelivered: integer('own_delivered').notNull().default(0),
    ownReturned: integer('own_returned').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_fc_customers_tenant_id').on(table.tenantId),
    uniqueIndex('idx_fc_customers_shop_phone').on(table.shopId, table.phoneNormalized),
  ],
);

export const fcFraudScoreCache = pgTable(
  'fc_fraud_score_cache',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => fcShops.id, { onDelete: 'cascade' }),
    phoneNormalized: text('phone_normalized').notNull(),
    score: integer('score'),
    riskLevel: text('risk_level').notNull().default('unknown'),
    deliveryRatio: doublePrecision('delivery_ratio'),
    returnRatio: doublePrecision('return_ratio'),
    cancellationRatio: doublePrecision('cancellation_ratio'),
    volumeBand: text('volume_band'),
    rawResponse: jsonb('raw_response').$type<Record<string, unknown>>(),
    checkedAt: timestamp('checked_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    index('idx_fc_fraud_cache_tenant_id').on(table.tenantId),
    uniqueIndex('idx_fc_fraud_cache_shop_phone').on(table.shopId, table.phoneNormalized),
    index('idx_fc_fraud_cache_expires_at').on(table.expiresAt),
  ],
);

export const fcChannelConnections = pgTable(
  'fc_channel_connections',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => fcShops.id, { onDelete: 'cascade' }),
    platform: text('platform').$type<FcChannelPlatform>().notNull().default('messenger'),
    pageId: text('page_id').notNull(),
    pageName: text('page_name').notNull(),
    igAccountId: text('ig_account_id'),
    igUsername: text('ig_username'),
    pageTokenEnc: text('page_token_enc').notNull(),
    webhookSubscribed: boolean('webhook_subscribed').notNull().default(false),
    tokenStatus: text('token_status').$type<FcChannelTokenStatus>().notNull().default('active'),
    lastWebhookAt: timestamp('last_webhook_at', { withTimezone: true }),
    lastError: text('last_error'),
    connectedAt: timestamp('connected_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_fc_channel_connections_tenant_id').on(table.tenantId),
    index('idx_fc_channel_connections_page_id').on(table.pageId),
    uniqueIndex('idx_fc_channel_connections_shop_platform_page').on(
      table.shopId,
      table.platform,
      table.pageId,
    ),
  ],
);

export const fcInboundEvents = pgTable(
  'fc_inbound_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    shopId: uuid('shop_id').references(() => fcShops.id, { onDelete: 'cascade' }),
    source: text('source').$type<FcInboundEventSource>().notNull(),
    dedupeKey: text('dedupe_key').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    status: text('status').$type<FcInboundEventStatus>().notNull().default('pending'),
    retryCount: integer('retry_count').notNull().default(0),
    nextRetryAt: timestamp('next_retry_at', { withTimezone: true }).notNull().defaultNow(),
    errorMsg: text('error_msg'),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
  },
  (table) => [
    index('idx_fc_inbound_events_tenant_id').on(table.tenantId),
    uniqueIndex('idx_fc_inbound_events_dedupe').on(table.dedupeKey),
    index('idx_fc_inbound_events_poll').on(table.status, table.nextRetryAt),
  ],
);

export const fcConversations = pgTable(
  'fc_conversations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => fcShops.id, { onDelete: 'cascade' }),
    channelId: uuid('channel_id')
      .notNull()
      .references(() => fcChannelConnections.id, { onDelete: 'cascade' }),
    platform: text('platform').$type<FcChannelPlatform>().notNull(),
    senderPsid: text('sender_psid').notNull(),
    customerName: text('customer_name'),
    referralSourceJson: jsonb('referral_source_json').$type<Record<string, unknown>>(),
    lastMessagePreview: text('last_message_preview'),
    lastMessageAt: timestamp('last_message_at', { withTimezone: true }).notNull().defaultNow(),
    lastCustomerMsgAt: timestamp('last_customer_msg_at', { withTimezone: true }),
    windowExpiresAt: timestamp('window_expires_at', { withTimezone: true }),
    unreadCount: integer('unread_count').notNull().default(0),
    assignedUserId: uuid('assigned_user_id').references(() => users.id, { onDelete: 'set null' }),
    latestExtractionId: uuid('latest_extraction_id'),
    status: text('status').$type<FcConversationStatus>().notNull().default('open'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_fc_conversations_tenant_id').on(table.tenantId),
    uniqueIndex('idx_fc_conversations_channel_sender').on(table.channelId, table.senderPsid),
    index('idx_fc_conversations_shop_last_msg').on(table.shopId, table.lastMessageAt),
  ],
);

export const fcMessages = pgTable(
  'fc_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => fcShops.id, { onDelete: 'cascade' }),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => fcConversations.id, { onDelete: 'cascade' }),
    metaMid: text('meta_mid').notNull(),
    direction: text('direction').$type<FcMessageDirection>().notNull(),
    senderType: text('sender_type').$type<FcMessageSenderType>().notNull(),
    sentByUserId: uuid('sent_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    messageType: text('message_type').$type<FcMessageType>().notNull().default('text'),
    body: text('body'),
    attachmentsJson: jsonb('attachments_json').$type<Array<Record<string, unknown>>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_fc_messages_tenant_id').on(table.tenantId),
    uniqueIndex('idx_fc_messages_meta_mid').on(table.metaMid),
    index('idx_fc_messages_convo_created').on(table.conversationId, table.createdAt),
  ],
);

export const fcAiExtractions = pgTable(
  'fc_ai_extractions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => fcShops.id, { onDelete: 'cascade' }),
    conversationId: uuid('conversation_id').references(() => fcConversations.id, {
      onDelete: 'cascade',
    }),
    sourceText: text('source_text').notNull(),
    extractedName: text('extracted_name'),
    extractedPhone: text('extracted_phone'),
    extractedEmail: text('extracted_email'),
    extractedDistrict: text('extracted_district'),
    extractedAddress: text('extracted_address'),
    extractedItems: jsonb('extracted_items').$type<FcOrderItem[]>(),
    extractedNote: text('extracted_note'),
    buyerIntent: text('buyer_intent').$type<FcBuyerIntent>(),
    missingFields: jsonb('missing_fields').$type<string[]>(),
    aiConfidence: doublePrecision('ai_confidence'),
    modelUsed: text('model_used'),
    rawLlmJson: jsonb('raw_llm_json').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_fc_ai_extractions_tenant_id').on(table.tenantId),
    index('idx_fc_ai_extractions_convo_created').on(table.conversationId, table.createdAt),
  ],
);

export const fcQuickReplies = pgTable(
  'fc_quick_replies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => fcShops.id, { onDelete: 'cascade' }),
    shortcut: text('shortcut').notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_fc_quick_replies_tenant_id').on(table.tenantId),
    uniqueIndex('idx_fc_quick_replies_shop_shortcut').on(table.shopId, table.shortcut),
  ],
);

export const fcProducts = pgTable(
  'fc_products',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => fcShops.id, { onDelete: 'cascade' }),
    sku: text('sku'),
    name: text('name').notNull(),
    variant: text('variant'),
    unitPriceBdt: integer('unit_price_bdt').notNull(),
    cogsBdt: integer('cogs_bdt').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_fc_products_tenant_id').on(table.tenantId),
    index('idx_fc_products_shop_active').on(table.shopId, table.isActive),
  ],
);

export const fcOrders = pgTable(
  'fc_orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => fcShops.id, { onDelete: 'cascade' }),
    sourceSubmissionId: uuid('source_submission_id').references(() => formSubmissions.id, {
      onDelete: 'set null',
    }),
    conversationId: uuid('conversation_id').references(() => fcConversations.id, {
      onDelete: 'set null',
    }),
    aiExtractionId: uuid('ai_extraction_id').references(() => fcAiExtractions.id, {
      onDelete: 'set null',
    }),
    invoiceCode: text('invoice_code').notNull(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => fcCustomers.id, { onDelete: 'restrict' }),
    placedVia: text('placed_via').$type<FcOrderPlacedVia>().notNull().default('manual'),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    approvedByUserId: uuid('approved_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    rawMessage: text('raw_message'),
    recipientName: text('recipient_name').notNull(),
    recipientPhone: text('recipient_phone').notNull(),
    recipientEmail: text('recipient_email'),
    district: text('district'),
    recipientAddress: text('recipient_address').notNull(),
    deliveryZone: text('delivery_zone').notNull().default('outside'),
    itemsJson: jsonb('items_json').$type<FcOrderItem[]>().notNull().default([]),
    subtotalBdt: integer('subtotal_bdt').notNull(),
    deliveryChargeBdt: integer('delivery_charge_bdt').notNull().default(0),
    advancePaidBdt: integer('advance_paid_bdt').notNull().default(0),
    advanceTrxId: text('advance_trx_id'),
    advanceVerified: boolean('advance_verified').notNull().default(false),
    codAmountBdt: integer('cod_amount_bdt').notNull(),
    cogsBdt: integer('cogs_bdt').notNull().default(0),
    aiConfidence: doublePrecision('ai_confidence'),
    fraudScoreSnapshot: doublePrecision('fraud_score_snapshot'),
    riskLevelSnapshot: text('risk_level_snapshot'),
    riskReasonsJson: jsonb('risk_reasons_json').$type<string[]>(),
    riskOverrideNote: text('risk_override_note'),
    status: text('status').notNull().default('draft'),
    consignmentId: text('consignment_id'),
    trackingCode: text('tracking_code'),
    courierStatus: text('courier_status'),
    courierFeeBdt: integer('courier_fee_bdt').notNull().default(0),
    returnFeeBdt: integer('return_fee_bdt').notNull().default(0),
    codFeeBdt: integer('cod_fee_bdt').notNull().default(0),
    bookedAt: timestamp('booked_at', { withTimezone: true }),
    deliveredAt: timestamp('delivered_at', { withTimezone: true }),
    returnedAt: timestamp('returned_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_fc_orders_tenant_id').on(table.tenantId),
    index('idx_fc_orders_shop_status').on(table.shopId, table.status),
    index('idx_fc_orders_shop_phone_created').on(
      table.shopId,
      table.recipientPhone,
      table.createdAt,
    ),
    index('idx_fc_orders_consignment_id').on(table.consignmentId),
    uniqueIndex('idx_fc_orders_shop_invoice').on(table.shopId, table.invoiceCode),
  ],
);

export const fcPayouts = pgTable(
  'fc_payouts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => fcShops.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull().default('steadfast'),
    externalPaymentId: text('external_payment_id').notNull(),
    payoutDate: date('payout_date'),
    expectedBdt: integer('expected_bdt').notNull().default(0),
    receivedBdt: integer('received_bdt').notNull().default(0),
    discrepancyBdt: integer('discrepancy_bdt').notNull().default(0),
    status: text('status').notNull().default('pending'),
    rawPayload: jsonb('raw_payload').$type<Record<string, unknown>>(),
    syncedAt: timestamp('synced_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_fc_payouts_tenant_id').on(table.tenantId),
    uniqueIndex('idx_fc_payouts_shop_ext').on(table.shopId, table.provider, table.externalPaymentId),
  ],
);

export const fcWebhookEvents = pgTable(
  'fc_webhook_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => fcShops.id, { onDelete: 'cascade' }),
    dedupeKey: text('dedupe_key').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    processed: boolean('processed').notNull().default(false),
    errorMsg: text('error_msg'),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_fc_webhook_events_tenant_id').on(table.tenantId),
    uniqueIndex('idx_fc_webhook_events_dedupe').on(table.dedupeKey),
  ],
);

export const fcSubscriptions = pgTable(
  'fc_subscriptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => fcShops.id, { onDelete: 'cascade' }),
    plan: text('plan').notNull(),
    amountBdt: integer('amount_bdt').notNull(),
    method: text('method').notNull(),
    trxId: text('trx_id').notNull(),
    status: text('status').notNull().default('pending'),
    reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    periodEnd: timestamp('period_end', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_fc_subscriptions_tenant_id').on(table.tenantId),
    index('idx_fc_subscriptions_shop_status').on(table.shopId, table.status),
  ],
);

export const schema = {
  userRoleEnum,
  pageStatusEnum,
  tenants,
  users,
  refreshTokens,
  passwordResets,
  userInvites,
  sites,
  pages,
  pageTranslations,
  localizationEntries,
  pageRevisions,
  media,
  menus,
  categories,
  formSubmissions,
  domains,
  auditLogs,
  siteTemplates,
  fcShops,
  fcShopMembers,
  fcCourierAccounts,
  fcCustomers,
  fcFraudScoreCache,
  fcChannelConnections,
  fcInboundEvents,
  fcConversations,
  fcMessages,
  fcAiExtractions,
  fcQuickReplies,
  fcProducts,
  fcOrders,
  fcPayouts,
  fcWebhookEvents,
  fcSubscriptions,
};
