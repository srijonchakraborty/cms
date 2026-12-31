import { z } from 'zod';

export const passwordPolicySchema = z
  .string()
  .min(12, 'Password must be at least 12 characters long')
  .max(128, 'Password must be at most 128 characters long')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

export const totpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Two-factor code must be a 6-digit number');

export const loginIdentifierSchema = z
  .string()
  .trim()
  .toLowerCase()
  .transform((value) => (value === 'admin' ? 'admin@platform.local' : value))
  .pipe(z.string().email('Invalid email address').max(255));

export const loginSchema = z
  .object({
    email: loginIdentifierSchema,
    password: z.string().min(1, 'Password is required').max(128),
    totpCode: totpCodeSchema.optional(),
  })
  .strict();

export const updateMyAccountSchema = z
  .object({
    email: z.string().trim().email('Invalid email address').max(255).toLowerCase().optional(),
    currentPassword: z.string().min(1, 'Current password is required').max(128).optional(),
    newPassword: passwordPolicySchema.optional(),
  })
  .strict()
  .refine((val) => val.email !== undefined || val.newPassword !== undefined, {
    message: 'Provide email or newPassword to update',
  })
  .refine((val) => !val.newPassword || Boolean(val.currentPassword), {
    message: 'Current password is required to set a new password',
    path: ['currentPassword'],
  });

export const acceptInviteSchema = z
  .object({
    token: z.string().trim().min(16, 'Invalid invite token').max(256),
    password: passwordPolicySchema,
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required').max(128),
    newPassword: passwordPolicySchema,
  })
  .strict();

export const forgotPasswordSchema = z
  .object({
    email: z.string().trim().email('Invalid email address').max(255).toLowerCase(),
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(16, 'Invalid reset token').max(256),
    newPassword: passwordPolicySchema,
  })
  .strict();

export const enableTotpSchema = z
  .object({
    code: totpCodeSchema,
  })
  .strict();

export const disableTotpSchema = z
  .object({
    password: z.string().min(1, 'Password is required').max(128),
    code: totpCodeSchema,
  })
  .strict();

export const authUserSchema = z.object({
  id: z.string().uuid(),
  tenantId: z.string().uuid(),
  email: z.string().email(),
  role: z.enum(['platform_admin', 'owner', 'editor', 'viewer']),
  isActive: z.boolean(),
  fcMenuEnabled: z.boolean(),
  totpEnabled: z.boolean(),
  lastLoginAt: z.string().datetime().nullable(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateMyAccountInput = z.infer<typeof updateMyAccountSchema>;
export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type EnableTotpInput = z.infer<typeof enableTotpSchema>;
export type DisableTotpInput = z.infer<typeof disableTotpSchema>;
export type AuthUserDto = z.infer<typeof authUserSchema>;
