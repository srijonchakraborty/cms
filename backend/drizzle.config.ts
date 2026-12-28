import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

const connectionString =
  process.env['DATABASE_URL_DIRECT'] ??
  process.env['DATABASE_URL'] ??
  'postgresql://postgres:postgres@localhost:5432/cms_dev';

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './src/db/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: connectionString,
  },
  strict: true,
  verbose: true,
});
