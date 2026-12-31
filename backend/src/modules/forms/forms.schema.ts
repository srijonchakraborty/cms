import { z } from 'zod';
import { isSafeHttpUrl, sanitizeRichText } from '../../utils/sanitize.js';
import { slugSchema } from '../tenants/tenants.schema.js';

export const publicFormSubmitParamsSchema = z.object({
  slug: slugSchema,
  formKey: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9_-]+$/, 'Invalid form key'),
});

export const siteSubmissionsParamsSchema = z.object({
  siteId: z.string().uuid('Invalid site ID'),
});

export const listSubmissionsQuerySchema = z.object({
  formKey: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-z0-9_-]+$/)
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export const submitFormBodySchema = z
  .object({
    fields: z
      .record(
        z
          .string()
          .trim()
          .min(1)
          .max(40)
          .regex(/^[a-z0-9_]+$/),
        z
          .string()
          .trim()
          .max(4096)
          .transform((val) => {
            if (!val.includes('<') && !val.includes('>') && isSafeHttpUrl(val)) {
              return val;
            }
            return sanitizeRichText(val);
          }),
      )
      .refine((obj) => Object.keys(obj).length >= 1 && Object.keys(obj).length <= 15, {
        message: 'Form submission must contain between 1 and 15 fields',
      }),
    _hp: z.string().max(100).optional(), // Honeypot spam trap
  })
  .strict();

export type SubmitFormInput = z.infer<typeof submitFormBodySchema>;
export type ListSubmissionsQuery = z.infer<typeof listSubmissionsQuerySchema>;
