import { createHash, randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { createMiddleware } from 'hono/factory';
import { db } from '../db/client';
import { sessions, users } from '../db/schema';
import { isProd } from '../env';

const COOKIE = 'planteapp_session';
const SESSION_DAYS = 90;

export type AuthUser = typeof users.$inferSelect;
export type AuthEnv = { Variables: { user: AuthUser } };

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

export async function createSession(c: Context, userId: string) {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.insert(sessions).values({ id: hash(token), userId, expiresAt });
  setCookie(c, COOKIE, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'Lax',
    path: '/',
    expires: expiresAt,
  });
}

export async function destroySession(c: Context) {
  const token = getCookie(c, COOKIE);
  if (token) await db.delete(sessions).where(eq(sessions.id, hash(token)));
  deleteCookie(c, COOKIE, { path: '/' });
}

export async function getSessionUser(c: Context): Promise<AuthUser | null> {
  const token = getCookie(c, COOKIE);
  if (!token) return null;
  const rows = await db
    .select({ user: users, expiresAt: sessions.expiresAt })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.id, hash(token)))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  if (row.expiresAt < new Date()) {
    await db.delete(sessions).where(eq(sessions.id, hash(token)));
    return null;
  }
  return row.user;
}

export const requireAuth = createMiddleware<AuthEnv>(async (c, next) => {
  const user = await getSessionUser(c);
  if (!user) return c.json({ error: 'Ikke innlogget' }, 401);
  c.set('user', user);
  await next();
});
