import { z } from 'zod';
import { localeCodeSchema } from '../../utils/sanitize.js';
import { slugSchema } from '../tenants/tenants.schema.js';

const categoryTranslationsSchema = z
  .record(
    localeCodeSchema,
    z
      .object({
        name: z.string().trim().min(1).max(80).optional(),
        description: z.string().trim().max(300).optional(),
      })
      .strict(),
  )
  .optional();

export const siteCategoriesParamSchema = z.object({
  siteId: z.string().uuid('Invalid site ID'),
});

export const categoryIdParamSchema = z.object({
  id: z.string().uuid('Invalid category ID'),
});

export const createCategorySchema = z
  .object({
    name: z.string().trim().min(1, 'Category name is required').max(80),
    slug: slugSchema,
    description: z.string().trim().max(300).optional().default(''),
    translations: categoryTranslationsSchema.default({}),
    sortOrder: z.number().int().min(0).max(1000).optional().default(0),
  })
  .strict();

export const updateCategorySchema = z
  .object({
    name: z.string().trim().min(1, 'Category name is required').max(80).optional(),
    slug: slugSchema.optional(),
    description: z.string().trim().max(300).optional(),
    translations: categoryTranslationsSchema,
    sortOrder: z.number().int().min(0).max(1000).optional(),
  })
  .strict();

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
