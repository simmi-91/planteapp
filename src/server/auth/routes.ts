import { randomUUID } from 'node:crypto';
import { Google, decodeIdToken, generateCodeVerifier, generateState } from 'arctic';
import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import { db } from '../db/client';
import { userSettings, users } from '../db/schema';
import { env, isProd } from '../env';
import { createSession, destroySession, getSessionUser } from './session';

const google = new Google(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET, `${env.APP_URL}/api/auth/google/callback`);
const oauthCookie = { httpOnly: true, secure: isProd, sameSite: 'Lax' as const, path: '/', maxAge: 600 };

async function upsertUser(profile: { email: string; sub?: string; name?: string; picture?: string }) {
  const email = profile.email.toLowerCase();
  const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (existing[0]) {
    await db
      .update(users)
      .set({ googleSub: profile.sub ?? existing[0].googleSub, name: profile.name ?? existing[0].name, avatarUrl: profile.picture ?? existing[0].avatarUrl })
      .where(eq(users.id, existing[0].id));
    return existing[0].id;
  }
  const id = randomUUID();
  await db.insert(users).values({ id, email, googleSub: profile.sub, name: profile.name, avatarUrl: profile.picture });
  await db.insert(userSettings).values({ userId: id });
  return id;
}

export const authRoutes = new Hono()
  .get('/me', async (c) => {
    const user = await getSessionUser(c);
    if (!user) return c.json({ user: null });
    return c.json({ user: { id: user.id, email: user.email, name: user.name, avatarUrl: user.avatarUrl } });
  })
  .get('/google', (c) => {
    if (!env.GOOGLE_CLIENT_ID) return c.text('GOOGLE_CLIENT_ID mangler i .env', 500);
    const state = generateState();
    const codeVerifier = generateCodeVerifier();
    const url = google.createAuthorizationURL(state, codeVerifier, ['openid', 'email', 'profile']);
    setCookie(c, 'oauth_state', state, oauthCookie);
    setCookie(c, 'oauth_verifier', codeVerifier, oauthCookie);
    return c.redirect(url.toString());
  })
  .get('/google/callback', async (c) => {
    const { code, state } = c.req.query();
    const storedState = getCookie(c, 'oauth_state');
    const codeVerifier = getCookie(c, 'oauth_verifier');
    if (!code || !state || !storedState || !codeVerifier || state !== storedState) {
      return c.text('Ugyldig innlogging, prøv igjen.', 400);
    }
    const tokens = await google.validateAuthorizationCode(code, codeVerifier);
    const claims = decodeIdToken(tokens.idToken()) as { sub: string; email?: string; email_verified?: boolean; name?: string; picture?: string };
    if (!claims.email || !claims.email_verified) return c.text('Google-kontoen mangler verifisert e-post.', 403);
    if (!env.ALLOWED_EMAILS.includes(claims.email.toLowerCase())) return c.text('Denne kontoen har ikke tilgang.', 403);

    const userId = await upsertUser({ email: claims.email, sub: claims.sub, name: claims.name, picture: claims.picture });
    await createSession(c, userId);
    return c.redirect('/');
  })
  .get('/dev-login', async (c) => {
    // Bare for lokal utvikling uten Google-oppsett
    if (isProd || !env.DEV_LOGIN_EMAIL) return c.notFound();
    const userId = await upsertUser({ email: env.DEV_LOGIN_EMAIL, name: 'Dev' });
    await createSession(c, userId);
    return c.redirect('/');
  })
  .post('/logout', async (c) => {
    await destroySession(c);
    return c.json({ ok: true });
  });
