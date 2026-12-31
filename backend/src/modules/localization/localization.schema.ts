import { z } from 'zod';
import { localeCodeSchema } from '../../utils/sanitize.js';

export const localizationScopeSchema = z.enum(['cms', 'site']);

export const localizationKeySchema = z
  .string()
  .trim()
  .min(1, 'Localization key is required')
  .max(120, 'Localization key must be 120 characters or fewer')
  .regex(/^[a-zA-Z0-9._-]+$/, 'Key may only contain letters, numbers, dots, underscores, or dashes');

export const localizationValuesSchema = z
  .record(localeCodeSchema, z.string().max(2000))
  .refine((rec) => Object.keys(rec).length <= 30, 'Maximum 30 locales per key');

export const localizationIdParamSchema = z.object({
  id: z.string().uuid('Invalid localization entry ID'),
});

export const listLocalizationQuerySchema = z.object({
  scope: localizationScopeSchema.optional(),
  siteId: z.string().uuid('Invalid site ID').optional(),
  search: z.string().trim().max(120).optional(),
});

export const upsertLocalizationSchema = z
  .object({
    scope: localizationScopeSchema,
    siteId: z.string().uuid('Invalid site ID').nullable().optional(),
    key: localizationKeySchema,
    description: z.string().trim().max(300).optional().default(''),
    values: localizationValuesSchema,
    publish: z.boolean().optional().default(false),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.scope === 'site' && !val.siteId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['siteId'],
        message: 'siteId is required when scope is site',
      });
    }
    if (val.scope === 'cms' && val.siteId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['siteId'],
        message: 'siteId must not be set when scope is cms',
      });
    }
  });

export const importLocalizationSchema = z
  .object({
    scope: localizationScopeSchema,
    siteId: z.string().uuid('Invalid site ID').nullable().optional(),
    publish: z.boolean().optional().default(true),
    overwriteExisting: z.boolean().optional().default(false),
    entries: z
      .array(
        z
          .object({
            key: localizationKeySchema,
            description: z.string().trim().max(300).optional().default(''),
            values: localizationValuesSchema,
          })
          .strict(),
      )
      .min(1)
      .max(200),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.scope === 'site' && !val.siteId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['siteId'],
        message: 'siteId is required when scope is site',
      });
    }
    if (val.scope === 'cms' && val.siteId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['siteId'],
        message: 'siteId must not be set when scope is cms',
      });
    }
  });

export const publishLocalizationSchema = z
  .object({
    scope: localizationScopeSchema.optional(),
    siteId: z.string().uuid('Invalid site ID').optional(),
    ids: z.array(z.string().uuid()).max(200).optional(),
  })
  .strict();

export type LocalizationScope = z.infer<typeof localizationScopeSchema>;
export type ListLocalizationQuery = z.infer<typeof listLocalizationQuerySchema>;
export type UpsertLocalizationInput = z.infer<typeof upsertLocalizationSchema>;
export type ImportLocalizationInput = z.infer<typeof importLocalizationSchema>;
export type PublishLocalizationInput = z.infer<typeof publishLocalizationSchema>;
