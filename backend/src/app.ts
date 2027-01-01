import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Env } from './config/env.js';
import { createDb, type Database } from './db/client.js';
import { createCsrfMiddleware } from './middleware/csrf.js';
import { AppError, createErrorHandler } from './middleware/error-handler.js';
import {
  createBurstRateLimiter,
  createGlobalRateLimiter,
  createWriteRateLimiter,
} from './middleware/rate-limit.js';
import { createQueryAbuseGuard, noStoreSensitiveHeaders } from './middleware/security.js';
import {
  DrizzleAccountsRepository,
  type AccountsRepository,
} from './modules/accounts/accounts.repository.js';
import { createAccountsRouter } from './modules/accounts/accounts.routes.js';
import { AccountsService } from './modules/accounts/accounts.service.js';
import { DrizzleAuthRepository, type AuthRepository } from './modules/auth/auth.repository.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { AuthService } from './modules/auth/auth.service.js';
import {
  DrizzleCategoriesRepository,
  type CategoriesRepository,
} from './modules/categories/categories.repository.js';
import {
  createCategoriesRouter,
  createSiteCategoriesRouter,
} from './modules/categories/categories.routes.js';
import { CategoriesService } from './modules/categories/categories.service.js';
import {
  DrizzleFormsRepository,
  type FormsRepository,
} from './modules/forms/forms.repository.js';
import {
  DrizzleFcommerceRepository,
  type FcommerceRepository,
} from './modules/fcommerce/fcommerce.repository.js';
import { createFcommerceRouter, createPublicFcommerceRouter } from './modules/fcommerce/fcommerce.routes.js';
import { FcommerceService } from './modules/fcommerce/fcommerce.service.js';
import {
  DrizzleFcOmnichannelRepository,
  type FcOmnichannelRepository,
} from './modules/fcommerce/fc-omnichannel.repository.js';
import { createFcOmnichannelRouter } from './modules/fcommerce/fc-omnichannel.routes.js';
import { FcOmnichannelService } from './modules/fcommerce/fc-omnichannel.service.js';
import { FcInboundWorker } from './modules/fcommerce/inbound-worker.service.js';
import type { MetaFetchLike } from './modules/fcommerce/meta.client.js';
import type { CourierFetchLike } from './modules/fcommerce/steadfast.client.js';
import {
  createPublicFormsRouter,
  createSiteSubmissionsRouter,
} from './modules/forms/forms.routes.js';
import { FormsService } from './modules/forms/forms.service.js';
import {
  DrizzleGovernanceRepository,
  type GovernanceRepository,
} from './modules/governance/governance.repository.js';
import { createGovernanceRoutes } from './modules/governance/governance.routes.js';
import { GovernanceService } from './modules/governance/governance.service.js';
import {
  DrizzleLanguagesRepository,
  type LanguagesRepository,
} from './modules/languages/languages.repository.js';
import { createSiteLanguagesRouter } from './modules/languages/languages.routes.js';
import { LanguagesService } from './modules/languages/languages.service.js';
import {
  DrizzleLocalizationRepository,
  type LocalizationRepository,
} from './modules/localization/localization.repository.js';
import { createLocalizationRouter } from './modules/localization/localization.routes.js';
import { LocalizationService } from './modules/localization/localization.service.js';
import {
  DrizzleMediaRepository,
  type MediaRepository,
} from './modules/media/media.repository.js';
import { createMediaRouter, createSiteMediaRouter } from './modules/media/media.routes.js';
import { MediaService } from './modules/media/media.service.js';
import {
  CloudinaryMediaStorage,
  isCloudinaryConfigured,
  LocalMediaStorage,
  type MediaStorageProvider,
} from './modules/media/media.storage.js';
import { DrizzleMenusRepository, type MenusRepository } from './modules/menus/menus.repository.js';
import { createSiteMenusRouter } from './modules/menus/menus.routes.js';
import { MenusService } from './modules/menus/menus.service.js';
import { DrizzlePagesRepository, type PagesRepository } from './modules/pages/pages.repository.js';
import { createPagesRouter, createSitePagesRouter } from './modules/pages/pages.routes.js';
import { PagesService } from './modules/pages/pages.service.js';
import {
  DrizzlePublicRepository,
  type PublicRepository,
} from './modules/public/public.repository.js';
import { createPublicRouter } from './modules/public/public.routes.js';
import { PublicService } from './modules/public/public.service.js';
import { DrizzleSitesRepository, type SitesRepository } from './modules/sites/sites.repository.js';
import { createSitesRouter } from './modules/sites/sites.routes.js';
import { SitesService } from './modules/sites/sites.service.js';
import { createSiteSocialRouter } from './modules/social/social.routes.js';
import { SocialService, type FetchLike } from './modules/social/social.service.js';
import {
  DrizzleTenantsRepository,
  type TenantsRepository,
} from './modules/tenants/tenants.repository.js';
import { createTenantsRouter } from './modules/tenants/tenants.routes.js';
import { TenantsService } from './modules/tenants/tenants.service.js';
import {
  DrizzleTemplatesRepository,
  type TemplatesRepository,
} from './modules/templates/templates.repository.js';
import { createTemplatesRoutes } from './modules/templates/templates.routes.js';
import { TemplatesService } from './modules/templates/templates.service.js';
import { LogOnlyEmailSender, type EmailSender } from './utils/email.js';

