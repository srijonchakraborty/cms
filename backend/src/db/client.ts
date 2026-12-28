import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import type { Env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { schema } from './schema.js';

export type Database = NodePgDatabase<typeof schema>;

const TRANSIENT_ERROR_CODES = new Set([
  'ECONNRESET',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'EPIPE',
  '57P01', // admin_shutdown
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now (Neon scale-to-zero wakeup)
  '08001', // sqlclient_unable_to_establish_sqlconnection
  '08006', // connection_failure
]);

export function createDbPool(connectionString: string, maxConnections = 10): pg.Pool {
  const pool = new pg.Pool({
    connectionString,
    max: maxConnections,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 30_000,
    statement_timeout: 15_000,
  });

  pool.on('error', (err) => {
    logger.error({ err }, 'Unexpected PostgreSQL pool error');
  });

  return pool;
}

export function createDb(connectionString: string, maxConnections = 10): {
  db: Database;
  pool: pg.Pool;
} {
  const pool = createDbPool(connectionString, maxConnections);
  const db = drizzle(pool, { schema });
  return { db, pool };
}

export function getMigrationConnectionString(env: Pick<Env, 'DATABASE_URL' | 'DATABASE_URL_DIRECT'>): string {
  return env.DATABASE_URL_DIRECT ?? env.DATABASE_URL;
}

export function isTransientDbError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }
  const code = 'code' in err ? String(err.code) : '';
  if (TRANSIENT_ERROR_CODES.has(code)) {
    return true;
  }
  const message = 'message' in err ? String(err.message).toLowerCase() : '';
  return (
    message.includes('connection terminated unexpectedly') ||
    message.includes('connection timeout') ||
    message.includes('timeout exceeded when trying to connect')
  );
}

/**
 * Retries a database operation once on transient connection errors
 * (e.g., Neon free-tier scale-to-zero cold start).
 */
export async function withDbRetry<T>(
  operation: () => Promise<T>,
  maxRetries = 1,
  retryDelayMs = 250,
): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await operation();
    } catch (err) {
      if (attempt >= maxRetries || !isTransientDbError(err)) {
        throw err;
      }
      attempt += 1;
      logger.warn({ attempt }, 'Transient DB connection error; retrying operation');
      if (retryDelayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
      }
    }
  }
}
