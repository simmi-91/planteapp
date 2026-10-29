import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'mysql',
  schema: './src/server/db/schema.ts',
  out: './drizzle',
  dbCredentials: {
    host: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 3307),
    user: process.env.DB_USER ?? 'planteapp',
    password: process.env.DB_PASSWORD ?? 'planteapp',
    database: process.env.DB_NAME ?? 'planteapp',
  },
});
