import { z } from 'zod';
import { safeHexColorSchema, safeHttpUrlSchema } from '../../utils/sanitize.js';
import { slugSchema } from '../tenants/tenants.schema.js';

export const siteThemeSchema = z
  .object({
    primaryColor: safeHexColorSchema.optional(),
    secondaryColor: safeHexColorSchema.optional(),
    backgroundColor: safeHexColorSchema.optional(),
    textColor: safeHexColorSchema.optional(),
    fontFamily: z
      .string()
      .trim()
      .max(100)
      .regex(/^[a-zA-Z0-9,\s\-']+$/, 'Invalid font family characters')
      .optional(),
    logoUrl: safeHttpUrlSchema.optional(),
  })
  .strict();

export const siteSettingsSchema = z
  .object({
    faviconUrl: safeHttpUrlSchema.optional(),
    contactEmail: z.string().trim().email().max(255).optional(),
    contactPhone: z.string().trim().max(40).optional(),
    socialLinks: z
      .object({
        twitter: safeHttpUrlSchema.optional(),
        facebook: safeHttpUrlSchema.optional(),
        instagram: safeHttpUrlSchema.optional(),
        linkedin: safeHttpUrlSchema.optional(),
      })
      .strict()
      .optional(),
    footerText: z.string().trim().max(250).optional(),
  })
  .strict();

export const createSiteSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    slug: slugSchema,
    theme: siteThemeSchema.optional(),
    settings: siteSettingsSchema.optional(),
  })
  .strict();

export const updateSiteSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
    slug: slugSchema.optional(),
    theme: siteThemeSchema.optional(),
    settings: siteSettingsSchema.optional(),
    isPublished: z.boolean().optional(),
  })
  .strict();

export const siteIdParamSchema = z.object({
  id: z.string().uuid('Invalid site ID'),
});

export const listSitesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type CreateSiteInput = z.infer<typeof createSiteSchema>;
export type UpdateSiteInput = z.infer<typeof updateSiteSchema>;
export type ListSitesQuery = z.infer<typeof listSitesQuerySchema>;
