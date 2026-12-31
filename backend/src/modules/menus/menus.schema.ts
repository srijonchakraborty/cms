import { z } from 'zod';
import type { MenuItem } from '../../db/types.js';
import { localeCodeSchema, safeHrefSchema } from '../../utils/sanitize.js';
import { slugSchema } from '../tenants/tenants.schema.js';

const menuItemIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/);

const labelTranslationsSchema = z.record(localeCodeSchema, z.string().trim().min(1).max(80)).optional();

const leafMenuItemSchema = z
  .object({
    id: menuItemIdSchema,
    label: z.string().trim().min(1).max(80),
    labelTranslations: labelTranslationsSchema,
    pageSlug: slugSchema.optional(),
    url: safeHrefSchema.optional(),
    openInNewTab: z.boolean().optional(),
  })
  .strict()
  .refine((item) => Boolean(item.pageSlug || item.url), 'Menu item must specify pageSlug or url');

const secondLevelMenuItemSchema = z
  .object({
    id: menuItemIdSchema,
    label: z.string().trim().min(1).max(80),
    labelTranslations: labelTranslationsSchema,
    pageSlug: slugSchema.optional(),
    url: safeHrefSchema.optional(),
    openInNewTab: z.boolean().optional(),
    children: z.array(leafMenuItemSchema).max(20).optional(),
  })
  .strict()
  .refine((item) => Boolean(item.pageSlug || item.url), 'Menu item must specify pageSlug or url');

const topLevelMenuItemSchema = z
  .object({
    id: menuItemIdSchema,
    label: z.string().trim().min(1).max(80),
    labelTranslations: labelTranslationsSchema,
    pageSlug: slugSchema.optional(),
    url: safeHrefSchema.optional(),
    openInNewTab: z.boolean().optional(),
    children: z.array(secondLevelMenuItemSchema).max(20).optional(),
  })
  .strict()
  .refine((item) => Boolean(item.pageSlug || item.url), 'Menu item must specify pageSlug or url');

export const siteMenusParamSchema = z.object({
  siteId: z.string().uuid('Invalid site ID'),
});

export const upsertMenuSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    items: z
      .array(topLevelMenuItemSchema)
      .max(50, 'Menu cannot contain more than 50 top-level items')
      .transform((items): MenuItem[] => items),
  })
  .strict();

export type UpsertMenuInput = z.infer<typeof upsertMenuSchema>;
