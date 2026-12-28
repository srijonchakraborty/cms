import { z } from 'zod';

export const passwordPolicySchema = z
  .string()
  .min(12, 'Password must be at least 12 characters long')
  .max(128, 'Password must be at most 128 characters long')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

export const loginSchema = z
  .object({
    email: z.string().trim().email('Invalid email address').max(255).toLowerCase(),
    password: z.string().min(1, 'Password is required').max(128),
  })
  .strict();

export const acceptInviteSchema = z
  .object({
    token: z.string().trim().min(16, 'Invalid invite token').max(256),
    password: passwordPolicySchema,
  })
  .strict();

export const authUserSchema = z.object({
  id: z.string().uuid(),
  tenantId: z.string().uuid(),
  email: z.string().email(),
  role: z.enum(['platform_admin', 'owner', 'editor', 'viewer']),
  isActive: z.boolean(),
  totpEnabled: z.boolean(),
  lastLoginAt: z.string().datetime().nullable(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>;
export type AuthUserDto = z.infer<typeof authUserSchema>;
