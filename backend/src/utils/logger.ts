import pino from 'pino';

export function createLogger(nodeEnv: string = process.env['NODE_ENV'] ?? 'development') {
  return pino({
    level: nodeEnv === 'test' ? 'silent' : nodeEnv === 'production' ? 'info' : 'debug',
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'res.headers["set-cookie"]',
        '*.password',
        '*.passwordHash',
        '*.token',
        '*.secret',
        '*.JWT_SECRET',
        '*.DATABASE_URL',
        '*.CLOUDINARY_URL',
        '*.FC_KEYS_ENCRYPTION_KEY',
        '*.GEMINI_API_KEY',
        '*.OPENAI_API_KEY',
        '*.apiKey',
        '*.secretKey',
        '*.bearerToken',
        '*.apiKeyEnc',
        '*.secretKeyEnc',
      ],
      censor: '[REDACTED]',
    },
  });
}

export const logger = createLogger();
