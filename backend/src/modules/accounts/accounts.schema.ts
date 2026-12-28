import { z } from 'zod';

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

export const updateUserStatusSchema = z
  .object({
    isActive: z.boolean(),
  })
  .strict();

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type InviteUserInput = z.infer<typeof inviteUserSchema>;
export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;
