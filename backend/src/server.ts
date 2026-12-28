import { parseEnv } from './config/env.js';
import { createApp } from './app.js';
import { logger } from './utils/logger.js';

const env = parseEnv(process.env);
const app = createApp(env);

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'CMS API server listening');
});

function shutdown(signal: string): void {
  logger.info({ signal }, 'Shutting down server');
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
