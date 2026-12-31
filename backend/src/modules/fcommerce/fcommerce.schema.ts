import { z } from 'zod';

export const createFcShopSchema = z
  .object({
    name: z.string().trim().min(2, 'Shop name must be at least 2 characters').max(120),
    siteId: z.string().trim().uuid('Invalid site identifier').nullable().optional(),
    dhakaFeeBdt: z.coerce.number().int().min(0).max(2000).default(70),
    outsideFeeBdt: z.coerce.number().int().min(0).max(5000).default(130),
    dupWindowHours: z.coerce.number().int().min(1).max(720).default(48),
  })
  .strict();

export const updateFcShopSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    siteId: z.string().trim().uuid('Invalid site identifier').nullable().optional(),
    dhakaFeeBdt: z.coerce.number().int().min(0).max(2000).optional(),
    outsideFeeBdt: z.coerce.number().int().min(0).max(5000).optional(),
    dupWindowHours: z.coerce.number().int().min(1).max(720).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const updateSteadfastSettingsSchema = z
  .object({
    apiKey: z.string().trim().min(4, 'API key is too short').max(256),
    secretKey: z.string().trim().min(4, 'Secret key is too short').max(256),
  })
  .strict();

export const upsertTeamMemberSchema = z
  .object({
    cmsUserId: z.string().trim().uuid('Invalid CMS user identifier'),
    displayName: z.string().trim().min(1).max(100).optional(),
    role: z.enum(['owner', 'moderator']).default('moderator'),
    isActive: z.boolean().default(true),
  })
  .strict();

export type CreateFcShopInput = z.infer<typeof createFcShopSchema>;
export type UpdateFcShopInput = z.infer<typeof updateFcShopSchema>;
export type UpdateSteadfastSettingsInput = z.infer<typeof updateSteadfastSettingsSchema>;
export type UpsertTeamMemberInput = z.infer<typeof upsertTeamMemberSchema>;
