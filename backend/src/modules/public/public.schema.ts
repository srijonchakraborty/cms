import { z } from 'zod';
import { slugSchema } from '../tenants/tenants.schema.js';

export const publicSiteParamSchema = z.object({
  slug: slugSchema,
});

export const publicPageParamSchema = z.object({
  slug: slugSchema,
  pageSlug: slugSchema,
});
