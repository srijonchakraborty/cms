import { z } from 'zod';
import { localeCodeSchema } from '../../utils/sanitize.js';
import {
  localizationKeySchema,
  localizationValuesSchema,
} from '../localization/localization.schema.js';
import { pageBlocksArraySchema } from '../pages/blocks.schema.js';
import { slugSchema } from '../tenants/tenants.schema.js';

export const siteLanguagesParamSchema = z.object({
  siteId: z.string().uuid('Invalid site ID'),
});

export const exportLanguagesQuerySchema = z.object({
  locale: localeCodeSchema.optional(),
});

const siteLocaleDefSchema = z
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

const menuTranslationItemSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    labelTranslations: z.record(localeCodeSchema, z.string().trim().min(1).max(80)).optional(),
  })
  .strict();

const categoryTranslationItemSchema = z
  .object({
    slug: slugSchema,
    translations: z.record(
      localeCodeSchema,
      z
        .object({
          name: z.string().trim().min(1).max(80).optional(),
          description: z.string().trim().max(300).optional(),
        })
        .strict(),
    ),
  })
  .strict();

const pageTranslationEntrySchema = z
  .object({
    title: z.string().trim().min(1).max(150),
    seoTitle: z.string().trim().max(160).nullable().optional(),
    seoDescription: z.string().trim().max(320).nullable().optional(),
    blocks: pageBlocksArraySchema.optional(),
  })
  .strict();

export const importSiteLanguagePackSchema = z
  .object({
    format: z.literal('cms-language-pack-v1').optional(),
    exportedAt: z.string().optional(),
    site: z
      .object({
        slug: z.string().optional(),
        title: z.string().optional(),
      })
      .optional(),
    defaultLocale: localeCodeSchema.optional(),
    showLanguageSwitcher: z.boolean().optional(),
    publish: z.boolean().optional().default(true),
    supportedLocales: z.array(siteLocaleDefSchema).max(25).optional(),
    localizedSettings: z.record(localeCodeSchema, localizedSiteStringsSchema).optional(),
    menus: z
      .array(
        z
          .object({
            name: z.string().trim().min(1).max(80),
            items: z.array(menuTranslationItemSchema).max(100),
          })
          .strict(),
      )
      .max(20)
      .optional(),
    categories: z.array(categoryTranslationItemSchema).max(100).optional(),
    pages: z
      .array(
        z
          .object({
            slug: slugSchema,
            title: z.string().optional(),
            translations: z.record(localeCodeSchema, pageTranslationEntrySchema),
          })
          .strict(),
      )
      .max(100)
      .optional(),
    localizationEntries: z
      .array(
        z
          .object({
            key: localizationKeySchema,
            description: z.string().trim().max(300).optional().default(''),
            values: localizationValuesSchema,
          })
          .strict(),
      )
      .max(300)
      .optional(),
  })
  .strict();

export type ExportLanguagesQuery = z.infer<typeof exportLanguagesQuerySchema>;
export type ImportSiteLanguagePackInput = z.infer<typeof importSiteLanguagePackSchema>;
