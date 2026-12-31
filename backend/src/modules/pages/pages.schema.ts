import { z } from 'zod';
import { localeCodeSchema, safeHttpUrlSchema } from '../../utils/sanitize.js';
import { slugSchema } from '../tenants/tenants.schema.js';
import { pageBlocksArraySchema } from './blocks.schema.js';

export const pageIdParamSchema = z.object({
  id: z.string().uuid('Invalid page ID'),
});

export const pageTranslationParamSchema = z.object({
  id: z.string().uuid('Invalid page ID'),
  locale: localeCodeSchema,
});

export const sitePagesParamSchema = z.object({
  siteId: z.string().uuid('Invalid site ID'),
});

export const listPagesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const createPageSchema = z
  .object({
    slug: slugSchema,
    title: z.string().trim().min(1).max(150),
    seoTitle: z.string().trim().max(160).nullable().optional(),
    seoDescription: z.string().trim().max(320).nullable().optional(),
    seoImageUrl: safeHttpUrlSchema.nullable().optional(),
    canonicalUrl: safeHttpUrlSchema.nullable().optional(),
    sortOrder: z.number().int().min(0).max(10_000).optional(),
    blocks: pageBlocksArraySchema.optional(),
  })
  .strict();

export const updatePageSchema = z
  .object({
    slug: slugSchema.optional(),
    title: z.string().trim().min(1).max(150).optional(),
    seoTitle: z.string().trim().max(160).nullable().optional(),
    seoDescription: z.string().trim().max(320).nullable().optional(),
    seoImageUrl: safeHttpUrlSchema.nullable().optional(),
    canonicalUrl: safeHttpUrlSchema.nullable().optional(),
    sortOrder: z.number().int().min(0).max(10_000).optional(),
    blocks: pageBlocksArraySchema.optional(),
  })
  .strict();

export const schedulePageSchema = z
  .object({
    publishAt: z.string().datetime().nullable(),
  })
  .strict();

export const upsertPageTranslationSchema = z
  .object({
    title: z.string().trim().min(1).max(150),
    seoTitle: z.string().trim().max(160).nullable().optional(),
    seoDescription: z.string().trim().max(320).nullable().optional(),
    blocks: pageBlocksArraySchema,
    publish: z.boolean().optional(),
  })
  .strict();

export type CreatePageInput = z.infer<typeof createPageSchema>;
export type UpdatePageInput = z.infer<typeof updatePageSchema>;
export type ListPagesQuery = z.infer<typeof listPagesQuerySchema>;
export type SchedulePageInput = z.infer<typeof schedulePageSchema>;
export type UpsertPageTranslationInput = z.infer<typeof upsertPageTranslationSchema>;
