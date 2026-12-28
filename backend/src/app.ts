import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import type { Env } from './config/env.js';
import { AppError, createErrorHandler } from './middleware/error-handler.js';

export function createApp(env: Env): Express {
  const app = express();
  const isProduction = env.NODE_ENV === 'production';

  // Trust first proxy (Render / reverse proxy) so rate limiting and secure cookies work
  app.set('trust proxy', 1);

  // Security headers
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      hsts: isProduction
        ? {
            maxAge: 31536000,
            includeSubDomains: true,
          }
        : false,
    }),
  );

  // Strict CORS: exact FRONTEND_URL only, never wildcard with credentials
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || origin === env.FRONTEND_URL) {
          callback(null, true);
          return;
        }
        callback(new AppError(403, 'CORS_NOT_ALLOWED', 'Origin not allowed by CORS'));
      },
      credentials: true,
    }),
  );

  // Global rate limit
  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 300,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: {
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many requests, please try again later.',
        },
      },
    }),
  );

  // Request size limits & cookie parsing
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser());

  // Health route
  app.get('/api/v1/health', (_req, res) => {
    res.status(200).json({
      data: {
        status: 'ok',
        timestamp: new Date().toISOString(),
      },
    });
  });

  // 404 handler
  app.use((_req, _res, next) => {
    next(new AppError(404, 'NOT_FOUND', 'Route not found'));
  });

  // Central error handler
  app.use(createErrorHandler(isProduction));

  return app;
}
