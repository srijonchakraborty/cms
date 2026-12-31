import { z } from 'zod';
import { localeCodeSchema, safeHexColorSchema, safeHttpUrlSchema } from '../../utils/sanitize.js';
import { slugSchema } from '../tenants/tenants.schema.js';

const siteLocaleDefinitionSchema = z
  .object({
    code: localeCodeSchema,
    name: z.string().trim().min(1).max(60),
    nativeName: z.string().trim().min(1).max(60),
    dir: z.enum(['ltr', 'rtl']).optional(),
  })
  .strict();

const localizedSiteStringsSchema = z
  .object({
    title: z.string().trim().max(120).optional(),
    footerText: z.string().trim().max(250).optional(),
    defaultSeoTitle: z.string().trim().max(160).optional(),
    defaultSeoDescription: z.string().trim().max(320).optional(),
  })
  .strict();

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
    defaultSeoTitle: z.string().trim().max(160).optional(),
    defaultSeoDescription: z.string().trim().max(320).optional(),
    defaultSeoImageUrl: safeHttpUrlSchema.optional(),
    robotsAllowIndexing: z.boolean().optional(),
    defaultLocale: localeCodeSchema.optional(),
    showLanguageSwitcher: z.boolean().optional(),
    supportedLocales: z.array(siteLocaleDefinitionSchema).max(25).optional(),
    localizedSettings: z.record(localeCodeSchema, localizedSiteStringsSchema).optional(),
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

export const assignSiteTenantSchema = z
  .object({
    targetTenantId: z.string().uuid('Invalid client tenant ID'),
  })
  .strict();

export const listSitesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  allTenants: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

export type CreateSiteInput = z.infer<typeof createSiteSchema>;
export type UpdateSiteInput = z.infer<typeof updateSiteSchema>;
export type ListSitesQuery = z.infer<typeof listSitesQuerySchema>;
export type AssignSiteTenantInput = z.infer<typeof assignSiteTenantSchema>;
