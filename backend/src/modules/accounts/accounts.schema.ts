import { z } from 'zod';
import { passwordPolicySchema } from '../auth/auth.schema.js';

export const userIdParamSchema = z.object({
  id: z.string().uuid('Invalid user ID'),
});

export const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const inviteUserSchema = z
  .object({
    email: z.string().trim().email('Invalid email address').max(255).toLowerCase(),
    role: z.enum(['owner', 'editor', 'viewer']),
  })
  .strict();

export const createUserSchema = z
  .object({
    email: z.string().trim().email('Invalid email address').max(255).toLowerCase(),
    password: passwordPolicySchema,
    role: z.enum(['platform_admin', 'owner', 'editor', 'viewer']).default('editor'),
    isActive: z.boolean().optional().default(true),
    fcMenuEnabled: z.boolean().nullable().optional(),
  })
  .strict();

export const updateUserSchema = z
  .object({
    email: z.string().trim().email('Invalid email address').max(255).toLowerCase().optional(),
    role: z.enum(['platform_admin', 'owner', 'editor', 'viewer']).optional(),
    isActive: z.boolean().optional(),
    fcMenuEnabled: z.boolean().nullable().optional(),
    password: passwordPolicySchema.optional(),
  })
  .strict()
  .refine(
    (val) =>
      val.email !== undefined ||
      val.role !== undefined ||
      val.isActive !== undefined ||
      val.fcMenuEnabled !== undefined ||
      val.password !== undefined,
    { message: 'Provide at least one field to update' },
  );

export const updateUserStatusSchema = z
  .object({
    isActive: z.boolean(),
  })
  .strict();

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type InviteUserInput = z.infer<typeof inviteUserSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;
