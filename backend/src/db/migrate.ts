import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { parseEnv } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { createDb, getMigrationConnectionString } from './client.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function runMigrations(): Promise<void> {
  const env = parseEnv(process.env);
  const connectionString = getMigrationConnectionString(env);
  const { db, pool } = createDb(connectionString, 1);

  try {
    logger.info('Applying Drizzle database migrations...');
    await migrate(db, {
      migrationsFolder: path.resolve(__dirname, 'migrations'),
    });
    logger.info('Database migrations applied successfully.');
  } finally {
    await pool.end();
  }
}

runMigrations().catch((err: unknown) => {
  logger.error({ err }, 'Database migration failed');
  process.exit(1);
});
