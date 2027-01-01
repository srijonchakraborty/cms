import { z } from 'zod';

export const createFcShopSchema = z
  .object({
    name: z.string().trim().min(2, 'Shop name must be at least 2 characters').max(120),
    siteId: z.string().trim().uuid('Invalid site identifier').nullable().optional(),
    dhakaFeeBdt: z.coerce.number().int().min(0).max(2000).default(70),
    outsideFeeBdt: z.coerce.number().int().min(0).max(5000).default(130),
    dupWindowHours: z.coerce.number().int().min(1).max(720).default(48),
    orderMode: z.enum(['assisted', 'auto_green']).default('assisted'),
    autoFraudCheck: z.boolean().default(true),
  })
  .strict();

export const updateFcShopSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    siteId: z.string().trim().uuid('Invalid site identifier').nullable().optional(),
    dhakaFeeBdt: z.coerce.number().int().min(0).max(2000).optional(),
    outsideFeeBdt: z.coerce.number().int().min(0).max(5000).optional(),
    dupWindowHours: z.coerce.number().int().min(1).max(720).optional(),
    orderMode: z.enum(['assisted', 'auto_green']).optional(),
    autoFraudCheck: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const updateSteadfastSettingsSchema = z
  .object({
    apiKey: z.string().trim().min(4, 'API key is too short').max(256),
    secretKey: z.string().trim().min(4, 'Secret key is too short').max(256),
  })
  .strict();

export const upsertTeamMemberSchema = z
  .object({
    cmsUserId: z.string().trim().uuid('Invalid CMS user identifier'),
    displayName: z.string().trim().min(1).max(100).optional(),
    role: z.enum(['owner', 'moderator']).default('moderator'),
    isActive: z.boolean().default(true),
  })
  .strict();

export const parseOrderSchema = z
  .object({
    rawText: z.string().trim().min(3, 'Message text is too short').max(4000),
  })
  .strict();

export const fcOrderItemSchema = z
  .object({
    productId: z.string().trim().uuid().optional(),
    name: z.string().trim().min(1).max(140),
    variant: z.string().trim().max(80).optional(),
    qty: z.coerce.number().int().min(1).max(1000).default(1),
    unitPriceBdt: z.coerce.number().int().min(0).max(500000),
    cogsBdt: z.coerce.number().int().min(0).max(500000).optional(),
  })
  .strict();

export const createFcOrderSchema = z
  .object({
    recipientName: z.string().trim().min(2).max(100),
    recipientPhone: z.string().trim().min(8).max(24),
    recipientEmail: z.string().trim().email('Invalid email address').max(180).nullable().optional(),
    district: z.string().trim().max(80).nullable().optional(),
    recipientAddress: z.string().trim().min(4).max(490),
    deliveryZone: z.enum(['dhaka', 'outside']),
    items: z.array(fcOrderItemSchema).min(1).max(50),
    deliveryChargeBdt: z.coerce.number().int().min(0).max(5000).optional(),
    advancePaidBdt: z.coerce.number().int().min(0).max(500000).default(0),
    advanceTrxId: z.string().trim().max(80).nullable().optional(),
    advanceVerified: z.boolean().default(false),
    cogsBdt: z.coerce.number().int().min(0).max(500000).default(0),
    rawMessage: z.string().trim().max(4000).nullable().optional(),
    sourceSubmissionId: z.string().trim().uuid('Invalid submission ID').nullable().optional(),
    conversationId: z.string().trim().uuid('Invalid conversation ID').nullable().optional(),
    aiExtractionId: z.string().trim().uuid('Invalid extraction ID').nullable().optional(),
    placedVia: z.enum(['manual', 'ai_assisted', 'ai_auto']).default('manual'),
    aiConfidence: z.coerce.number().min(0).max(1).nullable().optional(),
    fraudScoreSnapshot: z.coerce.number().min(0).max(100).nullable().optional(),
    riskLevelSnapshot: z.enum(['green', 'yellow', 'red', 'unknown']).nullable().optional(),
    riskReasonsJson: z.array(z.string().max(240)).max(20).nullable().optional(),
    status: z.enum(['draft', 'hold_advance', 'ready_to_book']).optional(),
  })
  .strict();

export const updateOrderAdvanceSchema = z
  .object({
    advancePaidBdt: z.coerce.number().int().min(0).max(500000),
    advanceTrxId: z.string().trim().min(3).max(80),
    advanceVerified: z.boolean().default(true),
  })
  .strict();

export const bookOrderSchema = z
  .object({
    riskOverrideNote: z.string().trim().min(4).max(300).optional(),
  })
  .strict();

export const subscriptionRequestSchema = z
  .object({
    plan: z.enum(['starter', 'growth']),
    amountBdt: z.coerce.number().int().min(100).max(100000),
    method: z.enum(['bkash', 'nagad']),
    trxId: z.string().trim().min(4).max(60),
  })
  .strict();

export const reviewSubscriptionSchema = z
  .object({
    status: z.enum(['active', 'rejected']),
    periodDays: z.coerce.number().int().min(1).max(365).default(30),
  })
  .strict();

export const publicParcelTrackQuerySchema = z.object({
  invoice: z.string().trim().min(3, 'Invoice code is required').max(100),
  phoneLast4: z.string().trim().regex(/^\d{4}$/, 'Last 4 digits of phone required'),
});

export type CreateFcShopInput = z.infer<typeof createFcShopSchema>;
export type UpdateFcShopInput = z.infer<typeof updateFcShopSchema>;
export type UpdateSteadfastSettingsInput = z.infer<typeof updateSteadfastSettingsSchema>;
export type UpsertTeamMemberInput = z.infer<typeof upsertTeamMemberSchema>;
export type ParseOrderInput = z.infer<typeof parseOrderSchema>;
export type CreateFcOrderInput = z.infer<typeof createFcOrderSchema>;
export type UpdateOrderAdvanceInput = z.infer<typeof updateOrderAdvanceSchema>;
export type BookOrderInput = z.infer<typeof bookOrderSchema>;
export type SubscriptionRequestInput = z.infer<typeof subscriptionRequestSchema>;
export type ReviewSubscriptionInput = z.infer<typeof reviewSubscriptionSchema>;
