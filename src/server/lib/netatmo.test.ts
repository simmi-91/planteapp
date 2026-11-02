// Kjør: pnpm test
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  authorizeUrl,
  createNetatmoClient,
  decrypt,
  encrypt,
  flattenStations,
  NetatmoError,
  parseEncKey,
  RECONNECT_MESSAGE,
  stateMatches,
  type AccountStore,
  type EncryptedTokens,
  type StationsDataBody,
  type StoredAccount,
} from './netatmoCore';

// Lagret svar fra getstationsdata (anonymisert): hovedstasjon, ute-, inne- og regnmodul
const stations = JSON.parse(readFileSync(new URL('./fixtures/netatmo-stationsdata.json', import.meta.url), 'utf8')) as {
  body: StationsDataBody;
};

const key = randomBytes(32);
const NOW = Date.parse('2026-11-02T12:00:00Z');

// ── Kryptering ──

test('kryptering: rundtur gir samme tekst, og to krypteringer er ulike', () => {
  const a = encrypt('hemmelig|token', key);
  assert.equal(decrypt(a, key), 'hemmelig|token');
  assert.notEqual(encrypt('hemmelig|token', key), a);
  assert.match(a, /^v1:[^:]+:[^:]+:[^:]+$/);
});

test('kryptering: feil nøkkel og endret chiffertekst avvises', () => {
  const a = encrypt('hemmelig', key);
  assert.throws(() => decrypt(a, randomBytes(32)));
  const [v, iv, tag, ct] = a.split(':');
  const bytes = Buffer.from(ct, 'base64');
  bytes[0] ^= 1;
  assert.throws(() => decrypt([v, iv, tag, bytes.toString('base64')].join(':'), key));
  assert.throws(() => decrypt('v2:x:y:z', key));
});

test('nøkkel: må være 32 byte i base64', () => {
  assert.equal(parseEncKey(key.toString('base64')).length, 32);
  assert.throws(() => parseEncKey(randomBytes(16).toString('base64')), /32 byte/);
  assert.throws(() => parseEncKey(''), /32 byte/);
});

// ── OAuth ──

test('state: må finnes i begge og være lik', () => {
  assert.equal(stateMatches('abc123', 'abc123'), true);
  assert.equal(stateMatches('abc123', 'abc124'), false);
  assert.equal(stateMatches('abc', 'abc123'), false);
  assert.equal(stateMatches(undefined, 'abc'), false);
  assert.equal(stateMatches('abc', undefined), false);
});

test('authorize-URL: client_id, redirect_uri, scope og state', () => {
  const u = new URL(authorizeUrl('klient', 'https://x.no/api/netatmo/callback', 'st'));
  assert.equal(u.origin + u.pathname, 'https://api.netatmo.com/oauth2/authorize');
  assert.equal(u.searchParams.get('client_id'), 'klient');
  assert.equal(u.searchParams.get('redirect_uri'), 'https://x.no/api/netatmo/callback');
  assert.equal(u.searchParams.get('scope'), 'read_station');
  assert.equal(u.searchParams.get('state'), 'st');
});

// ── Fornyelse med injisert fetch og lagring i minnet ──

function memoryStore(initial: { access: string; refresh: string; expiresAt: Date } | null) {
  let row: (StoredAccount & { lastError: string | null }) | null = initial && {
    accessTokenEnc: encrypt(initial.access, key),
    refreshTokenEnc: encrypt(initial.refresh, key),
    expiresAt: initial.expiresAt,
    lastError: null,
  };
  const store: AccountStore = {
    load: async () => row && { ...row },
    update: async (_u, t: EncryptedTokens) => {
      if (row) row = { ...row, ...t, lastError: null };
    },
    upsert: async (_u, t) => {
      row = { ...t, lastError: null };
    },
    setError: async (_u, m) => {
      if (row) row.lastError = m;
    },
  };
  const tokens = () => row && { access: decrypt(row.accessTokenEnc, key), refresh: decrypt(row.refreshTokenEnc, key), lastError: row.lastError };
  return { store, tokens };
}

type Call = { url: string; body: URLSearchParams | null; auth: string | null };

