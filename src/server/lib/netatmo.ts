// Netatmo Connect: tokens, fornyelse og API-kall. Felles grensesnitt for tilkobling (#16) og klimadata (#18).
// Andre filer skal bare bruke de eksporterte funksjonene. Logikken ligger i netatmoCore.ts (testbar uten db/env).
import { eq } from 'drizzle-orm';
import { db } from '../db/client';
import { netatmoAccounts } from '../db/schema';
import { env } from '../env';
import {
  createNetatmoClient,
  flattenStations,
  isValidEncKey,
  NetatmoError,
  parseEncKey,
  type AccountStore,
  type NetatmoClient,
  type NetatmoModule,
  type StationsDataBody,
} from './netatmoCore';

export { NETATMO_API, NETATMO_SCOPE, NetatmoError, type NetatmoModule } from './netatmoCore';

/** Om serveren har det den trenger (verdiene selv sendes aldri til klienten). encKey er false også når nøkkelen er ugyldig. */
export const netatmoConfig = () => ({
  clientId: !!env.NETATMO_CLIENT_ID,
  clientSecret: !!env.NETATMO_CLIENT_SECRET,
  encKey: isValidEncKey(env.NETATMO_ENC_KEY),
});
export const netatmoConfigured = () => Object.values(netatmoConfig()).every(Boolean);

/** Navnene (ikke verdiene) på variablene som mangler eller er ugyldige */
export function netatmoMissingConfig(): string[] {
  const missing: string[] = [];
  if (!env.NETATMO_CLIENT_ID) missing.push('NETATMO_CLIENT_ID');
  if (!env.NETATMO_CLIENT_SECRET) missing.push('NETATMO_CLIENT_SECRET');
  if (!env.NETATMO_ENC_KEY) missing.push('NETATMO_ENC_KEY');
  else if (!isValidEncKey(env.NETATMO_ENC_KEY)) missing.push('NETATMO_ENC_KEY (må være 32 byte i base64)');
  return missing;
}

/** Redirect-adressen som må stå i Netatmo-appen */
export const netatmoRedirectUri = () => `${env.APP_URL}/api/netatmo/callback`;

const store: AccountStore = {
  async load(userId) {
    const [row] = await db
      .select({ accessTokenEnc: netatmoAccounts.accessTokenEnc, refreshTokenEnc: netatmoAccounts.refreshTokenEnc, expiresAt: netatmoAccounts.expiresAt })
      .from(netatmoAccounts)
      .where(eq(netatmoAccounts.userId, userId));
    return row ?? null;
  },
  async update(userId, t) {
    await db.update(netatmoAccounts).set({ ...t, lastError: null }).where(eq(netatmoAccounts.userId, userId));
  },
  async upsert(userId, t) {
    const connectedAt = new Date();
    await db
      .insert(netatmoAccounts)
      .values({ userId, ...t, connectedAt })
      .onDuplicateKeyUpdate({ set: { ...t, connectedAt, lastError: null } });
  },
  async setError(userId, message) {
    await db.update(netatmoAccounts).set({ lastError: message }).where(eq(netatmoAccounts.userId, userId));
  },
};

let client: NetatmoClient | null = null;

/** Klienten med nøkler fra .env. 503 når noe mangler. */
export function netatmoClient(): NetatmoClient {
  const missing = netatmoMissingConfig();
  if (missing.length) throw new NetatmoError(503, `Netatmo er ikke satt opp på serveren. Mangler i .env: ${missing.join(', ')}.`);
  client ??= createNetatmoClient({
    clientId: env.NETATMO_CLIENT_ID,
    clientSecret: env.NETATMO_CLIENT_SECRET,
    key: parseEncKey(env.NETATMO_ENC_KEY),
    store,
  });
  return client;
}

/**
 * GET mot Netatmo API med brukerens token. Fornyer tokenet automatisk (og lagrer ny refresh-token).
 * Kaster NetatmoError: 409 når brukeren ikke er tilkoblet, 401 når tilkoblingen må gjøres på nytt, 502 ved andre feil
 * (og 503 når serveren mangler oppsett). Gir hele det tolkede JSON-svaret ({ body, status, … }).
 * Eksempel: netatmoGet(userId, '/api/getmeasure', { device_id, module_id, scale: '1day', type: 'min_temp,max_temp', ... })
 */
export async function netatmoGet<T>(userId: string, path: string, query: Record<string, string> = {}): Promise<T> {
  return netatmoClient().get<T>(userId, path, query);
}

/** Alle brukerens moduler med siste verdier (getstationsdata) */
export async function netatmoModules(userId: string): Promise<NetatmoModule[]> {
  const res = await netatmoGet<{ body?: StationsDataBody }>(userId, '/api/getstationsdata');
  return flattenStations(res.body ?? {});
}

/** Status for innstillingssiden (uten tokens) */
export async function netatmoStatus(userId: string) {
  const [row] = await db
    .select({ connectedAt: netatmoAccounts.connectedAt, lastSyncAt: netatmoAccounts.lastSyncAt, lastError: netatmoAccounts.lastError })
    .from(netatmoAccounts)
    .where(eq(netatmoAccounts.userId, userId));
  return {
    configured: netatmoConfig(),
    redirectUri: netatmoRedirectUri(),
    connected: !!row,
    connectedAt: row?.connectedAt?.toISOString() ?? null,
    lastSyncAt: row?.lastSyncAt?.toISOString() ?? null,
    lastError: row?.lastError ?? null,
  };
}

/** Kobler fra: sletter tokenene, klimadataene beholdes */
export async function netatmoDisconnect(userId: string) {
  await db.delete(netatmoAccounts).where(eq(netatmoAccounts.userId, userId));
}
