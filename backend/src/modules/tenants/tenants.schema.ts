import { z } from 'zod';
import { passwordPolicySchema } from '../auth/auth.schema.js';

export const slugSchema = z
  .string()
  .trim()
  .min(2)
  .max(63)
  .regex(/^[a-z0-9-]+$/, 'Slug must be lowercase alphanumeric with hyphens')
  .refine(
    (v) => !v.startsWith('-') && !v.endsWith('-') && !v.includes('--'),
    'Slug cannot start or end with a hyphen or contain consecutive hyphens',
  );

export const tenantIdParamSchema = z.object({
  id: z.string().uuid('Invalid tenant ID'),
});

export const createTenantSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    slug: slugSchema,
    ownerEmail: z.string().trim().email().max(255).toLowerCase(),
    ownerPassword: passwordPolicySchema.optional(),
    fcMenuEnabled: z.boolean().optional(),
    maxSites: z.number().int().min(1).max(100).optional(),
    maxPagesPerSite: z.number().int().min(1).max(500).optional(),
    maxUsers: z.number().int().min(1).max(100).optional(),
    maxStorageBytes: z.number().int().min(1024 * 1024).max(10 * 1024 * 1024 * 1024).optional(),
  })
  .strict();

export const updateTenantSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    fcMenuEnabled: z.boolean().optional(),
    maxSites: z.number().int().min(1).max(100).optional(),
    maxPagesPerSite: z.number().int().min(1).max(500).optional(),
    maxUsers: z.number().int().min(1).max(100).optional(),
    maxStorageBytes: z.number().int().min(1024 * 1024).max(10 * 1024 * 1024 * 1024).optional(),
  })
  .strict()
  .refine((val) => Object.keys(val).length > 0, {
    message: 'Provide at least one field to update',
  });

export const listTenantsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type CreateTenantInput = z.infer<typeof createTenantSchema>;
export type UpdateTenantInput = z.infer<typeof updateTenantSchema>;
export type ListTenantsQuery = z.infer<typeof listTenantsQuerySchema>;
