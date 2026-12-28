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
      ],
      censor: '[REDACTED]',
    },
  });
}

export const logger = createLogger();
