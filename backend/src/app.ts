import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Env } from './config/env.js';
import { createDb, type Database } from './db/client.js';
import { createCsrfMiddleware } from './middleware/csrf.js';
import { AppError, createErrorHandler } from './middleware/error-handler.js';
import { createGlobalRateLimiter } from './middleware/rate-limit.js';
import { DrizzleAuthRepository, type AuthRepository } from './modules/auth/auth.repository.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { AuthService } from './modules/auth/auth.service.js';

export interface AppDependencies {
  db?: Database;
  authRepository?: AuthRepository;
}

export function createApp(env: Env, deps?: AppDependencies): Express {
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
  app.use(createGlobalRateLimiter());

  // Request size limits & cookie parsing
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser());

  // Origin & double-submit CSRF protection on all state-changing API requests
  app.use('/api/v1', createCsrfMiddleware(env));

  // Health route
  app.get('/api/v1/health', (_req, res) => {
    res.status(200).json({
      data: {
        status: 'ok',
        timestamp: new Date().toISOString(),
      },
    });
  });

  // Auth module
  const authRepository =
    deps?.authRepository ?? new DrizzleAuthRepository(deps?.db ?? createDb(env.DATABASE_URL).db);
  const authService = new AuthService(authRepository, env);
  app.use('/api/v1/auth', createAuthRouter(authService, env));

  // 404 handler
  app.use((_req, _res, next) => {
    next(new AppError(404, 'NOT_FOUND', 'Route not found'));
  });

  // Central error handler
  app.use(createErrorHandler(isProduction));

  return app;
}
