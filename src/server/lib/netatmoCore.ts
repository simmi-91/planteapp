// Netatmo-kjernen: kryptering, token-fornyelse, API-kall og forenkling av getstationsdata.
// Ren modul (ingen db/env): lagring og fetch sendes inn, så alt kan testes med lagrede svar.
// netatmo.ts kobler dette til databasen og .env.
import { createCipheriv, createDecipheriv, randomBytes, timingSafeEqual } from 'node:crypto';

export const NETATMO_API = 'https://api.netatmo.com';
export const NETATMO_SCOPE = 'read_station';
const TIMEOUT_MS = 15_000;
const RENEW_BEFORE_MS = 5 * 60_000;

export const RECONNECT_MESSAGE = 'Tilkoblingen til Netatmo er utløpt. Koble til på nytt.';
const UNREADABLE_MESSAGE = 'Tokenene kan ikke leses (krypteringsnøkkelen er endret). Koble til Netatmo på nytt.';

export class NetatmoError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

// ── Kryptering ──────────────────────────────────────────────────────
// Format: v1:<iv>:<tag>:<chiffertekst>, alt base64. AES-256-GCM med 12 byte iv.

/** Leser NETATMO_ENC_KEY (base64) og krever 32 byte */
export function parseEncKey(base64: string): Buffer {
  const key = Buffer.from(base64.trim(), 'base64');
  if (key.length !== 32) {
    throw new Error(`NETATMO_ENC_KEY må være 32 byte i base64 (er ${key.length} byte). Lag den med: openssl rand -base64 32`);
  }
  return key;
}

export const isValidEncKey = (base64: string) => {
  try {
    parseEncKey(base64);
    return true;
  } catch {
    return false;
  }
};

export function encrypt(plain: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), ct.toString('base64')].join(':');
}

/** Kaster ved feil nøkkel, endret tekst eller ukjent format */
export function decrypt(stored: string, key: Buffer): string {
  const [version, iv, tag, ct, ...rest] = stored.split(':');
  if (version !== 'v1' || !iv || !tag || ct === undefined || rest.length) throw new Error('Ukjent format på kryptert token');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(ct, 'base64')), decipher.final()]).toString('utf8');
}

// ── OAuth ───────────────────────────────────────────────────────────

export function authorizeUrl(clientId: string, redirectUri: string, state: string) {
  const q = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, scope: NETATMO_SCOPE, state });
  return `${NETATMO_API}/oauth2/authorize?${q}`;
}

/** Sammenligner state fra Netatmo med den i cookien (konstant tid) */
export function stateMatches(fromQuery: string | undefined, fromCookie: string | undefined) {
  if (!fromQuery || !fromCookie) return false;
  const a = Buffer.from(fromQuery);
  const b = Buffer.from(fromCookie);
  return a.length === b.length && timingSafeEqual(a, b);
}

export type Tokens = { accessToken: string; refreshToken: string; expiresAt: Date; scope: string | null };

/** Feil fra token-endepunktet. code er OAuth-feilkoden (invalid_grant, invalid_client, …) */
export class TokenError extends Error {
  constructor(
    public code: string,
    public httpStatus: number,
  ) {
    super(`Netatmo token-feil: ${code}`);
  }
}

type Fetch = typeof fetch;

