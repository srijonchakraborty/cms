import { z } from 'zod';
import { slugSchema } from '../tenants/tenants.schema.js';

export const publicSiteParamSchema = z.object({
  slug: slugSchema,
});

export const publicPageParamSchema = z.object({
  slug: slugSchema,
  pageSlug: slugSchema,
});

export const previewQuerySchema = z.object({
  token: z.string().trim().min(16, 'Preview token is required').max(4096),
});