/** Falsk Netatmo: token-endepunktet roterer refresh-tokenet, API-et godtar bare gjeldende access-token */
function fakeNetatmo(opts: { tokenError?: string; delayMs?: number } = {}) {
  const calls: Call[] = [];
  let n = 0;
  let valid = 'access-0';
  const fetchFn = (async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    const body = typeof init?.body === 'string' ? new URLSearchParams(init.body) : null;
    const auth = new Headers(init?.headers).get('authorization');
    calls.push({ url, body, auth });
    if (url.endsWith('/oauth2/token')) {
      if (opts.delayMs) await new Promise((r) => setTimeout(r, opts.delayMs));
      if (opts.tokenError) return Response.json({ error: opts.tokenError }, { status: 400 });
      n++;
      valid = `access-${n}`;
      return Response.json({ access_token: valid, refresh_token: `refresh-${n}`, expires_in: 10800, scope: ['read_station'] });
    }
    if (auth !== `Bearer ${valid}`) return Response.json({ error: { code: 3, message: 'Access token expired' } }, { status: 403 });
    return Response.json(stations);
  }) as typeof fetch;
  return { fetchFn, calls, tokenCalls: () => calls.filter((c) => c.url.endsWith('/oauth2/token')) };
}

const client = (store: AccountStore, fetchFn: typeof fetch) =>
  createNetatmoClient({ clientId: 'cid', clientSecret: 'csecret', key, store, fetch: fetchFn, now: () => NOW });

test('fornyelse: utløper innen 5 min → fornyer, lagrer ny refresh-token og kaller med nytt token', async () => {
  const mem = memoryStore({ access: 'access-0', refresh: 'refresh-0', expiresAt: new Date(NOW + 4 * 60_000) });
  const net = fakeNetatmo();
  const res = await client(mem.store, net.fetchFn).get<{ body: StationsDataBody; status: string }>('u1', '/api/getstationsdata');
  assert.equal(res.status, 'ok');
  assert.equal(res.body.devices?.length, 1);
  const [t] = net.tokenCalls();
  assert.equal(net.tokenCalls().length, 1);
  assert.equal(t.body?.get('grant_type'), 'refresh_token');
  assert.equal(t.body?.get('refresh_token'), 'refresh-0');
  assert.equal(t.body?.get('client_id'), 'cid');
  assert.equal(t.body?.get('client_secret'), 'csecret');
  assert.deepEqual(mem.tokens(), { access: 'access-1', refresh: 'refresh-1', lastError: null });
  assert.equal(net.calls.at(-1)?.auth, 'Bearer access-1');
});

test('fornyelse: gyldig token brukes uten fornyelse', async () => {
  const mem = memoryStore({ access: 'access-0', refresh: 'refresh-0', expiresAt: new Date(NOW + 60 * 60_000) });
  const net = fakeNetatmo();
  await client(mem.store, net.fetchFn).get('u1', '/api/getstationsdata');
  assert.equal(net.tokenCalls().length, 0);
});

test('fornyelse: samtidige kall gir bare én fornyelse', async () => {
  const mem = memoryStore({ access: 'access-0', refresh: 'refresh-0', expiresAt: new Date(NOW - 1000) });
  const net = fakeNetatmo({ delayMs: 20 });
  const c = client(mem.store, net.fetchFn);
  await Promise.all([1, 2, 3, 4, 5].map(() => c.get('u1', '/api/getstationsdata')));
  assert.equal(net.tokenCalls().length, 1);
  assert.equal(mem.tokens()?.refresh, 'refresh-1');
});

test('fornyelse: API-et avviser tokenet → fornyer én gang og prøver igjen', async () => {
  // expiresAt sier gyldig, men Netatmo har trukket tokenet tilbake
  const mem = memoryStore({ access: 'gammelt', refresh: 'refresh-0', expiresAt: new Date(NOW + 60 * 60_000) });
  const net = fakeNetatmo();
  const c = client(mem.store, net.fetchFn);
  await Promise.all([c.get('u1', '/api/getstationsdata'), c.get('u1', '/api/getstationsdata')]);
  assert.equal(net.tokenCalls().length, 1);
  assert.equal(mem.tokens()?.access, 'access-1');
});

