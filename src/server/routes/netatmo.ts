import { randomBytes } from 'node:crypto';
import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';
import type { AuthEnv } from '../auth/session';
import { env, isProd } from '../env';
import { netatmoClient, netatmoDisconnect, netatmoModules, netatmoRedirectUri, netatmoStatus } from '../lib/netatmo';
import { authorizeUrl, NetatmoError, stateMatches, TokenError, tokenErrorMessage } from '../lib/netatmoCore';
import { jsonBody } from '../lib/validate';

const STATE_COOKIE = 'netatmo_state';
const stateCookie = { httpOnly: true, secure: isProd, sameSite: 'Lax' as const, path: '/api/netatmo', maxAge: 600 };
const SETTINGS_PAGE = '/innstillinger/netatmo';

const tokenSchema = z.object({ refreshToken: z.string().trim().min(10).max(1000) });

/** NetatmoError → JSON med riktig status; andre feil kastes videre */
function fail(c: Context, e: unknown) {
  if (e instanceof NetatmoError) return c.json({ error: e.message }, e.status as 400);
  throw e;
}

const back = (c: Context, params: Record<string, string>) => c.redirect(`${SETTINGS_PAGE}?${new URLSearchParams(params)}`);

export const netatmoRoutes = new Hono<AuthEnv>()
  .get('/status', async (c) => c.json(await netatmoStatus(c.get('user').id)))
  // Sender brukeren til Netatmo for å godkjenne tilgang (åpnes som vanlig lenke)
  .get('/connect', (c) => {
    try {
      netatmoClient();
    } catch (e) {
      return fail(c, e);
    }
    const state = randomBytes(24).toString('base64url');
    setCookie(c, STATE_COOKIE, state, stateCookie);
    return c.redirect(authorizeUrl(env.NETATMO_CLIENT_ID, netatmoRedirectUri(), state));
  })
  .get('/callback', async (c) => {
    const { code, state, error } = c.req.query();
    const stored = getCookie(c, STATE_COOKIE);
    deleteCookie(c, STATE_COOKIE, { path: stateCookie.path });
    if (error) {
      const melding = error === 'access_denied' ? 'Du avbrøt tilkoblingen hos Netatmo.' : `Netatmo avviste tilkoblingen (${error}).`;
      return back(c, { tilkobling: 'feil', melding });
    }
    if (!code || !stateMatches(state, stored)) {
      return back(c, { tilkobling: 'feil', melding: 'Ugyldig eller utløpt forespørsel. Prøv «Koble til Netatmo» på nytt.' });
    }
    try {
      await netatmoClient().connectWithCode(c.get('user').id, code, netatmoRedirectUri());
    } catch (e) {
      if (e instanceof TokenError) return back(c, { tilkobling: 'feil', melding: tokenErrorMessage(e) });
      if (e instanceof NetatmoError) return back(c, { tilkobling: 'feil', melding: e.message });
      throw e;
    }
    return back(c, { tilkobling: 'ok' });
  })
  // Alternativ: refresh-token limt inn fra Netatmos token-generator
  .post('/token', async (c) => {
    const parsed = tokenSchema.safeParse(await jsonBody(c.req));
    if (!parsed.success) return c.json({ error: 'Lim inn refresh-tokenet fra Netatmo.' }, 400);
    try {
      await netatmoClient().connectWithRefreshToken(c.get('user').id, parsed.data.refreshToken);
    } catch (e) {
      if (e instanceof TokenError) return c.json({ error: tokenErrorMessage(e) }, 400);
      return fail(c, e);
    }
    return c.json({ connected: true as const });
  })
  .get('/modules', async (c) => {
    try {
      return c.json({ modules: await netatmoModules(c.get('user').id) });
    } catch (e) {
      return fail(c, e);
    }
  })
  // Kobler fra: tokenene slettes, klimadataene beholdes
  .delete('/', async (c) => {
    await netatmoDisconnect(c.get('user').id);
    return c.json({ ok: true as const });
  });