/** POST til /oauth2/token. Kaster TokenError ved avslag, NetatmoError 502 ved nettverksfeil. */
export async function requestToken(fetchFn: Fetch, params: Record<string, string>, now = Date.now()): Promise<Tokens> {
  let res: Response;
  try {
    res = await fetchFn(`${NETATMO_API}/oauth2/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8', accept: 'application/json' },
      body: new URLSearchParams(params).toString(),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e) {
    console.warn('Netatmo token: fikk ikke kontakt', (e as Error).name);
    throw new NetatmoError(502, 'Fikk ikke kontakt med Netatmo. Prøv igjen senere.');
  }
  const json = (await res.json().catch(() => null)) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string[] | string;
    error?: string;
  } | null;
  if (!res.ok || !json?.access_token || !json.refresh_token) {
    const code = typeof json?.error === 'string' ? json.error : `http_${res.status}`;
    console.warn('Netatmo token: avslag', res.status, code);
    throw new TokenError(code, res.status);
  }
  const scope = Array.isArray(json.scope) ? json.scope.join(' ') : (json.scope ?? null);
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    expiresAt: new Date(now + (Number(json.expires_in) || 10_800) * 1000),
    scope,
  };
}

export const hasReadStation = (scope: string | null) => scope == null || scope.split(/[\s,]+/).includes(NETATMO_SCOPE);

/** Norsk melding for en token-feil når brukeren selv kobler til (kode eller innlimt token) */
export function tokenErrorMessage(e: TokenError) {
  if (e.code === 'invalid_grant') return 'Netatmo godtok ikke koden eller tokenet. Det kan være brukt, utløpt eller feil kopiert. Prøv på nytt.';
  if (e.code === 'invalid_client') return 'Netatmo godtok ikke Client ID eller Client secret. Sjekk NETATMO_CLIENT_ID og NETATMO_CLIENT_SECRET på serveren.';
  return `Netatmo avviste tilkoblingen (${e.code}).`;
}

// ── Klient med lagring ──────────────────────────────────────────────

export type StoredAccount = { accessTokenEnc: string; refreshTokenEnc: string; expiresAt: Date };
export type EncryptedTokens = StoredAccount & { scope: string | null };

export interface AccountStore {
  load(userId: string): Promise<StoredAccount | null>;
  /** Oppdaterer tokenene etter fornyelse og nullstiller lastError (rører ikke en slettet konto) */
  update(userId: string, tokens: EncryptedTokens): Promise<void>;
  /** Ny tilkobling: lagrer eller erstatter kontoen, setter connectedAt og nullstiller lastError */
  upsert(userId: string, tokens: EncryptedTokens): Promise<void>;
  setError(userId: string, message: string): Promise<void>;
}

export type ClientDeps = {
  clientId: string;
  clientSecret: string;
  key: Buffer;
  store: AccountStore;
  fetch?: Fetch;
  now?: () => number;
};

// Netatmo-feilkoder i API-svar: 2 = ugyldig token, 3 = utløpt token, 26 = for mange kall
const TOKEN_ERROR_CODES = new Set([2, 3]);

export function createNetatmoClient(deps: ClientDeps) {
  const fetchFn = deps.fetch ?? fetch;
  const now = deps.now ?? Date.now;
  const inFlight = new Map<string, Promise<string>>();

  const encTokens = (t: Tokens): EncryptedTokens => ({
    accessTokenEnc: encrypt(t.accessToken, deps.key),
    refreshTokenEnc: encrypt(t.refreshToken, deps.key),
    expiresAt: t.expiresAt,
    scope: t.scope,
  });

  async function loadDecrypted(userId: string) {
    const acc = await deps.store.load(userId);
    if (!acc) throw new NetatmoError(409, 'Netatmo er ikke tilkoblet.');
    try {
      return {
        accessToken: decrypt(acc.accessTokenEnc, deps.key),
        refreshToken: decrypt(acc.refreshTokenEnc, deps.key),
        expiresAt: acc.expiresAt,
      };
    } catch {
      await deps.store.setError(userId, UNREADABLE_MESSAGE);
      throw new NetatmoError(401, UNREADABLE_MESSAGE);
    }
  }

  async function doRefresh(userId: string, staleAccessToken: string | null): Promise<string> {
    const acc = await loadDecrypted(userId);
    // Et annet kall har allerede fornyet etter at tokenet ble avvist
    if (staleAccessToken && acc.accessToken !== staleAccessToken && acc.expiresAt.getTime() - now() > RENEW_BEFORE_MS) {
      return acc.accessToken;
    }
    let tokens: Tokens;
    try {
      tokens = await requestToken(
        fetchFn,
        { grant_type: 'refresh_token', refresh_token: acc.refreshToken, client_id: deps.clientId, client_secret: deps.clientSecret },
        now(),
      );
    } catch (e) {
      if (e instanceof TokenError && e.code === 'invalid_grant') {
        await deps.store.setError(userId, RECONNECT_MESSAGE);
        throw new NetatmoError(401, RECONNECT_MESSAGE);
      }
      if (e instanceof TokenError) throw new NetatmoError(502, tokenErrorMessage(e));
      throw e;
    }
    // Netatmo roterer refresh-tokenet: den gamle virker ikke lenger, så den nye lagres med en gang
    await deps.store.update(userId, encTokens(tokens));
    return tokens.accessToken;
  }

  /** Fornyer tokenet. Samtidige kall for samme bruker deler én fornyelse. */
  function refresh(userId: string, staleAccessToken: string | null = null): Promise<string> {
    const running = inFlight.get(userId);
    if (running) return running;
    const p = doRefresh(userId, staleAccessToken).finally(() => inFlight.delete(userId));
    inFlight.set(userId, p);
    return p;
  }

  async function accessToken(userId: string): Promise<string> {
    const running = inFlight.get(userId);
    if (running) return running;
    const acc = await loadDecrypted(userId);
    if (acc.expiresAt.getTime() - now() <= RENEW_BEFORE_MS) return refresh(userId);
    return acc.accessToken;
  }

  async function call(token: string, path: string, query: Record<string, string>) {
    const qs = new URLSearchParams(query).toString();
    try {
      return await fetchFn(`${NETATMO_API}${path}${qs ? `?${qs}` : ''}`, {
        headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (e) {
      console.warn('Netatmo', path, 'fikk ikke kontakt', (e as Error).name);
      throw new NetatmoError(502, 'Fikk ikke kontakt med Netatmo. Prøv igjen senere.');
    }
  }

  const errorCode = (json: unknown) => {
    const err = (json as { error?: { code?: unknown } } | null)?.error;
    return typeof err?.code === 'number' ? err.code : null;
  };

  async function get<T>(userId: string, path: string, query: Record<string, string> = {}): Promise<T> {
    let token = await accessToken(userId);
    for (let attempt = 0; ; attempt++) {
      const res = await call(token, path, query);
      const json = (await res.json().catch(() => null)) as unknown;
      if (res.ok && json) return json as T;
      const code = errorCode(json);
      const tokenProblem = res.status === 401 || (res.status === 403 && code != null && TOKEN_ERROR_CODES.has(code));
      if (tokenProblem && attempt === 0) {
        token = await refresh(userId, token);
        continue;
      }
      console.warn('Netatmo', path, 'feil', res.status, code ?? '');
      if (tokenProblem) throw new NetatmoError(401, RECONNECT_MESSAGE);
      if (code === 26 || res.status === 429) throw new NetatmoError(502, 'Netatmo begrenser antall kall akkurat nå. Prøv igjen senere.');
      throw new NetatmoError(502, 'Netatmo svarte med en feil. Prøv igjen senere.');
    }
  }

  /** Ny tilkobling fra OAuth-koden i callback */
  async function connectWithCode(userId: string, code: string, redirectUri: string) {
    const tokens = await requestToken(
      fetchFn,
      {
        grant_type: 'authorization_code',
        client_id: deps.clientId,
        client_secret: deps.clientSecret,
        code,
        redirect_uri: redirectUri,
        scope: NETATMO_SCOPE,
      },
      now(),
    );
    await deps.store.upsert(userId, encTokens(tokens));
  }

  /** Ny tilkobling fra en innlimt refresh-token: fornyer med en gang for å bekrefte den */
  async function connectWithRefreshToken(userId: string, refreshToken: string) {
    const tokens = await requestToken(
      fetchFn,
      { grant_type: 'refresh_token', refresh_token: refreshToken, client_id: deps.clientId, client_secret: deps.clientSecret },
      now(),
    );
    if (!hasReadStation(tokens.scope)) throw new NetatmoError(400, `Tokenet mangler tilgangen ${NETATMO_SCOPE}. Lag et nytt med scope ${NETATMO_SCOPE}.`);
    await deps.store.upsert(userId, encTokens(tokens));
  }

  return { get, refresh, accessToken, connectWithCode, connectWithRefreshToken };
}

export type NetatmoClient = ReturnType<typeof createNetatmoClient>;

// ── getstationsdata ─────────────────────────────────────────────────

/** Én modul eller hovedstasjon fra getstationsdata, forenklet */
export type NetatmoModule = {
  moduleId: string;
  deviceId: string;
  name: string;
  stationName: string;
  type: string; // NAMain (hovedstasjon), NAModule1 (ute), NAModule4 (inne), …
  kind: 'inne' | 'ute';
  temperature: number | null;
  humidity: number | null;
  minTempToday: number | null; // dashboard_data.min_temp (laveste siden midnatt)
  maxTempToday: number | null;
  measuredAt: string | null; // ISO
  battery: number | null; // prosent, null for hovedstasjonen
  reachable: boolean;
};

type Dashboard = { time_utc?: number; Temperature?: number; Humidity?: number; min_temp?: number; max_temp?: number };
type RawModule = {
  _id: string;
  type: string;
  module_name?: string;
  reachable?: boolean;
  battery_percent?: number;
  dashboard_data?: Dashboard;
};
type RawDevice = RawModule & { station_name?: string; home_name?: string; modules?: RawModule[] };
export type StationsDataBody = { devices?: RawDevice[] };

// Typer med temperatur; vind (NAModule2) og regn (NAModule3) tas ikke med
const TEMP_TYPES: Record<string, { kind: 'inne' | 'ute'; label: string }> = {
  NAMain: { kind: 'inne', label: 'Hovedstasjon' },
  NAModule1: { kind: 'ute', label: 'Utemodul' },
  NAModule4: { kind: 'inne', label: 'Innemodul' },
};

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function flattenStations(body: StationsDataBody): NetatmoModule[] {
  const out: NetatmoModule[] = [];
  for (const d of body.devices ?? []) {
    const stationName = d.station_name || d.home_name || 'Netatmo';
    const one = (m: RawModule, isMain: boolean) => {
      const t = TEMP_TYPES[m.type];
      if (!t) return;
      const dash = m.dashboard_data;
      const time = num(dash?.time_utc);
      out.push({
        moduleId: m._id.toLowerCase(),
        deviceId: d._id.toLowerCase(),
        name: m.module_name || t.label,
        stationName,
        type: m.type,
        kind: t.kind,
        temperature: num(dash?.Temperature),
        humidity: num(dash?.Humidity),
        minTempToday: num(dash?.min_temp),
        maxTempToday: num(dash?.max_temp),
        measuredAt: time == null ? null : new Date(time * 1000).toISOString(),
        battery: isMain ? null : num(m.battery_percent),
        reachable: m.reachable !== false,
      });
    };
    one(d, true);
    for (const m of d.modules ?? []) one(m, false);
  }
  return out;
}
