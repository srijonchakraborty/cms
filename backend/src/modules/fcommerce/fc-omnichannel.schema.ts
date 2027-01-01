import { z } from 'zod';

export const metaOauthCallbackSchema = z
  .object({
    code: z.string().trim().min(4, 'Authorization code is required').max(2048),
    pageId: z.string().trim().min(1).max(120).optional(),
    subscribeWebhook: z.boolean().default(true),
  })
  .strict();

export const connectManualChannelSchema = z
  .object({
    platform: z.enum(['messenger', 'instagram']).default('messenger'),
    pageId: z.string().trim().min(2).max(120),
    pageName: z.string().trim().min(1).max(160).optional(),
    pageToken: z.string().trim().min(10, 'Page Access Token is too short').max(2048),
    igAccountId: z.string().trim().max(120).nullable().optional(),
    igUsername: z.string().trim().max(120).nullable().optional(),
    subscribeWebhook: z.boolean().default(true),
    verifyWithMeta: z.boolean().default(false),
  })
  .strict();

export const listConversationsQuerySchema = z.object({
  status: z.enum(['open', 'order_ready', 'ordered', 'resolved']).optional(),
  platform: z.enum(['messenger', 'instagram']).optional(),
  q: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const replyInboxSchema = z
  .object({
    text: z.string().trim().min(1, 'Reply text is required').max(2000),
    useHumanAgentTag: z.boolean().default(false),
  })
  .strict();

export const updateConversationStatusSchema = z
  .object({
    status: z.enum(['open', 'order_ready', 'ordered', 'resolved']),
    assignedUserId: z.string().trim().uuid().nullable().optional(),
  })
  .strict();

export const runAiExtractSchema = z
  .object({
    conversationId: z.string().trim().uuid().optional(),
    rawText: z.string().trim().min(2).max(8000).optional(),
  })
  .strict()
  .refine((data) => Boolean(data.conversationId || data.rawText), {
    message: 'Either conversationId or rawText must be provided',
  });

export const createQuickReplySchema = z
  .object({
    shortcut: z
      .string()
      .trim()
      .min(1)
      .max(40)
      .regex(/^[a-zA-Z0-9_-]+$/, 'Shortcut may only contain letters, numbers, - and _'),
    title: z.string().trim().min(1).max(100),
    body: z.string().trim().min(1).max(2000),
  })
  .strict();

export const createProductSchema = z
  .object({
    sku: z.string().trim().max(80).nullable().optional(),
    name: z.string().trim().min(1).max(160),
    variant: z.string().trim().max(120).nullable().optional(),
    unitPriceBdt: z.coerce.number().int().min(1).max(1000000),
    cogsBdt: z.coerce.number().int().min(0).max(1000000).default(0),
    isActive: z.boolean().default(true),
  })
  .strict();

export const updateProductSchema = z
  .object({
    sku: z.string().trim().max(80).nullable().optional(),
    name: z.string().trim().min(1).max(160).optional(),
    variant: z.string().trim().max(120).nullable().optional(),
    unitPriceBdt: z.coerce.number().int().min(1).max(1000000).optional(),
    cogsBdt: z.coerce.number().int().min(0).max(1000000).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export const riskCheckPostSchema = z
  .object({
    phone: z.string().trim().min(8).max(24),
  })
  .strict();

export type MetaOauthCallbackInput = z.infer<typeof metaOauthCallbackSchema>;
export type ConnectManualChannelInput = z.infer<typeof connectManualChannelSchema>;
export type ReplyInboxInput = z.infer<typeof replyInboxSchema>;
export type UpdateConversationStatusInput = z.infer<typeof updateConversationStatusSchema>;
export type RunAiExtractInput = z.infer<typeof runAiExtractSchema>;
export type CreateQuickReplyInput = z.infer<typeof createQuickReplySchema>;
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
