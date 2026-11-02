import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(8787),
  DB_HOST: z.string().default('localhost'),
  DB_PORT: z.coerce.number().default(3306),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string().default(''),
  DB_NAME: z.string().min(1),
  IMAGE_DIR: z.string().default('./img'),
  APP_URL: z.string().url().default('http://localhost:5173'),
  GOOGLE_CLIENT_ID: z.string().default(''),
  GOOGLE_CLIENT_SECRET: z.string().default(''),
  ALLOWED_EMAILS: z
    .string()
    .default('')
    .transform((s) => s.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)),
  GEMINI_API_KEY: z.string().default(''),
  // Netatmo Connect (dev.netatmo.com → appen din). ENC_KEY krypterer tokenene i databasen (openssl rand -base64 32).
  NETATMO_CLIENT_ID: z.string().default(''),
  NETATMO_CLIENT_SECRET: z.string().default(''),
  NETATMO_ENC_KEY: z.string().default(''),
  // Modell-ID for Gemini; ligger i serveroppsettet, ikke i appen
  GEMINI_MODEL: z.string().default('gemini-3.1-flash-lite'),
  DEV_LOGIN_EMAIL: z.string().default(''),
  // Web Push. Uten nøkler er push av (se README). Lag med `npx web-push generate-vapid-keys`.
  VAPID_PUBLIC_KEY: z.string().default(''),
  VAPID_PRIVATE_KEY: z.string().default(''),
  VAPID_SUBJECT: z
    .string()
    .default('')
    .refine((s) => !s || /^(mailto:|https:\/\/)/.test(s), 'VAPID_SUBJECT må starte med mailto: eller https://'),
});

export const env = schema.parse(process.env);
export const isProd = env.NODE_ENV === 'production';
