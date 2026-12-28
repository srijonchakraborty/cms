import { z } from 'zod';
import { siteSettingsSchema, siteThemeSchema } from '../sites/sites.schema.js';
import { slugSchema } from '../tenants/tenants.schema.js';

export const createSiteFromTemplateSchema = z
  .object({
    templateId: z.string().uuid('Invalid template ID'),
    title: z.string().trim().min(1).max(120),
    slug: slugSchema,
    theme: siteThemeSchema.optional(),
    settings: siteSettingsSchema.optional(),
  })
  .strict();

export type CreateSiteFromTemplateInput = z.infer<typeof createSiteFromTemplateSchema>;
