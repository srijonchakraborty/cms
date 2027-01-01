import 'dotenv/config';
import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().max(65535).default(3000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DATABASE_URL_DIRECT: z.string().min(1).optional(),
  JWT_SECRET: z.string().min(48, 'JWT_SECRET must be at least 48 characters long'),
  JWT_EXPIRES_IN: z.string().min(1).default('15m'),
  REFRESH_TOKEN_EXPIRES_IN: z.string().min(1).default('7d'),
  COOKIE_DOMAIN: z.string().min(1).optional(),
  FRONTEND_URL: z.string().url('FRONTEND_URL must be a valid URL'),
  CORS_ALLOWED_ORIGINS: z.string().min(1).optional(),
  CLOUDINARY_URL: z.string().min(1).optional(),
  FC_KEYS_ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, 'FC_KEYS_ENCRYPTION_KEY must be a 64-character hex string')
    .optional(),
  GEMINI_API_KEY: z.string().min(1).optional(),
  OPENAI_API_KEY: z.string().min(1).optional(),
  META_APP_ID: z.string().min(1).optional(),
  META_APP_SECRET: z.string().min(1).optional(),
  META_WEBHOOK_VERIFY_TOKEN: z.string().min(1).optional(),
  META_GRAPH_API_VERSION: z.string().min(1).optional(),
  META_OAUTH_REDIRECT_URI: z.string().url().optional(),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(raw: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const formatted = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }
  return result.data;
}