export interface AppDependencies {
  db?: Database;
  emailSender?: EmailSender;
  authRepository?: AuthRepository;
  tenantsRepository?: TenantsRepository;
  accountsRepository?: AccountsRepository;
  sitesRepository?: SitesRepository;
  pagesRepository?: PagesRepository;
  menusRepository?: MenusRepository;
  categoriesRepository?: CategoriesRepository;
  localizationRepository?: LocalizationRepository;
  languagesRepository?: LanguagesRepository;
  governanceRepository?: GovernanceRepository;
  publicRepository?: PublicRepository;
  mediaRepository?: MediaRepository;
  mediaStorage?: MediaStorageProvider;
  formsRepository?: FormsRepository;
  fcommerceRepository?: FcommerceRepository;
  fcOmnichannelRepository?: FcOmnichannelRepository;
  templatesRepository?: TemplatesRepository;
  socialFetch?: FetchLike;
  steadfastFetch?: CourierFetchLike;
  metaFetch?: MetaFetchLike;
  rateLimitOverrides?: {
    burstMax?: number;
    globalMax?: number;
    writeMax?: number;
    publicReadMax?: number;
  };
}

export function createApp(env: Env, deps?: AppDependencies): Express {
  const app = express();
  const isProduction = env.NODE_ENV === 'production';
  const isTest = env.NODE_ENV === 'test';

  app.disable('x-powered-by');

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
          baseUri: ["'self'"],
          formAction: ["'self'"],
        },
      },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      crossOriginOpenerPolicy: { policy: 'same-origin' },
      xFrameOptions: { action: 'deny' },
      hsts: isProduction
        ? {
            maxAge: 31536000,
            includeSubDomains: true,
          }
        : false,
    }),
  );

  // Strict CORS: exact FRONTEND_URL (plus optional explicit CORS_ALLOWED_ORIGINS), never wildcard with credentials
  const allowedOrigins = new Set<string>([new URL(env.FRONTEND_URL).origin]);
  if (env.CORS_ALLOWED_ORIGINS) {
    for (const rawOrigin of env.CORS_ALLOWED_ORIGINS.split(',')) {
      const trimmed = rawOrigin.trim();
      if (trimmed) {
        allowedOrigins.add(new URL(trimmed).origin);
      }
    }
  }
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.has(origin)) {
          callback(null, true);
          return;
        }
        callback(new AppError(403, 'CORS_NOT_ALLOWED', 'Origin not allowed by CORS'));
      },
      credentials: true,
    }),
  );

  // Multi-tier DDoS & flood rate limiting (before body parsing & DB access)
  app.use(createBurstRateLimiter(deps?.rateLimitOverrides?.burstMax ?? (isTest ? 1000 : 80)));
  app.use(createGlobalRateLimiter(deps?.rateLimitOverrides?.globalMax ?? (isTest ? 3000 : 300)));

  // Request size limits, rawBody capture for Meta HMAC, query parameter guard & cookie parsing
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );
  app.use(express.urlencoded({ extended: false, limit: '100kb', parameterLimit: 50 }));
  app.use(cookieParser());
  app.use('/api/v1', createQueryAbuseGuard());
  app.use('/api/v1', createWriteRateLimiter(deps?.rateLimitOverrides?.writeMax ?? (isTest ? 1000 : 120)));
  app.use('/api/v1', noStoreSensitiveHeaders);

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

  let sharedDb: Database | undefined = deps?.db;
  const getDb = (): Database => {
    if (!sharedDb) {
      sharedDb = createDb(env.DATABASE_URL).db;
    }
    return sharedDb;
  };

  const emailSender = deps?.emailSender ?? new LogOnlyEmailSender();

  // Auth module
  const authRepository = deps?.authRepository ?? new DrizzleAuthRepository(getDb());
  const authService = new AuthService(authRepository, env, emailSender);
  app.use('/api/v1/auth', createAuthRouter(authService, env));

  // Tenants module
  const tenantsRepository = deps?.tenantsRepository ?? new DrizzleTenantsRepository(getDb());
  const tenantsService = new TenantsService(tenantsRepository, emailSender);
  app.use('/api/v1/tenants', createTenantsRouter(tenantsService, env));

  // Accounts (tenant user management & invites) module
  const accountsRepository = deps?.accountsRepository ?? new DrizzleAccountsRepository(getDb());
  const accountsService = new AccountsService(accountsRepository, emailSender);
  app.use('/api/v1/users', createAccountsRouter(accountsService, env));

  // Sites, Pages, Menus & Governance (Revisions, Trash, Audit) modules
  const governanceRepository =
    deps?.governanceRepository ?? new DrizzleGovernanceRepository(getDb());
  const governanceService = new GovernanceService(governanceRepository);
  const governanceRoutes = createGovernanceRoutes(governanceService, env);

  const sitesRepository = deps?.sitesRepository ?? new DrizzleSitesRepository(getDb());
  const sitesService = new SitesService(sitesRepository);

  const pagesRepository = deps?.pagesRepository ?? new DrizzlePagesRepository(getDb());
  const pagesService = new PagesService(pagesRepository, governanceRepository, env);

  const menusRepository = deps?.menusRepository ?? new DrizzleMenusRepository(getDb());
  const menusService = new MenusService(menusRepository);

  const categoriesRepository =
    deps?.categoriesRepository ?? new DrizzleCategoriesRepository(getDb());
  const categoriesService = new CategoriesService(categoriesRepository);

  const localizationRepository =
    deps?.localizationRepository ?? new DrizzleLocalizationRepository(getDb());
  const localizationService = new LocalizationService(localizationRepository);

  const languagesRepository =
    deps?.languagesRepository ?? new DrizzleLanguagesRepository(getDb());
  const languagesService = new LanguagesService(languagesRepository);

  const mediaRepository = deps?.mediaRepository ?? new DrizzleMediaRepository(getDb());
  const localUploadsDir = path.resolve(process.cwd(), 'uploads');
  const useLocalMediaFallback = !isProduction && !isCloudinaryConfigured(env.CLOUDINARY_URL);
  const mediaStorage =
    deps?.mediaStorage ??
    (useLocalMediaFallback
      ? new LocalMediaStorage(localUploadsDir, `http://localhost:${env.PORT}`)
      : new CloudinaryMediaStorage(env.CLOUDINARY_URL));
  const mediaService = new MediaService(mediaRepository, mediaStorage);

  if (!isProduction) {
    app.use('/uploads', (_req, res, next) => {
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      next();
    });
    app.use('/uploads', express.static(localUploadsDir, { fallthrough: true }));
  }

  const formsRepository = deps?.formsRepository ?? new DrizzleFormsRepository(getDb());
  const formsService = new FormsService(formsRepository, env);

  const templatesRepository = deps?.templatesRepository ?? new DrizzleTemplatesRepository(getDb());
  const templatesService = new TemplatesService(templatesRepository);
  const templatesRoutes = createTemplatesRoutes(templatesService, env);
  const socialService = new SocialService(
    sitesRepository,
    pagesRepository,
    governanceRepository,
    deps?.socialFetch,
  );

  app.post('/api/v1/sites/from-template', ...templatesRoutes.createFromTemplateHandler);
  app.use('/api/v1/sites/:siteId/pages', createSitePagesRouter(pagesService, env));
  app.use('/api/v1/sites/:siteId/menus', createSiteMenusRouter(menusService, env));
  app.use('/api/v1/sites/:siteId/categories', createSiteCategoriesRouter(categoriesService, env));
  app.use('/api/v1/sites/:siteId/languages', createSiteLanguagesRouter(languagesService, env));
  app.use('/api/v1/sites/:siteId/facebook', createSiteSocialRouter(socialService, env));
  app.use('/api/v1/sites/:siteId/media', createSiteMediaRouter(mediaService, env));
  app.use('/api/v1/sites/:siteId/forms/submissions', createSiteSubmissionsRouter(formsService, env));
  app.post('/api/v1/sites/:id/restore', ...governanceRoutes.restoreSiteHandler);
  app.use('/api/v1/sites', createSitesRouter(sitesService, env));
  app.use('/api/v1/templates', templatesRoutes.templatesRouter);
  app.use('/api/v1/pages/:id/revisions', governanceRoutes.pageRevisionsRouter);
  app.post('/api/v1/pages/:id/restore', ...governanceRoutes.restorePageHandler);
  app.use('/api/v1/pages', createPagesRouter(pagesService, env));
  app.use('/api/v1/categories', createCategoriesRouter(categoriesService, env));
  app.use('/api/v1/localization', createLocalizationRouter(localizationService, env));
  app.use('/api/v1/media', createMediaRouter(mediaService, env));
  app.use('/api/v1/trash', governanceRoutes.trashRouter);
  app.use('/api/v1/audit-logs', governanceRoutes.auditRouter);

  const fcommerceRepository =
    deps?.fcommerceRepository ?? new DrizzleFcommerceRepository(getDb());
  const fcommerceService = new FcommerceService(
    fcommerceRepository,
    env,
    undefined,
    deps?.steadfastFetch,
  );
  app.use('/api/v1/fc', createFcommerceRouter(fcommerceService, env));

  const fcOmnichannelRepository =
    deps?.fcOmnichannelRepository ?? new DrizzleFcOmnichannelRepository(getDb());
  const fcOmnichannelService = new FcOmnichannelService(
    fcOmnichannelRepository,
    fcommerceRepository,
    fcommerceService,
    env,
    deps?.metaFetch,
    undefined,
    deps?.steadfastFetch,
  );
  app.use(
    '/api/v1/fc',
    createFcOmnichannelRouter(fcOmnichannelService, fcommerceService, env),
  );
  app.locals['fcInboundWorker'] = new FcInboundWorker(fcOmnichannelService);
  app.locals['fcOmnichannelService'] = fcOmnichannelService;

  // Public published-only routes
  const publicRepository = deps?.publicRepository ?? new DrizzlePublicRepository(getDb());
  const publicService = new PublicService(publicRepository, env);
  app.use(
    '/api/v1/public/fc',
    createPublicFcommerceRouter(fcommerceService, env, deps?.rateLimitOverrides?.publicReadMax),
  );
  app.use('/api/v1/public/sites/:slug/forms', createPublicFormsRouter(formsService, env));
  app.use(
    '/api/v1/public',
    createPublicRouter(publicService, env, deps?.rateLimitOverrides?.publicReadMax),
  );

  // 404 handler
  app.use((_req, _res, next) => {
    next(new AppError(404, 'NOT_FOUND', 'Route not found'));
  });

  // Central error handler
  app.use(createErrorHandler(isProduction));

  return app;
}
