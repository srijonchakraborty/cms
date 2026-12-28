import { parseEnv } from '../config/env.js';
import { DrizzlePagesRepository } from '../modules/pages/pages.repository.js';
import { logger } from '../utils/logger.js';
import { createDb } from './client.js';

async function runScheduledPublish(): Promise<void> {
  const env = parseEnv(process.env);
  const { db, pool } = createDb(env.DATABASE_URL, 2);

  try {
    const pagesRepo = new DrizzlePagesRepository(db);
    const publishedCount = await pagesRepo.publishDuePages(new Date());
    logger.info({ publishedCount }, 'Scheduled page publish check completed');
  } finally {
    await pool.end();
  }
}

runScheduledPublish().catch((err: unknown) => {
  logger.error({ err }, 'Scheduled page publish job failed');
  process.exit(1);
});