test('fornyelse: invalid_grant → 401 og lastError, tokenene ligger igjen', async () => {
  const mem = memoryStore({ access: 'access-0', refresh: 'refresh-0', expiresAt: new Date(NOW - 1000) });
  const net = fakeNetatmo({ tokenError: 'invalid_grant' });
  await assert.rejects(client(mem.store, net.fetchFn).get('u1', '/api/getstationsdata'), (e: unknown) => {
    assert.ok(e instanceof NetatmoError);
    assert.equal(e.status, 401);
    assert.equal(e.message, RECONNECT_MESSAGE);
    return true;
  });
  assert.equal(mem.tokens()?.lastError, RECONNECT_MESSAGE);
});

test('ikke tilkoblet → 409; nettverksfeil → 502', async () => {
  const net = fakeNetatmo();
  await assert.rejects(client(memoryStore(null).store, net.fetchFn).get('u1', '/x'), (e: unknown) => e instanceof NetatmoError && e.status === 409);
  const down = (async () => {
    throw new TypeError('fetch failed');
  }) as typeof fetch;
  const mem = memoryStore({ access: 'access-0', refresh: 'refresh-0', expiresAt: new Date(NOW + 60 * 60_000) });
  await assert.rejects(client(mem.store, down).get('u1', '/x'), (e: unknown) => e instanceof NetatmoError && e.status === 502);
});

test('tilkobling med innlimt refresh-token lagrer de nye tokenene', async () => {
  const mem = memoryStore(null);
  const net = fakeNetatmo();
  await client(mem.store, net.fetchFn).connectWithRefreshToken('u1', 'limt-inn');
  assert.equal(net.tokenCalls()[0].body?.get('refresh_token'), 'limt-inn');
  assert.deepEqual(mem.tokens(), { access: 'access-1', refresh: 'refresh-1', lastError: null });
});

test('tilkobling med kode sender authorization_code, redirect_uri og scope', async () => {
  const mem = memoryStore(null);
  const net = fakeNetatmo();
  await client(mem.store, net.fetchFn).connectWithCode('u1', 'kode', 'https://x.no/api/netatmo/callback');
  const b = net.tokenCalls()[0].body!;
  assert.equal(b.get('grant_type'), 'authorization_code');
  assert.equal(b.get('code'), 'kode');
  assert.equal(b.get('redirect_uri'), 'https://x.no/api/netatmo/callback');
  assert.equal(b.get('scope'), 'read_station');
  assert.equal(mem.tokens()?.refresh, 'refresh-1');
});

// ── getstationsdata ──

test('moduler: flater ut stasjon og moduler, bare typer med temperatur', () => {
  const mods = flattenStations(stations.body);
  assert.deepEqual(
    mods.map((m) => [m.moduleId, m.type, m.kind, m.name]),
    [
      ['70:ee:50:00:00:01', 'NAMain', 'inne', 'Stue'],
      ['02:00:00:00:00:02', 'NAModule1', 'ute', 'Balkong'],
      ['03:00:00:00:00:03', 'NAModule4', 'inne', 'Kontor'],
      ['03:00:00:00:00:04', 'NAModule4', 'inne', 'Soverom'],
    ],
  );
  assert.ok(mods.every((m) => m.deviceId === '70:ee:50:00:00:01' && m.stationName === 'Hjemme (Stue)'));
  const [main, ute, kontor] = mods;
  assert.deepEqual(
    { t: main.temperature, h: main.humidity, b: main.battery, r: main.reachable, at: main.measuredAt },
    { t: 23.4, h: 38, b: null, r: true, at: new Date(1793600340 * 1000).toISOString() },
  );
  assert.deepEqual({ t: ute.temperature, h: ute.humidity, b: ute.battery }, { t: -1.2, h: 91, b: 64 });
  assert.deepEqual([main.minTempToday, main.maxTempToday], [22.1, 24.0]);
  assert.deepEqual([ute.minTempToday, ute.maxTempToday], [-2.5, 4.1]);
  // Utilgjengelig modul uten dashboard_data
  assert.deepEqual(
    { t: kontor.temperature, h: kontor.humidity, at: kontor.measuredAt, b: kontor.battery, r: kontor.reachable },
    { t: null, h: null, at: null, b: 12, r: false },
  );
});

test('moduler: tomt svar gir tom liste', () => {
  assert.deepEqual(flattenStations({}), []);
  assert.deepEqual(flattenStations({ devices: [] }), []);
});
