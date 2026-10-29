import { defineConfig } from 'drizzle-kit';

// drizzle-kit leser ikke .env selv
try {
  process.loadEnvFile('.env');
} catch {}

export default defineConfig({
  dialect: 'mysql',
  schema: './src/server/db/schema.ts',
  out: './drizzle',
  dbCredentials: {
    host: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 3307),
    user: process.env.DB_USER ?? 'planteapp',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME ?? 'planteapp',
  },
});
