import { parseEnv } from './config/env.js';
import { createApp } from './app.js';
import { createDb } from './db/client.js';
import type { FcInboundWorker } from './modules/fcommerce/inbound-worker.service.js';
import { logger } from './utils/logger.js';

const env = parseEnv(process.env);
const { db, pool } = createDb(env.DATABASE_URL);
const app = createApp(env, { db });
const fcWorker = app.locals['fcInboundWorker'] as FcInboundWorker | undefined;

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'CMS API server listening');
  fcWorker?.start();
});

// Slowloris & HTTP flood connection hardening
server.requestTimeout = 30_000;
server.headersTimeout = 15_000;
server.keepAliveTimeout = 5_000;
server.maxHeadersCount = 100;

function shutdown(signal: string): void {
  logger.info({ signal }, 'Shutting down server');
  fcWorker?.stop();
  server.close(() => {
    void pool
      .end()
      .catch((err: unknown) => {
        logger.error({ err }, 'Error closing database pool');
      })
      .finally(() => {
        process.exit(0);
      });
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
