import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import type { Env } from '../../config/env.js';
import { createRequireAuth, requireRole } from '../../middleware/auth.js';
import { AppError } from '../../middleware/error-handler.js';
import { createAuthRateLimiter } from '../../middleware/rate-limit.js';
import { MAX_MEDIA_FILE_BYTES } from '../../utils/file-validation.js';
import { MediaController } from './media.controller.js';
import type { MediaService } from './media.service.js';

function createUploadMiddleware() {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: MAX_MEDIA_FILE_BYTES,
      files: 1,
    },
  }).single('file');

  return (req: Request, res: Response, next: NextFunction): void => {
    upload(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          next(new AppError(413, 'FILE_TOO_LARGE', 'Uploaded file exceeds the 5 MB limit'));
          return;
        }
        next(new AppError(400, 'UPLOAD_ERROR', err.message));
        return;
      }
      if (err) {
        next(err);
        return;
      }
      next();
    });
  };
}

export function createSiteMediaRouter(service: MediaService, env: Env): Router {
  const router = Router({ mergeParams: true });
  const controller = new MediaController(service);
  const requireAuth = createRequireAuth(env);
  const uploadLimiter = createAuthRateLimiter(env.NODE_ENV === 'test' ? 200 : 40);
  const uploadSingle = createUploadMiddleware();

  router.get(
    '/',
    requireAuth,
    requireRole('owner', 'editor', 'viewer', 'platform_admin'),
    controller.listBySite,
  );
  router.post(
    '/',
    requireAuth,
    requireRole('owner', 'editor', 'platform_admin'),
    uploadLimiter,
    uploadSingle,
    controller.uploadForSite,
  );

  return router;
}

export function createMediaRouter(service: MediaService, env: Env): Router {
  const router = Router();
  const controller = new MediaController(service);
  const requireAuth = createRequireAuth(env);

  router.patch(
    '/:id',
    requireAuth,
    requireRole('owner', 'editor', 'platform_admin'),
    controller.update,
  );
  router.delete(
    '/:id',
    requireAuth,
    requireRole('owner', 'editor', 'platform_admin'),
    controller.remove,
  );

  return router;
}
