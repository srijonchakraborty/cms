import rateLimit from 'express-rate-limit';

const RATE_LIMIT_ERROR_BODY = {
  error: {
    code: 'RATE_LIMITED',
    message: 'Too many requests, please try again later.',
  },
};

export function createBurstRateLimiter(maxRequests = 80) {
  return rateLimit({
    windowMs: 60 * 1000,
    limit: maxRequests,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: RATE_LIMIT_ERROR_BODY,
  });
}

export function createGlobalRateLimiter(maxRequests = 300) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: maxRequests,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: RATE_LIMIT_ERROR_BODY,
  });
}

const SAFE_READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function createWriteRateLimiter(maxRequests = 120) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: maxRequests,
    skip: (req) => SAFE_READ_METHODS.has(req.method.toUpperCase()),
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: RATE_LIMIT_ERROR_BODY,
  });
}

export function createPublicReadRateLimiter(maxRequests = 120) {
  return rateLimit({
    windowMs: 60 * 1000,
    limit: maxRequests,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: RATE_LIMIT_ERROR_BODY,
  });
}

export function createAuthRateLimiter(maxRequests = 20) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: maxRequests,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many authentication attempts, please try again later.',
      },
    },
  });
}

export function createHeavyOpRateLimiter(maxRequests = 30) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: maxRequests,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: RATE_LIMIT_ERROR_BODY,
  });
}
