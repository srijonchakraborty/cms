import { z } from 'zod';
import { localeCodeSchema } from '../../utils/sanitize.js';
import { slugSchema } from '../tenants/tenants.schema.js';

export const publicSiteParamSchema = z.object({
  slug: slugSchema,
});

export const publicPageParamSchema = z.object({
  slug: slugSchema,
  pageSlug: slugSchema,
});

export const publicLangQuerySchema = z.object({
  lang: localeCodeSchema.optional(),
});

export const previewQuerySchema = z.object({
  token: z.string().trim().min(16, 'Preview token is required').max(4096),
  lang: localeCodeSchema.optional(),
});
